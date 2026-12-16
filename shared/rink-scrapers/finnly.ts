import { zonedToUtc } from "../time";
import type { RinkSessionKind } from "../types";
import { classifySession } from "./classify";
import type { ScrapedSession, ScrapeWindow } from "./types";

/** One FinnlyConnect event as the schedule page embeds it. Times are Eastern wall clock with no offset. */
type FinnlyEvent = {
  EventId?: number | string;
  EventStartTime?: string;
  EventEndTime?: string;
  EventTypeName?: string | null;
  AccountName?: string | null;
  Description?: string | null;
  ScheduleNotes?: string | null;
  FacilityName?: string | null;
  Closed?: boolean | null;
};

export type FinnlySession = ScrapedSession & { kind: RinkSessionKind };

/**
 * FinnlyConnect schedule pages (`<rink>.finnlyconnect.com/schedule/<id>`) render every event into an
 * inline script as `_onlineScheduleList = [...]`. There is no separate API.
 */
export function extractFinnlyEvents(html: string): FinnlyEvent[] {
  const assignment = /_onlineScheduleList\s*=\s*\[/.exec(html);
  if (!assignment) throw new Error("No FinnlyConnect schedule found on the page.");
  const start = assignment.index + assignment[0].length - 1;
  // Walk to the matching bracket, skipping strings, so a "]" inside a note can't end the array early.
  let depth = 0;
  let inString = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "[") depth++;
    else if (ch === "]" && --depth === 0) {
      const parsed = JSON.parse(html.slice(start, i + 1));
      if (!Array.isArray(parsed)) throw new Error("FinnlyConnect schedule is not a list.");
      return parsed as FinnlyEvent[];
    }
  }
  throw new Error("FinnlyConnect schedule list is cut off.");
}

const OPEN_TO_PUBLIC = /\bopen to (the )?public\b/i;
/** Accounts that mean "the rink itself", not a team or person renting the ice. */
const HOUSE_ACCOUNT = /^(ice rink|rink|arena|ice arena|staff|public|house|open)$/i;

function clean(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function wallToIso(value: string | undefined): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value ?? "");
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  return zonedToUtc(y, mo, d, h, mi).toISOString();
}

function priceFrom(text: string): string | null {
  const match = /\$\s?\d+(?:\.\d{2})?/.exec(text);
  return match ? match[0].replace(/\s+/g, "") : null;
}

/**
 * Decide whether an event is public ice, and which kind.
 * The event type must name a public session AND the account must be the public or the rink itself.
 * A "Public Skate" slot booked under a named group (a dorm, a school) is a private rental and drops out.
 * A session the rink labels "Open to Public" (e.g. open figure skating) is kept as "other".
 */
export function classifyFinnlyEvent(event: FinnlyEvent): { kind: RinkSessionKind; title: string } | null {
  if (event.Closed) return null;
  const type = clean(event.EventTypeName);
  const account = clean(event.AccountName);
  const description = clean(event.Description);
  const facility = clean(event.FacilityName);

  if (OPEN_TO_PUBLIC.test(account) || OPEN_TO_PUBLIC.test(description)) {
    const kind = classifySession(type) ?? classifySession(account) ?? "other";
    return { kind, title: description || `${type || "Open session"} (open to public)` };
  }

  const kind = classifySession(type);
  if (!kind) return null;
  const accountIsPublic =
    !account ||
    HOUSE_ACCOUNT.test(account) ||
    (facility !== "" && account.toLowerCase() === facility.toLowerCase()) ||
    classifySession(account) !== null;
  if (!accountIsPublic) return null;
  return { kind, title: description || type };
}

/** Public sessions from a FinnlyConnect schedule page, inside the window. */
export function parseFinnly(html: string, window: ScrapeWindow): FinnlySession[] {
  const out: FinnlySession[] = [];
  const seen = new Set<string>();
  for (const event of extractFinnlyEvents(html)) {
    const picked = classifyFinnlyEvent(event);
    if (!picked || event.EventId === undefined || event.EventId === null) continue;
    const startsAt = wallToIso(event.EventStartTime);
    if (!startsAt) continue;
    const start = new Date(startsAt);
    if (start < window.from || start > window.to) continue;
    const key = `finnly:${event.EventId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const text = [event.AccountName, event.Description, event.ScheduleNotes].map(clean).join(" ");
    out.push({
      externalKey: key,
      kind: picked.kind,
      title: picked.title,
      startsAt,
      endsAt: wallToIso(event.EventEndTime),
      priceText: priceFrom(text),
    });
  }
  return out.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}
