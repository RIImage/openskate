import { zonedParts, zonedToUtc } from "../time";
import type { ScrapedSession, ScrapeWindow } from "./types";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY_MS = 24 * 60 * 60 * 1000;

function to24(hour: number, minute: number, meridiem: string): { hour: number; minute: number } {
  const pm = meridiem.toUpperCase() === "PM";
  return { hour: (hour % 12) + (pm ? 12 : 0), minute };
}

/**
 * The card says "Wed, Dec 16" with no year. Pick the year whose date has that
 * weekday and sits closest to now (schedules run a few months ahead).
 */
export function resolveYear(month: number, day: number, weekday: number | null, now: Date): number | null {
  const thisYear = zonedParts(now).year;
  let best: { year: number; distance: number } | null = null;
  for (const year of [thisYear - 1, thisYear, thisYear + 1]) {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCMonth() !== month - 1) continue;
    if (weekday !== null && date.getUTCDay() !== weekday) continue;
    const distance = Math.abs(date.getTime() - now.getTime());
    if (!best || distance < best.distance) best = { year, distance };
  }
  if (!best || best.distance > 200 * DAY_MS) return null;
  return best.year;
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Parse a PlayByPoint program page ("Upcoming sessions" cards).
 * Each card: data-id, "Wed, Dec 16", "03:00 PM - 05:00 PM", and a status word.
 * The cards carry no title, so the program title is passed in.
 */
export function parsePlayByPoint(html: string, options: { title: string; now: Date; window: ScrapeWindow }): ScrapedSession[] {
  const out: ScrapedSession[] = [];
  const cardPattern = /<div[^>]*class="[^"]*openClinicBookingModal[^"]*"[^>]*data-id="(\d+)"[^>]*>([\s\S]*?)(?=<div[^>]*class="[^"]*openClinicBookingModal|<button class="flickity-button|$)/g;
  const seen = new Set<string>();
  for (const match of html.matchAll(cardPattern)) {
    const id = match[1];
    if (seen.has(id)) continue;
    const text = stripTags(match[2]);
    const date = /\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[a-z]*,?\s+([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})\b/.exec(text);
    const time = /(\d{1,2}):(\d{2})\s*(AM|PM)\s*[-–]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(text);
    if (!date || !time) continue;
    const status = text.slice(time.index + time[0].length).trim().toLowerCase();
    if (/cancel|closed|\bfull\b|sold out/.test(status)) continue;
    const month = MONTHS.indexOf(date[2].toLowerCase()) + 1;
    const day = Number(date[3]);
    const weekday = WEEKDAYS.indexOf(date[1].toLowerCase());
    if (month < 1) continue;
    const year = resolveYear(month, day, weekday, options.now);
    if (year === null) continue;
    const start = to24(Number(time[1]), Number(time[2]), time[3]);
    const end = to24(Number(time[4]), Number(time[5]), time[6]);
    const startsAt = zonedToUtc(year, month, day, start.hour, start.minute);
    let endsAt = zonedToUtc(year, month, day, end.hour, end.minute);
    if (endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + DAY_MS);
    if (startsAt < options.window.from || startsAt > options.window.to) continue;
    seen.add(id);
    out.push({
      externalKey: `pbp:${id}`,
      title: options.title,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      priceText: null,
    });
  }
  return out.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
