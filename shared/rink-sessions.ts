import { addEasternDays } from "./time";
import type { RinkSession, RinkSessionKind } from "./types";

type ScrapeRun = {
  rinkId: string;
  sessions: Array<{ externalKey: string; title: string; startsAt: string; endsAt: string | null; priceText: string | null; kind: RinkSessionKind }> | null;
  sourceUrl: string;
  window: { from: string; to: string };
  ranAt: string;
};

export type SessionUpsert = Omit<RinkSession, "id" | "hidden" | "createdAt">;

/**
 * What one successful scrape changes for a rink: rows to insert or update
 * (matched on externalKey, so a rerun never duplicates) and scraped future
 * rows inside the run's window that the rink no longer lists. Past rows and
 * manual rows are never removed. Hidden flags are kept by the caller.
 */
export function planScrapeMerge(existing: RinkSession[], run: ScrapeRun): { upserts: SessionUpsert[]; removeIds: string[] } {
  const byKey = new Map<string, SessionUpsert>();
  for (const session of run.sessions ?? []) {
    byKey.set(session.externalKey, {
      rinkId: run.rinkId,
      kind: session.kind,
      title: session.title.slice(0, 120),
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      priceText: session.priceText?.slice(0, 60) ?? null,
      source: "scrape",
      sourceUrl: run.sourceUrl,
      externalKey: session.externalKey,
      lastSeenAt: run.ranAt,
    });
  }
  const from = new Date(run.window.from).getTime();
  const to = new Date(run.window.to).getTime();
  const ranAt = new Date(run.ranAt).getTime();
  const removeIds = existing
    .filter((row) => {
      if (row.rinkId !== run.rinkId || row.source !== "scrape" || byKey.has(row.externalKey)) return false;
      const at = new Date(row.startsAt).getTime();
      return at > ranAt && at >= from && at <= to;
    })
    .map((row) => row.id);
  return { upserts: [...byKey.values()], removeIds };
}

export const MAX_MANUAL_WEEKS = 12;

export type ManualSessionDraft = {
  rinkId: string;
  kind: RinkSessionKind;
  title: string;
  startsAt: string;
  endsAt: string | null;
  priceText: string | null;
  sourceUrl: string | null;
  weeks: number;
};

const KINDS: RinkSessionKind[] = ["open_hockey", "stick_puck", "public_skate", "other"];

export function parseSessionKind(value: unknown): RinkSessionKind | null {
  return KINDS.includes(value as RinkSessionKind) ? (value as RinkSessionKind) : null;
}

/** Rows for an admin-entered session, repeated weekly at the same Eastern time. Throws a readable Error when invalid. */
export function manualSessionRows(input: ManualSessionDraft, now = new Date()): Array<Omit<RinkSession, "id" | "createdAt">> {
  if (!input.rinkId) throw new Error("Pick a rink.");
  if (!parseSessionKind(input.kind)) throw new Error("Pick a session type.");
  const title = input.title.trim().replace(/\s+/g, " ").slice(0, 120);
  if (title.length < 2) throw new Error("Name the session, like Public Skate.");
  if (Number.isNaN(new Date(input.startsAt).getTime())) throw new Error("Pick a date and time.");
  if (input.endsAt && new Date(input.endsAt).getTime() <= new Date(input.startsAt).getTime()) {
    throw new Error("The session has to end after it starts.");
  }
  if (!Number.isInteger(input.weeks) || input.weeks < 1 || input.weeks > MAX_MANUAL_WEEKS) {
    throw new Error(`Repeat for 1 to ${MAX_MANUAL_WEEKS} weeks.`);
  }
  if (input.sourceUrl && !/^https?:\/\//.test(input.sourceUrl)) throw new Error("The schedule link should start with https://");
  const batch = Math.random().toString(36).slice(2, 10);
  const rows: Array<Omit<RinkSession, "id" | "createdAt">> = [];
  for (let week = 0; week < input.weeks; week += 1) {
    const startsAt = addEasternDays(input.startsAt, week * 7);
    rows.push({
      rinkId: input.rinkId,
      kind: input.kind,
      title,
      startsAt,
      endsAt: input.endsAt ? addEasternDays(input.endsAt, week * 7) : null,
      priceText: input.priceText?.trim().slice(0, 60) || null,
      source: "manual",
      sourceUrl: input.sourceUrl?.trim() || null,
      externalKey: `manual:${batch}:${week}`,
      hidden: false,
      lastSeenAt: now.toISOString(),
    });
  }
  return rows;
}
