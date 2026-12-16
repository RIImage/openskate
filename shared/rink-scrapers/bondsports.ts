import { APP_TIME_ZONE, zonedToUtc } from "../time";
import type { ScrapedSession, ScrapeWindow } from "./types";

type BondSlot = {
  id?: number | string;
  title?: string;
  slotType?: string;
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  timezone?: string | null;
  programName?: string | null;
  resolvedPublicNotes?: string | null;
  event?: { startDate?: string; endDate?: string } | null;
};

type BondData = { config?: { timezone?: string }; slots?: BondSlot[] };

function findInitialData(value: unknown, depth = 0): BondData | null {
  if (!value || typeof value !== "object" || depth > 8) return null;
  const record = value as Record<string, unknown>;
  if (record.initialData && typeof record.initialData === "object") {
    const data = record.initialData as BondData;
    if (Array.isArray(data.slots)) return data;
  }
  for (const child of Array.isArray(value) ? value : Object.values(record)) {
    const found = findInitialData(child, depth + 1);
    if (found) return found;
  }
  return null;
}

/** Pull the schedule JSON out of a Bond Sports (Next.js) schedule page. */
export function extractBondData(html: string): BondData | null {
  const chunks = [...html.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g)];
  for (let i = chunks.length - 1; i >= 0; i -= 1) {
    try {
      const pushed = JSON.parse(chunks[i][1]) as unknown[];
      const payload = pushed[1];
      if (typeof payload !== "string" || !payload.includes("initialData")) continue;
      const colon = payload.indexOf(":");
      const data = findInitialData(JSON.parse(payload.slice(colon + 1)));
      if (data) return data;
    } catch {
      // Not the chunk we want.
    }
  }
  return null;
}

function wallTime(date: string | undefined, time: string | undefined, zone: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? "");
  const t = /^(\d{2}):(\d{2})/.exec(time ?? "");
  if (!d || !t) return null;
  return zonedToUtc(Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2]), zone);
}

function instant(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Parse a Bond Sports schedule page. Every slot that belongs to a program is
 * returned with the program name as its title; the caller classifies it.
 * Titles are not used: they carry a templated weekday that is sometimes wrong.
 */
export function parseBondSports(html: string, window: ScrapeWindow): ScrapedSession[] {
  const data = extractBondData(html);
  if (!data) throw new Error("No Bond Sports schedule data found on the page.");
  const zone = data.config?.timezone || APP_TIME_ZONE;
  const out: ScrapedSession[] = [];
  for (const slot of data.slots ?? []) {
    if (slot.slotType === "maintenance") continue;
    const program = (slot.programName ?? "").replace(/\s+/g, " ").trim();
    if (!program) continue;
    const slotZone = slot.timezone || zone;
    const startsAt = instant(slot.event?.startDate) ?? wallTime(slot.startDate, slot.startTime, slotZone);
    if (!startsAt) continue;
    const endsAt = instant(slot.event?.endDate) ?? wallTime(slot.endDate ?? slot.startDate, slot.endTime, slotZone);
    if (startsAt < window.from || startsAt > window.to) continue;
    const notes = slot.resolvedPublicNotes ?? "";
    const price = /\$\s?\d+(?:\.\d{2})?/.exec(notes);
    out.push({
      externalKey: `bond:${slot.id ?? `${program}@${startsAt.toISOString()}`}`,
      title: program,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt && endsAt > startsAt ? endsAt.toISOString() : null,
      priceText: price ? price[0] : null,
    });
  }
  return out.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
