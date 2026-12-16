import type { IceSlot, IceSlotSource, IceSlotStatus, Rink } from "./types";

export const ICE_DAYS = 21;
export const ICE_MAX_DAYS_AHEAD = 120;
export const ICE_STATUSES: IceSlotStatus[] = ["pending", "open", "booked", "hidden"];

export type IceSlotWithRink = IceSlot & { rink: Rink };

export type IceSlotDraft = {
  rinkId: string;
  startsAt: string;
  minutes: number;
  priceText: string;
  contactName: string;
  contact: string;
  notes: string;
};

export type IceSlotRow = Omit<IceSlot, "id" | "createdAt">;

export function parseIceStatus(value: unknown): IceSlotStatus | null {
  return ICE_STATUSES.includes(value as IceSlotStatus) ? (value as IceSlotStatus) : null;
}

function tidy(value: string, max: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

/** Phone (10 digits), email, or an http(s) booking link. Returns the cleaned value or null. */
export function cleanIceContact(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return value.toLowerCase().slice(0, 120);
  if (/^https?:\/\/\S+$/i.test(value)) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:" ? url.toString().slice(0, 300) : null;
    } catch {
      return null;
    }
  }
  const digits = value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  if (digits.length === 10) return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  return null;
}

/** tel:, mailto: or the link itself, for the "Contact to book" button. */
export function iceContactHref(contact: string | null): string | null {
  if (!contact) return null;
  if (contact.includes("@")) return `mailto:${contact}`;
  if (/^https?:\/\//i.test(contact)) return contact;
  const digits = contact.replace(/\D/g, "");
  return digits.length === 10 ? `tel:+1${digits}` : null;
}

/** Validate a posted or admin-entered slot. Throws a readable Error. */
export function buildIceSlot(draft: IceSlotDraft, options: { status: IceSlotStatus; source: IceSlotSource; now?: Date }): IceSlotRow {
  const now = options.now ?? new Date();
  if (!draft.rinkId) throw new Error("Pick the rink.");
  const start = new Date(draft.startsAt);
  if (Number.isNaN(start.getTime())) throw new Error("Pick a date and start time.");
  if (start.getTime() <= now.getTime()) throw new Error("Pick a time that hasn't started yet.");
  if (start.getTime() > now.getTime() + ICE_MAX_DAYS_AHEAD * 86400000) throw new Error(`Post ice up to ${ICE_MAX_DAYS_AHEAD} days ahead.`);
  if (!Number.isInteger(draft.minutes) || draft.minutes < 15 || draft.minutes > 360) throw new Error("Length must be 15 to 360 minutes.");
  const contact = cleanIceContact(draft.contact);
  if (!contact) throw new Error("Add a phone number, email or booking link so teams can book it.");
  const priceText = tidy(draft.priceText, 40) || null;
  return {
    rinkId: draft.rinkId,
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + draft.minutes * 60000).toISOString(),
    priceText,
    contactName: tidy(draft.contactName, 60) || null,
    contact,
    notes: tidy(draft.notes, 300) || null,
    status: options.status,
    source: options.source,
    sourceUrl: null,
    externalKey: null,
    lastSeenAt: null,
  };
}

/** A rentable slot read from a rink's own calendar. */
export type ScrapedIceSlot = { externalKey: string; startsAt: string; endsAt: string | null; priceText: string | null; notes: string | null };

export type IceScrapeRun = {
  rinkId: string;
  slots: ScrapedIceSlot[];
  sourceUrl: string;
  window: { from: string; to: string };
  ranAt: string;
};

/**
 * Same rule as rink sessions: upsert by key, and remove future scraped slots in the window the rink
 * no longer lists (booked or withdrawn). Posted, admin and past rows are never removed.
 * Status is not part of the upsert, so an admin's hide or "booked" survives reruns.
 */
export function planIceMerge(existing: IceSlot[], run: IceScrapeRun) {
  const upserts = new Map<string, Omit<IceSlotRow, "status">>();
  for (const slot of run.slots) {
    upserts.set(slot.externalKey, {
      rinkId: run.rinkId,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      priceText: slot.priceText?.slice(0, 40) ?? null,
      contactName: null,
      contact: null,
      notes: slot.notes?.slice(0, 300) ?? null,
      source: "scrape",
      sourceUrl: run.sourceUrl,
      externalKey: slot.externalKey,
      lastSeenAt: run.ranAt,
    });
  }
  const from = Date.parse(run.window.from);
  const to = Date.parse(run.window.to);
  const ranAt = Date.parse(run.ranAt);
  const removeIds = existing
    .filter((row) => {
      if (row.rinkId !== run.rinkId || row.source !== "scrape" || !row.externalKey || upserts.has(row.externalKey)) return false;
      const at = Date.parse(row.startsAt);
      return at > ranAt && at >= from && at <= to;
    })
    .map((row) => row.id);
  return { upserts: [...upserts.values()], removeIds };
}

export type IceDay = { key: string; label: string; slots: IceSlotWithRink[] };

/** Group open slots by Eastern day, soonest first. */
export function groupIceByDay(slots: IceSlotWithRink[], now: Date, labelFor: (key: string, now: Date) => string, keyFor: (date: Date) => string): IceDay[] {
  const days: IceDay[] = [];
  for (const slot of [...slots].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))) {
    const key = keyFor(new Date(slot.startsAt));
    let day = days[days.length - 1];
    if (!day || day.key !== key) {
      day = { key, label: labelFor(key, now), slots: [] };
      days.push(day);
    }
    day.slots.push(slot);
  }
  return days;
}
