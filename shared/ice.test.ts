import { describe, expect, it } from "vitest";
import { buildIceSlot, cleanIceContact, groupIceByDay, iceContactHref, planIceMerge, type IceSlotWithRink } from "./ice";
import { dayKey, dayLabel } from "./pulse";
import type { IceSlot } from "./types";

const now = new Date("2026-12-16T15:00:00.000Z");
const draft = { rinkId: "r1", startsAt: "2026-12-18T02:00:00.000Z", minutes: 60, priceText: " $350/hr ", contactName: "Front desk", contact: "401-555-0181", notes: "" };

describe("ice for rent", () => {
  it("builds a pending post with a clean contact and end time", () => {
    const row = buildIceSlot(draft, { status: "pending", source: "posted", now });
    expect(row).toMatchObject({ status: "pending", source: "posted", contact: "(401) 555-0181", priceText: "$350/hr", notes: null, endsAt: "2026-12-18T03:00:00.000Z" });
  });

  it("rejects past, far-future, bad lengths and missing contact", () => {
    expect(() => buildIceSlot({ ...draft, startsAt: "2026-12-15T02:00:00.000Z" }, { status: "pending", source: "posted", now })).toThrow(/hasn't started/);
    expect(() => buildIceSlot({ ...draft, startsAt: "2027-06-01T02:00:00.000Z" }, { status: "pending", source: "posted", now })).toThrow(/120 days/);
    expect(() => buildIceSlot({ ...draft, minutes: 5 }, { status: "pending", source: "posted", now })).toThrow(/15 to 360/);
    expect(() => buildIceSlot({ ...draft, contact: "call us" }, { status: "pending", source: "posted", now })).toThrow(/phone number, email or booking link/);
    expect(() => buildIceSlot({ ...draft, rinkId: "" }, { status: "pending", source: "posted", now })).toThrow(/rink/);
  });

  it("accepts phone, email or a web link, and makes the right button link", () => {
    expect(cleanIceContact("1 (401) 555 0181")).toBe("(401) 555-0181");
    expect(cleanIceContact("Ice@Rink.com")).toBe("ice@rink.com");
    expect(cleanIceContact("https://rink.example/book")).toBe("https://rink.example/book");
    expect(cleanIceContact("javascript:alert(1)")).toBeNull();
    expect(iceContactHref("(401) 555-0181")).toBe("tel:+14015550181");
    expect(iceContactHref("ice@rink.com")).toBe("mailto:ice@rink.com");
    expect(iceContactHref("https://rink.example/book")).toBe("https://rink.example/book");
  });

  it("merges scraped slots: updates by key, removes future ones the rink dropped, keeps posted and past", () => {
    const base = { rinkId: "r1", endsAt: null, priceText: null, contactName: null, contact: null, notes: null, status: "open" as const, sourceUrl: null, lastSeenAt: null, createdAt: now.toISOString() };
    const existing: IceSlot[] = [
      { ...base, id: "a", source: "scrape", externalKey: "finnly-ice:1", startsAt: "2026-12-18T02:00:00.000Z" },
      { ...base, id: "b", source: "scrape", externalKey: "finnly-ice:2", startsAt: "2026-12-19T02:00:00.000Z" },
      { ...base, id: "c", source: "scrape", externalKey: "finnly-ice:3", startsAt: "2026-12-16T12:00:00.000Z" },
      { ...base, id: "d", source: "posted", externalKey: null, startsAt: "2026-12-19T02:00:00.000Z" },
    ];
    const plan = planIceMerge(existing, {
      rinkId: "r1",
      slots: [{ externalKey: "finnly-ice:1", startsAt: "2026-12-18T02:00:00.000Z", endsAt: null, priceText: null, notes: null }],
      sourceUrl: "https://rink.finnlyconnect.com/schedule/1",
      window: { from: now.toISOString(), to: "2027-01-06T15:00:00.000Z" },
      ranAt: now.toISOString(),
    });
    expect(plan.upserts.map((row) => row.externalKey)).toEqual(["finnly-ice:1"]);
    expect(plan.upserts[0]).not.toHaveProperty("status");
    expect(plan.removeIds).toEqual(["b"]);
  });

  it("groups by Eastern day, soonest first", () => {
    const rink = { id: "r1", name: "Boss", address: "", city: "Kingston", region: "RI", lat: 0, lng: 0, createdBy: null };
    const slot = (id: string, startsAt: string) => ({ id, rinkId: "r1", startsAt, rink }) as unknown as IceSlotWithRink;
    const days = groupIceByDay([slot("late", "2026-12-17T04:30:00.000Z"), slot("early", "2026-12-16T20:00:00.000Z"), slot("tmrw", "2026-12-17T20:00:00.000Z")], now, dayLabel, dayKey);
    expect(days.map((d) => [d.label, d.slots.map((s) => s.id)])).toEqual([
      ["Today", ["early", "late"]],
      ["Tomorrow", ["tmrw"]],
    ]);
  });
});
