import type { RinkSessionKind } from "../types";
import { parseBondSports } from "./bondsports";
import { classifySession, isNotPublicLabel } from "./classify";
import { parseFinnly, parseFinnlyIce } from "./finnly";
import { parseIcal } from "./ical";
import { parsePlayByPoint } from "./playbypoint";
import type { ScrapedSession, ScrapeWindow } from "./types";

export type ClassifiedSession = ScrapedSession & { kind: RinkSessionKind };

export const SCRAPER_USER_AGENT = "OpenSkateBot/1.0 (+https://openskate.org)";

/** Read an iCal feed. With a fixed kind, every event counts unless it says closed/cancelled. */
export function sessionsFromIcal(
  body: string,
  window: ScrapeWindow,
  options: { kind?: RinkSessionKind; title?: string } = {},
): ClassifiedSession[] {
  const out: ClassifiedSession[] = [];
  for (const session of parseIcal(body, window)) {
    const own = classifySession(session.title, { publicOnly: Boolean(options.kind) });
    if (!own) continue;
    out.push({ ...session, title: options.title ?? session.title, kind: options.kind ?? own });
  }
  return out;
}

/** Read one PlayByPoint program page. The program title decides the kind. */
export function sessionsFromPlayByPoint(body: string, window: ScrapeWindow, now: Date): ClassifiedSession[] {
  const title = playByPointTitle(body);
  if (!title) return [];
  const kind = classifySession(title);
  if (!kind) return [];
  return parsePlayByPoint(body, { title, now, window }).map((session) => ({ ...session, kind }));
}

/** Read a Bond Sports schedule. The program name decides the kind; slots of private programs drop out. */
export function sessionsFromBondSports(body: string, window: ScrapeWindow): ClassifiedSession[] {
  const out: ClassifiedSession[] = [];
  for (const session of parseBondSports(body, window)) {
    const kind = classifySession(session.title);
    if (kind) out.push({ ...session, kind });
  }
  return out;
}

/** Read a FinnlyConnect schedule page. Public vs private is decided per event (type and account). */
export function sessionsFromFinnly(body: string, window: ScrapeWindow): ClassifiedSession[] {
  return parseFinnly(body, window);
}

/** Open rentable ice from the same FinnlyConnect page. */
export function iceFromFinnly(body: string, window: ScrapeWindow) {
  return parseFinnlyIce(body, window);
}

/** "Public skate" from "<title> Public skate - Public Skate </title>". */
export function playByPointTitle(html: string): string | null {
  const match = /<title>([\s\S]*?)<\/title>/i.exec(html);
  if (!match) return null;
  const raw = match[1].replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/\s+/g, " ").trim();
  const first = raw.split(" - ")[0]?.trim();
  return first || null;
}

/** Program page links from a PlayByPoint program index. */
export function playByPointProgramLinks(html: string, indexUrl: string): string[] {
  const base = new URL(indexUrl);
  const out = new Set<string>();
  for (const match of html.matchAll(/href="([^"]+)"/g)) {
    let url: URL;
    try {
      url = new URL(match[1].replace(/&amp;/g, "&"), base);
    } catch {
      continue;
    }
    if (url.host !== base.host) continue;
    if (!/^\/programs\/[^/?#]+\/?$/.test(url.pathname)) continue;
    // Skip programs that are plainly not public ice (learn-to-skate, curling) without fetching them.
    if (isNotPublicLabel(decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() ?? "").replace(/[-_]+/g, " "))) continue;
    out.add(`${url.origin}${url.pathname.replace(/\/$/, "")}`);
  }
  return [...out];
}

/**
 * robots.txt check for one path. Uses the group for our agent if there is
 * one, else the "*" group. Longest matching rule wins; Allow wins a tie.
 */
export function robotsAllows(robotsTxt: string, userAgent: string, path: string): boolean {
  type Group = { agents: string[]; rules: Array<{ allow: boolean; pattern: string }> };
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (field === "allow" || field === "disallow") {
      if (field === "disallow" && value === "") continue;
      current.rules.push({ allow: field === "allow", pattern: value });
    }
  }
  const token = userAgent.split("/")[0].toLowerCase();
  const mine = groups.filter((group) => group.agents.some((agent) => agent !== "*" && agent !== "" && token.includes(agent)));
  const chosen = mine.length ? mine : groups.filter((group) => group.agents.includes("*"));
  const rules = chosen.flatMap((group) => group.rules);
  let best: { allow: boolean; length: number } | null = null;
  for (const rule of rules) {
    if (!ruleMatches(rule.pattern, path)) continue;
    const length = rule.pattern.length;
    if (!best || length > best.length || (length === best.length && rule.allow)) best = { allow: rule.allow, length };
  }
  return best ? best.allow : true;
}

function ruleMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const regex = new RegExp(`^${body.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}${anchored ? "$" : ""}`);
  return regex.test(path);
}
