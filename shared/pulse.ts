import { formatUsd } from "./format";
import { SESSION_KIND_LABEL } from "./rink-scrapers/classify";
import { sourceHost } from "./rink-scrapers/sources";
import { marketplaceSpotLine, priceForRole } from "./roster";
import { subNeedLine } from "./subs";
import { APP_TIME_ZONE, zonedParts, zonedToUtc } from "./time";
import type { Rink, RinkSession, RinkSessionKind, SkateCard } from "./types";

export type PulseType = "pickup" | "sub" | RinkSessionKind;

/** Filter chips, in order. "other" rink sessions only show under All. */
export const PULSE_FILTERS: Array<{ value: PulseType | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "pickup", label: "Pickup spots" },
  { value: "sub", label: "League subs" },
  { value: "open_hockey", label: "Open hockey" },
  { value: "stick_puck", label: "Stick & puck" },
  { value: "public_skate", label: "Public skate" },
];

export const PULSE_TYPE_LABEL: Record<PulseType, string> = {
  pickup: "Pickup spots",
  sub: "League sub",
  ...SESSION_KIND_LABEL,
};

export const PULSE_DAYS = 7;

export type PulseItem = {
  id: string;
  type: PulseType;
  title: string;
  startsAt: string;
  endsAt: string | null;
  rinkId: string;
  rinkName: string;
  rinkCity: string;
  /** "3 skater spots · $20" or "$10" or "Goalie needed". */
  detail: string | null;
  /** Our own page for captain posts; null for rink sessions (they link to the rink). */
  href: string | null;
  /** Rink sessions only: where it came from and when we last checked. */
  source: { host: string | null; url: string | null; checkedAt: string | null; manual: boolean } | null;
  note: string | null;
};

export type PulseDay = { key: string; label: string; items: PulseItem[] };

export type PulseSessionInput = RinkSession & { rink: Rink };

export type PulseInput = {
  skates: SkateCard[];
  sessions: PulseSessionInput[];
  /** Last successful check per rink, for "checked 3h ago". */
  checkedAt: Record<string, string | null>;
  /** Caveat per rink ("Brown ID may be required"). */
  notes?: Record<string, string | null>;
  now: Date;
  days?: number;
  type?: string | null;
  rinkId?: string | null;
  region?: string | null;
};

export function parsePulseType(value: string | null | undefined): PulseType | "all" {
  return PULSE_FILTERS.some((filter) => filter.value === value) ? (value as PulseType | "all") : "all";
}

export function dayKey(date: Date): string {
  const parts = zonedParts(date);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

/** Midnight Eastern, `offset` calendar days from the day `now` falls on. */
export function easternMidnight(now: Date, offset: number): Date {
  const parts = zonedParts(now);
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + offset));
  return zonedToUtc(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate(), 0, 0);
}

export function dayLabel(key: string, now: Date): string {
  if (key === dayKey(now)) return "Today";
  if (key === dayKey(easternMidnight(now, 1))) return "Tomorrow";
  const [year, month, day] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { timeZone: APP_TIME_ZONE, weekday: "long", month: "short", day: "numeric" }).format(
    zonedToUtc(year, month, day, 12, 0),
  );
}

function skateItem(card: SkateCard): PulseItem {
  const sub = card.kind === "sub";
  let detail: string;
  if (sub) {
    const goalie = card.openGoaliesToPublic && card.goalieSpotsRemaining > 0;
    const price = goalie ? priceForRole(card, "goalie") : card.priceCents;
    detail = `${subNeedLine(card)} · ${card.skillLevel === "Mixed" ? "Mixed skill" : `${card.skillLevel} level`}${price > 0 ? ` · ${formatUsd(price)}` : " · Free"}`;
  } else {
    const freeGoalies = card.openGoaliesToPublic && card.goalieSpotsRemaining > 0 && priceForRole(card, "goalie") <= 0;
    detail = `${marketplaceSpotLine(card)} · ${formatUsd(card.priceCents)} · ${card.skillLevel === "Mixed" ? "Mixed skill" : `${card.skillLevel} level`}${freeGoalies ? " · goalies free" : ""}`;
  }
  return {
    id: `skate:${card.id}`,
    type: sub ? "sub" : "pickup",
    title: card.title,
    startsAt: card.startsAt,
    endsAt: card.endsAt,
    rinkId: card.rinkId,
    rinkName: card.rinkName,
    rinkCity: card.rinkCity,
    detail,
    href: `/skates/${card.id}`,
    source: null,
    note: null,
  };
}

function sessionItem(session: PulseSessionInput, checkedAt: string | null, note: string | null): PulseItem {
  return {
    id: `session:${session.id}`,
    type: session.kind,
    title: session.title,
    startsAt: session.startsAt,
    endsAt: session.endsAt,
    rinkId: session.rinkId,
    rinkName: session.rink.name,
    rinkCity: session.rink.city,
    detail: session.priceText,
    href: null,
    source: {
      host: sourceHost(session.sourceUrl),
      url: session.sourceUrl,
      checkedAt: session.source === "manual" ? null : checkedAt ?? session.lastSeenAt,
      manual: session.source === "manual",
    },
    note,
  };
}

/** Everything open on the ice in the next few days, grouped by Eastern calendar day, soonest first. */
export function buildPulse(input: PulseInput): { days: PulseDay[]; total: number; type: PulseType | "all" } {
  const type = parsePulseType(input.type);
  const from = input.now.getTime();
  const until = easternMidnight(input.now, input.days ?? PULSE_DAYS).getTime();
  const inWindow = (iso: string) => {
    const at = new Date(iso).getTime();
    return at > from && at < until;
  };
  const region = input.region?.toUpperCase() ?? null;
  const items: PulseItem[] = [];
  for (const card of input.skates) {
    if (card.status !== "scheduled" || !inWindow(card.startsAt)) continue;
    if (region && card.rinkRegion.toUpperCase() !== region) continue;
    const listed =
      (card.openToPublic && card.spotsRemaining > 0) || (card.openGoaliesToPublic && card.goalieSpotsRemaining > 0);
    if (!listed) continue;
    items.push(skateItem(card));
  }
  for (const session of input.sessions) {
    if (session.hidden || !inWindow(session.startsAt)) continue;
    if (region && session.rink.region.toUpperCase() !== region) continue;
    items.push(sessionItem(session, input.checkedAt[session.rinkId] ?? null, input.notes?.[session.rinkId] ?? null));
  }
  const filtered = items.filter(
    (item) => (type === "all" || item.type === type) && (!input.rinkId || item.rinkId === input.rinkId),
  );
  filtered.sort(
    (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.rinkName.localeCompare(b.rinkName) || a.id.localeCompare(b.id),
  );
  const days: PulseDay[] = [];
  for (const item of filtered) {
    const key = dayKey(new Date(item.startsAt));
    let day = days[days.length - 1];
    if (!day || day.key !== key) {
      day = { key, label: dayLabel(key, input.now), items: [] };
      days.push(day);
    }
    day.items.push(item);
  }
  return { days, total: filtered.length, type };
}

/** "Checked 3h ago" / "checked just now" / "checked 2d ago". */
export function checkedAgo(iso: string | null, now: Date): string | null {
  if (!iso) return null;
  const minutes = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60000));
  if (minutes < 2) return "checked just now";
  if (minutes < 60) return `checked ${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `checked ${hours}h ago`;
  return `checked ${Math.round(hours / 24)}d ago`;
}

/** "10:00 AM – 12:00 PM" in Eastern time. */
export function timeRange(startsAt: string, endsAt: string | null): string {
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: APP_TIME_ZONE, hour: "numeric", minute: "2-digit" });
  const start = fmt.format(new Date(startsAt));
  return endsAt ? `${start} – ${fmt.format(new Date(endsAt))}` : start;
}

/** Every day in the window, in order, with the feed's items placed in; days with nothing get an empty list. */
export function fillDays(days: PulseDay[], now: Date, count = PULSE_DAYS): PulseDay[] {
  const byKey = new Map(days.map((day) => [day.key, day]));
  const out: PulseDay[] = [];
  for (let offset = 0; offset < count; offset += 1) {
    const key = dayKey(new Date(easternMidnight(now, offset).getTime() + 12 * 60 * 60 * 1000));
    out.push(byKey.get(key) ?? { key, label: dayLabel(key, now), items: [] });
  }
  return out;
}
