import "server-only";

import type { Repo } from "@/lib/repo-types";
import {
  playByPointProgramLinks,
  robotsAllows,
  SCRAPER_USER_AGENT,
  sessionsFromBondSports,
  sessionsFromIcal,
  sessionsFromPlayByPoint,
  type ClassifiedSession,
} from "@/shared/rink-scrapers";
import { RINK_SOURCES, type FeedConfig, type RinkSourceConfig } from "@/shared/rink-scrapers/sources";
import type { ScrapeWindow } from "@/shared/rink-scrapers/types";

/** How far ahead we store sessions. The feed shows 7 days; a wider window keeps reruns stable. */
export const SCRAPE_DAYS = 21;
const FETCH_TIMEOUT_MS = 15000;
const MAX_PROGRAM_PAGES = 8;
const MAX_BODY_BYTES = 5 * 1024 * 1024;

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

function createReader(fetcher: Fetcher) {
  const robots = new Map<string, Promise<string | null>>();

  async function get(url: string): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      return await fetcher(url, {
        headers: { "User-Agent": SCRAPER_USER_AGENT, Accept: "text/html,text/calendar,application/xhtml+xml,*/*;q=0.8" },
        redirect: "follow",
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

  return async function read(rawUrl: string): Promise<string> {
    const url = new URL(rawUrl);
    if (!robotsExempt(url)) {
      const txt = await robotsFor(url.origin);
      if (txt !== null && !robotsAllows(txt, SCRAPER_USER_AGENT, `${url.pathname}${url.search}`)) {
        throw new BlockedError(`robots.txt at ${url.hostname} asks bots not to read ${url.pathname}`);
      }
    }
    const response = await get(rawUrl);
    if (!response.ok) throw new Error(`${url.hostname} answered ${response.status}`);
    const text = await response.text();
    if (text.length > MAX_BODY_BYTES) throw new Error(`${url.hostname} sent more than 5 MB`);
    return text;
  };
}

async function readFeed(
  feed: FeedConfig,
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

async function runOne(source: RinkSourceConfig, repo: Repo, read: (url: string) => Promise<string>, now: Date): Promise<RinkRunResult> {
  const window = { from: now, to: new Date(now.getTime() + SCRAPE_DAYS * 24 * 60 * 60 * 1000) };
  const base = { rinkId: source.rinkId, slug: source.slug, count: 0, upserted: 0, removed: 0 };
  let status: RinkRunResult["status"] = "ok";
  let error: string | null = null;
  const sessions: ClassifiedSession[] = [];
  try {
    for (const feed of source.feeds) sessions.push(...(await readFeed(feed, read, window, now)));
  } catch (caught) {
    status = caught instanceof BlockedError ? "blocked" : "error";
    error = caught instanceof Error ? caught.message : String(caught);
  }
  const saved = await repo.saveScrapeRun({
    rinkId: source.rinkId,
    status,
    error,
    // On any failure keep the last good sessions: a half-read rink must not lose rows.
    sessions: status === "ok" ? sessions : null,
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
  const enabled = new Map((await repo.listRinkSources()).map((row) => [row.rinkId, row.enabled]));
  const results: RinkRunResult[] = [];
  for (const source of RINK_SOURCES) {
    if (source.feeds.length === 0) continue;
    if (options.rinkIds && !options.rinkIds.includes(source.rinkId)) continue;
    if (enabled.get(source.rinkId) === false) {
      results.push({ rinkId: source.rinkId, slug: source.slug, status: "skipped", count: 0, upserted: 0, removed: 0, error: "Turned off in admin" });
      continue;
    }
    try {
      results.push(await runOne(source, repo, read, now));
    } catch (caught) {
      results.push({
        rinkId: source.rinkId,
        slug: source.slug,
        status: "error",
        count: 0,
        upserted: 0,
        removed: 0,
        error: caught instanceof Error ? caught.message : String(caught),
      });
    }
  }
  return results;
}
