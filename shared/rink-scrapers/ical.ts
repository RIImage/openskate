import { APP_TIME_ZONE, zonedToUtc } from "../time";
import type { ScrapedSession, ScrapeWindow } from "./types";

type Prop = { name: string; params: Record<string, string>; value: string };

type TimeValue = {
  /** UTC instant. For all-day values, midnight in the event's zone. */
  date: Date;
  allDay: boolean;
  /** Wall-clock parts in the event's zone, used to expand recurrences across DST. */
  wall: { year: number; month: number; day: number; hour: number; minute: number; second: number };
  zone: string;
  utc: boolean;
};

type RawEvent = {
  uid: string;
  summary: string;
  description: string;
  status: string;
  start: TimeValue;
  end: TimeValue | null;
  durationMs: number | null;
  rrule: string | null;
  exdates: number[];
  recurrenceId: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const MAX_OCCURRENCES = 2000;
const MAX_STEPS = 20000;

/** RFC 5545 line unfolding: a line that starts with a space or tab continues the previous one. */
function unfold(text: string): string[] {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}

function parseLine(line: string): Prop | null {
  // NAME;PARAM=VALUE;PARAM="QUOTED:VALUE":value
  let i = 0;
  let inQuote = false;
  for (; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') inQuote = !inQuote;
    else if (ch === ":" && !inQuote) break;
  }
  if (i >= line.length) return null;
  const head = line.slice(0, i);
  const value = line.slice(i + 1);
  const parts = head.split(";");
  const params: Record<string, string> = {};
  for (const part of parts.slice(1)) {
    const eq = part.indexOf("=");
    if (eq > 0) params[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name: parts[0].toUpperCase(), params, value };
}

function unescapeText(value: string): string {
  return value.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1").trim();
}

function validZone(zone: string | undefined): string {
  if (!zone) return APP_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return zone;
  } catch {
    return APP_TIME_ZONE;
  }
}

function parseTime(prop: Prop, calendarZone: string): TimeValue | null {
  const raw = prop.value.trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(raw);
  const zone = validZone(prop.params.TZID ?? calendarZone);
  if (dateOnly || prop.params.VALUE === "DATE") {
    const m = dateOnly ?? /^(\d{4})(\d{2})(\d{2})/.exec(raw);
    if (!m) return null;
    const wall = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]), hour: 0, minute: 0, second: 0 };
    return { date: zonedToUtc(wall.year, wall.month, wall.day, 0, 0, zone), allDay: true, wall, zone, utc: false };
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(raw);
  if (!m) return null;
  const wall = {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    hour: Number(m[4]),
    minute: Number(m[5]),
    second: Number(m[6] ?? 0),
  };
  if (m[7] === "Z") {
    const date = new Date(Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second));
    return { date, allDay: false, wall, zone: "UTC", utc: true };
  }
  const date = new Date(zonedToUtc(wall.year, wall.month, wall.day, wall.hour, wall.minute, zone).getTime() + wall.second * 1000);
  return { date, allDay: false, wall, zone, utc: false };
}

function parseDuration(value: string): number | null {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value.trim());
  if (!m) return null;
  const sign = m[1] === "-" ? -1 : 1;
  const ms =
    (Number(m[2] ?? 0) * 7 + Number(m[3] ?? 0)) * DAY_MS +
    Number(m[4] ?? 0) * 3600000 +
    Number(m[5] ?? 0) * 60000 +
    Number(m[6] ?? 0) * 1000;
  return sign * ms;
}

function parseEvents(text: string): RawEvent[] {
  const lines = unfold(text);
  let calendarZone = APP_TIME_ZONE;
  const events: RawEvent[] = [];
  let current: Prop[] | null = null;
  let depth = 0;
  for (const line of lines) {
    if (!line.trim()) continue;
    const prop = parseLine(line);
    if (!prop) continue;
    if (prop.name === "X-WR-TIMEZONE" && !current) calendarZone = validZone(prop.value.trim());
    if (prop.name === "BEGIN" && prop.value.toUpperCase() === "VEVENT") {
      current = [];
      depth = 0;
      continue;
    }
    if (!current) continue;
    if (prop.name === "BEGIN") {
      depth += 1; // e.g. VALARM inside the event
      continue;
    }
    if (prop.name === "END" && depth > 0) {
      depth -= 1;
      continue;
    }
    if (prop.name === "END" && prop.value.toUpperCase() === "VEVENT") {
      const event = toEvent(current, calendarZone);
      if (event) events.push(event);
      current = null;
      continue;
    }
    if (depth === 0) current.push(prop);
  }
  return events;
}

function toEvent(props: Prop[], calendarZone: string): RawEvent | null {
  const get = (name: string) => props.find((prop) => prop.name === name);
  const startProp = get("DTSTART");
  if (!startProp) return null;
  const start = parseTime(startProp, calendarZone);
  if (!start) return null;
  const endProp = get("DTEND");
  const durationProp = get("DURATION");
  const exdates: number[] = [];
  for (const prop of props.filter((item) => item.name === "EXDATE")) {
    for (const value of prop.value.split(",")) {
      const parsed = parseTime({ ...prop, value }, calendarZone);
      if (parsed) exdates.push(parsed.date.getTime());
    }
  }
  const recurrence = get("RECURRENCE-ID");
  return {
    uid: (get("UID")?.value ?? "").trim(),
    summary: unescapeText(get("SUMMARY")?.value ?? ""),
    description: unescapeText(get("DESCRIPTION")?.value ?? ""),
    status: (get("STATUS")?.value ?? "").trim().toUpperCase(),
    start,
    end: endProp ? parseTime(endProp, calendarZone) : null,
    durationMs: durationProp ? parseDuration(durationProp.value) : null,
    rrule: get("RRULE")?.value.trim() ?? null,
    exdates,
    recurrenceId: recurrence ? (parseTime(recurrence, calendarZone)?.date.getTime() ?? null) : null,
  };
}

function parseRule(rule: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of rule.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0) out[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1).toUpperCase();
  }
  return out;
}

/** Same wall-clock time on another calendar date, in the event's zone. */
function atWall(start: TimeValue, year: number, month: number, day: number): Date {
  if (start.utc) {
    return new Date(Date.UTC(year, month - 1, day, start.wall.hour, start.wall.minute, start.wall.second));
  }
  return new Date(
    zonedToUtc(year, month, day, start.wall.hour, start.wall.minute, start.zone).getTime() + start.wall.second * 1000,
  );
}

function civil(dayIndex: number): { year: number; month: number; day: number; weekday: number } {
  const date = new Date(dayIndex * DAY_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), weekday: date.getUTCDay() };
}

/** Occurrence start times (ms) for a recurring event, up to `until`. */
function expand(event: RawEvent, fromMs: number, untilMs: number): number[] {
  const rule = parseRule(event.rrule ?? "");
  const freq = rule.FREQ;
  if (freq !== "DAILY" && freq !== "WEEKLY") return [event.start.date.getTime()];
  const interval = Math.max(1, Number(rule.INTERVAL ?? 1) || 1);
  const count = rule.COUNT ? Number(rule.COUNT) : Infinity;
  let ruleUntil = Infinity;
  if (rule.UNTIL) {
    const parsed = parseTime({ name: "UNTIL", params: {}, value: rule.UNTIL }, event.start.zone);
    if (parsed) ruleUntil = parsed.allDay ? parsed.date.getTime() + DAY_MS - 1 : parsed.date.getTime();
  }
  const byDay = (rule.BYDAY ?? "")
    .split(",")
    .map((code) => WEEKDAY_CODES.indexOf(code.replace(/^[+-]?\d+/, "")))
    .filter((index) => index >= 0);
  const startDay = Math.floor(Date.UTC(event.start.wall.year, event.start.wall.month - 1, event.start.wall.day) / DAY_MS);
  const startWeekday = civil(startDay).weekday;
  const days = freq === "WEEKLY" && byDay.length ? byDay : [startWeekday];
  const weekStartCode = WEEKDAY_CODES.indexOf(rule.WKST ?? "MO");
  const weekStart = weekStartCode >= 0 ? weekStartCode : 1;
  const firstWeekDay = startDay - ((startWeekday - weekStart + 7) % 7);
  const out: number[] = [];
  let emitted = 0;
  const limit = Math.min(untilMs, ruleUntil);
  for (let step = 0; step < MAX_STEPS && out.length < MAX_OCCURRENCES; step += 1) {
    const candidates: number[] = [];
    if (freq === "DAILY") {
      candidates.push(startDay + step * interval);
    } else {
      const base = firstWeekDay + step * 7 * interval;
      for (const weekday of days) candidates.push(base + ((weekday - weekStart + 7) % 7));
      candidates.sort((a, b) => a - b);
    }
    let pastLimit = false;
    for (const dayIndex of candidates) {
      if (dayIndex < startDay) continue;
      const { year, month, day, weekday } = civil(dayIndex);
      // In a DAILY rule BYDAY limits which days occur (e.g. weekdays only).
      if (freq === "DAILY" && byDay.length && !byDay.includes(weekday)) continue;
      const at = atWall(event.start, year, month, day).getTime();
      if (at > limit || emitted >= count) {
        pastLimit = true;
        break;
      }
      emitted += 1;
      // Overrides can move an instance by up to a day, so keep a little before the window.
      if (at >= fromMs - DAY_MS) out.push(at);
    }
    if (pastLimit) break;
  }
  return out;
}

function priceFrom(text: string): string | null {
  const match = /\$\s?\d+(?:\.\d{2})?(?:\s*(?:per|\/)\s*\w+)?/i.exec(text);
  return match ? match[0].replace(/\s+/g, " ") : null;
}

/** Parse an iCalendar feed into sessions that start inside the window. */
export function parseIcal(text: string, window: ScrapeWindow): ScrapedSession[] {
  const events = parseEvents(text);
  const fromMs = window.from.getTime();
  const toMs = window.to.getTime();
  const overrides = new Map<string, RawEvent>();
  for (const event of events) {
    if (event.recurrenceId !== null) overrides.set(`${event.uid}|${event.recurrenceId}`, event);
  }
  const out = new Map<string, ScrapedSession>();
  const push = (event: RawEvent, startMs: number, keyMs: number) => {
    if (event.status === "CANCELLED" || event.start.allDay) return;
    if (startMs < fromMs || startMs > toMs) return;
    const length = event.end
      ? event.end.date.getTime() - event.start.date.getTime()
      : event.durationMs;
    const title = event.summary.replace(/\s+/g, " ").trim();
    if (!title) return;
    const key = `${event.uid || title}@${new Date(keyMs).toISOString()}`;
    out.set(key, {
      externalKey: key,
      title,
      startsAt: new Date(startMs).toISOString(),
      endsAt: length && length > 0 ? new Date(startMs + length).toISOString() : null,
      priceText: priceFrom(`${event.summary} ${event.description}`),
    });
  };
  for (const event of events) {
    if (event.recurrenceId !== null) continue;
    const starts = event.rrule ? expand(event, fromMs, toMs) : [event.start.date.getTime()];
    const skip = new Set(event.exdates);
    for (const startMs of starts) {
      if (skip.has(startMs)) continue;
      const override = overrides.get(`${event.uid}|${startMs}`);
      if (override) {
        push(override, override.start.date.getTime(), startMs);
        continue;
      }
      push(event, startMs, startMs);
    }
  }
  // Overrides whose original instance we didn't generate (rule we don't expand) still count.
  for (const [id, override] of overrides) {
    const [, keyMs] = id.split("|");
    const key = `${override.uid}@${new Date(Number(keyMs)).toISOString()}`;
    if (!out.has(key)) push(override, override.start.date.getTime(), Number(keyMs));
  }
  return [...out.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
