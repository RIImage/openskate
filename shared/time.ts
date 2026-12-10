export const APP_TIME_ZONE = "America/New_York";

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function zonedParts(date: Date, timeZone = APP_TIME_ZONE): ZonedParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const map = Object.fromEntries(fmt.formatToParts(date).map((part) => [part.type, part.value]));
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
    weekday: WEEKDAYS.indexOf(map.weekday),
  };
}

function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = zonedParts(date, timeZone);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - date.getTime();
}

/** Convert a wall-clock time in America/New_York (or another zone) to a UTC Date. */
export function zonedToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone = APP_TIME_ZONE,
): Date {
  const guess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  const first = new Date(guess.getTime() - timeZoneOffsetMs(guess, timeZone));
  return new Date(guess.getTime() - timeZoneOffsetMs(first, timeZone));
}

/** Value for an `<input type="datetime-local">` in Eastern time. */
export function toNyLocalInput(iso: string): string {
  const parts = zonedParts(new Date(iso));
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

export function parseNyLocal(input: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(input.trim());
  if (!match) return null;
  const date = zonedToUtc(
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
  );
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** Next calendar date in Eastern time with this weekday and wall-clock time, strictly after now. */
export function nextWeekdayAt(weekday: number, hour: number, minute = 0, now = new Date()): string {
  for (let offset = 1; offset <= 21; offset += 1) {
    const probe = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
    const parts = zonedParts(probe);
    if (parts.weekday !== weekday) continue;
    return zonedToUtc(parts.year, parts.month, parts.day, hour, minute).toISOString();
  }
  throw new Error("Could not find a matching weekday");
}

export function addMinutes(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60 * 1000).toISOString();
}

/** Same Eastern wall-clock time, this many calendar days later. 8:00 PM stays 8:00 PM across daylight saving. */
export function addEasternDays(iso: string, days: number): string {
  const parts = zonedParts(new Date(iso));
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return zonedToUtc(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate(), parts.hour, parts.minute).toISOString();
}

export function formatWhen(iso: string): string {
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
  return `${label} ET`;
}

export function formatWhenShort(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** On-screen short time. Eastern, and labeled, so a phone in another zone is not misleading. Texts keep formatWhenShort. */
export function formatWhenCard(iso: string): string {
  return `${formatWhenShort(iso)} ET`;
}

export function weekKey(now = new Date()): string {
  const parts = zonedParts(now);
  const utc = zonedToUtc(parts.year, parts.month, parts.day, 12, 0);
  const day = zonedParts(utc).weekday;
  const mondayOffset = day === 0 ? 6 : day - 1;
  const monday = new Date(utc.getTime() - mondayOffset * 24 * 60 * 60 * 1000);
  const mondayParts = zonedParts(monday);
  const month = String(mondayParts.month).padStart(2, "0");
  const date = String(mondayParts.day).padStart(2, "0");
  return `${mondayParts.year}-${month}-${date}`;
}

export function isWithinNextDays(iso: string, days: number, now = new Date()): boolean {
  const start = new Date(iso).getTime();
  const from = now.getTime();
  const to = from + days * 24 * 60 * 60 * 1000;
  return start >= from && start <= to;
}
