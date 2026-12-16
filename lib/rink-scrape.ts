import "server-only";

import type { Repo } from "@/lib/repo-types";
import {
  playByPointProgramLinks,
  robotsAllows,
  SCRAPER_USER_AGENT,
  sessionsFromBondSports,
  sessionsFromFinnly,
  iceFromFinnly,
  sessionsFromIcal,
  sessionsFromPlayByPoint,
  type ClassifiedSession,
} from "@/shared/rink-scrapers";
import { permittedUrls, RINK_SOURCES, type FeedConfig, type RinkSourceConfig } from "@/shared/rink-scrapers/sources";
import type { ScrapeWindow } from "@/shared/rink-scrapers/types";
import type { ScrapedIceSlot } from "@/shared/ice";

/** How far ahead we store sessions. The feed shows 7 days; a wider window keeps reruns stable. */
export const SCRAPE_DAYS = 21;
const FETCH_TIMEOUT_MS = 15000;
const MAX_PROGRAM_PAGES = 8;
const MAX_BODY_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 4;

export type RinkRunResult = {
  rinkId: string;
  slug: string;
  status: "ok" | "error" | "blocked" | "skipped";
  count: number;
  upserted: number;
  removed: number;
  error: string | null;
};

class BlockedError extends Error {}

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Public calendar subscription feeds (Google Calendar's /calendar/ical/.../public/basic.ics)
 * are published for calendar apps to poll, so they are read without a robots.txt check.
 * Every other host is checked. See docs/research/rink-sources.md.
 */
function robotsExempt(url: URL): boolean {
  return url.hostname === "calendar.google.com" && /^\/calendar\/ical\/[^/]+\/public\/basic\.ics$/.test(url.pathname);
}

/** Pages a rink has given us written permission to read (see sources.ts), matched exactly. */
const PERMITTED = permittedUrls(RINK_SOURCES);

function createReader(fetcher: Fetcher) {
  const robots = new Map<string, Promise<string | null>>();

  async function get(url: string): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      return await fetcher(url, {
        headers: { "User-Agent": SCRAPER_USER_AGENT, Accept: "text/html,text/calendar,application/xhtml+xml,*/*;q=0.8" },
        redirect: "manual",
        signal: controller.signal,
        cache: "no-store",
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw new Error(`Timed out reading ${url}`);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function robotsFor(origin: string): Promise<string | null> {
    if (!robots.has(origin)) {
      robots.set(
        origin,
        (async () => {
          const response = await get(`${origin}/robots.txt`);
          if (response.status >= 400 && response.status < 500) return null; // No robots.txt: allowed.
          if (!response.ok) throw new Error(`robots.txt at ${origin} answered ${response.status}`);
          return response.text();
        })(),
      );
    }
    return robots.get(origin)!;
  }

  async function checkRobots(url: URL): Promise<void> {
    if (robotsExempt(url) || PERMITTED.has(`${url.origin}${url.pathname}`)) return;
    const txt = await robotsFor(url.origin);
    if (txt !== null && !robotsAllows(txt, SCRAPER_USER_AGENT, `${url.pathname}${url.search}`)) {
      throw new BlockedError(`robots.txt at ${url.hostname} asks bots not to read ${url.pathname}`);
    }
  }

  return async function read(rawUrl: string): Promise<string> {
    let url = new URL(rawUrl);
    let response: Response;
    // Follow redirects by hand so every hop gets its own robots.txt check.
    for (let hop = 0; ; hop++) {
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error(`Refusing to read ${url.protocol} URL`);
      await checkRobots(url);
      response = await get(url.toString());
      const location = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
      if (!location) break;
      if (hop >= MAX_REDIRECTS) throw new Error(`${url.hostname} redirected too many times`);
      url = new URL(location, url);
    }
    if (!response.ok) throw new Error(`${url.hostname} answered ${response.status}`);
    const text = await response.text();
    if (text.length > MAX_BODY_BYTES) throw new Error(`${url.hostname} sent more than 5 MB`);
    return text;
  };
}

type FeedResult = { sessions: ClassifiedSession[]; ice: ScrapedIceSlot[] | null };

async function readFeed(
  feed: FeedConfig,
  read: (url: string) => Promise<string>,
  window: ScrapeWindow,
  now: Date,
): Promise<FeedResult> {
  if (feed.parser === "finnly") {
    // One page carries both the public sessions and any open rentable ice.
    const body = await read(feed.url);
    return { sessions: sessionsFromFinnly(body, window), ice: iceFromFinnly(body, window) };
  }
  return { sessions: await readSessions(feed, read, window, now), ice: null };
}

async function readSessions(
  feed: Exclude<FeedConfig, { parser: "finnly" }>,
  read: (url: string) => Promise<string>,
  window: ScrapeWindow,
  now: Date,
): Promise<ClassifiedSession[]> {
  if (feed.parser === "ical") {
    return sessionsFromIcal(await read(feed.url), window, { kind: feed.kind, title: feed.title });
  }
  if (feed.parser === "bondsports") {
    return sessionsFromBondSports(await read(feed.url), window);
  }
  let programs: string[] = [];
  try {
    programs = playByPointProgramLinks(await read(feed.indexUrl), feed.indexUrl);
  } catch (error) {
    if (error instanceof BlockedError) throw error;
    programs = [];
  }
  if (programs.length === 0) programs = feed.fallbackUrls;
  const out: ClassifiedSession[] = [];
  for (const url of programs.slice(0, MAX_PROGRAM_PAGES)) {
    out.push(...sessionsFromPlayByPoint(await read(url), window, now));
  }
  return out;
}

async function runOne(
  source: RinkSourceConfig,
  repo: Repo,
  read: (url: string) => Promise<string>,
  now: Date,
  lastCount: number | null,
): Promise<RinkRunResult> {
  const window = { from: now, to: new Date(now.getTime() + SCRAPE_DAYS * 24 * 60 * 60 * 1000) };
  const base = { rinkId: source.rinkId, slug: source.slug, count: 0, upserted: 0, removed: 0 };
  let status: RinkRunResult["status"] = "ok";
  let error: string | null = null;
  const sessions: ClassifiedSession[] = [];
  let ice: ScrapedIceSlot[] | null = null;
  try {
    for (const feed of source.feeds) {
      const result = await readFeed(feed, read, window, now);
      sessions.push(...result.sessions);
      if (result.ice) ice = [...(ice ?? []), ...result.ice];
    }
  } catch (caught) {
    status = caught instanceof BlockedError ? "blocked" : "error";
    error = caught instanceof Error ? caught.message : String(caught);
  }
  // A feed that suddenly returns nothing is far more likely a markup change than a rink with
  // no ice at all. Keep the last good sessions and flag it for a look instead of wiping them.
  if (status === "ok" && sessions.length === 0 && (lastCount ?? 0) > 0) {
    status = "error";
    error = `Schedule came back empty (last good read had ${lastCount}). Kept the previous sessions; check the rink's page.`;
  }
  const saved = await repo.saveScrapeRun({
    rinkId: source.rinkId,
    status,
    error,
    // On any failure keep the last good sessions: a half-read rink must not lose rows.
    sessions: status === "ok" ? sessions : null,
    iceSlots: status === "ok" ? ice : null,
    sourceUrl: source.scheduleUrl,
    window: { from: window.from.toISOString(), to: window.to.toISOString() },
    ranAt: now.toISOString(),
  });
  return { ...base, status, error, count: status === "ok" ? sessions.length : 0, ...saved };
}

/** Read every enabled rink feed and store the sessions. One rink failing never stops the others. */
export async function runRinkScrape(
  repo: Repo,
  options: { now?: Date; rinkIds?: string[]; fetcher?: Fetcher } = {},
): Promise<RinkRunResult[]> {
  const now = options.now ?? new Date();
  const read = createReader(options.fetcher ?? fetch);
  const known = new Map((await repo.listRinkSources()).map((row) => [row.rinkId, row]));
  const chosen = RINK_SOURCES.filter((source) => source.feeds.length > 0 && (!options.rinkIds || options.rinkIds.includes(source.rinkId)));
  // Rinks run in parallel (each rink's own pages stay sequential) so a slow host can't eat the whole time budget.
  return Promise.all(
    chosen.map(async (source): Promise<RinkRunResult> => {
      const row = known.get(source.rinkId);
      if (row?.enabled === false) {
        return { rinkId: source.rinkId, slug: source.slug, status: "skipped", count: 0, upserted: 0, removed: 0, error: "Turned off in admin" };
      }
      try {
        return await runOne(source, repo, read, now, row?.lastCount ?? null);
      } catch (caught) {
        return {
          rinkId: source.rinkId,
          slug: source.slug,
          status: "error",
          count: 0,
          upserted: 0,
          removed: 0,
          error: caught instanceof Error ? caught.message : String(caught),
        };
      }
    }),
  );
}
