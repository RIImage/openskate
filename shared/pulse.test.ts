import { describe, expect, it } from "vitest";
import { buildPulse, checkedAgo, dayLabel, easternMidnight, fillDays, parsePulseType, timeRange, type PulseSessionInput } from "./pulse";
import type { Rink, SkateCard } from "./types";

const cranston: Rink = { id: "r-cranston", name: "Cranston Veterans Memorial Rink", address: "900 Phenix Ave", city: "Cranston", region: "RI", lat: 0, lng: 0, createdBy: null };
const adelard: Rink = { id: "r-adelard", name: "Adelard Arena", address: "800 Logee St", city: "Woonsocket", region: "RI", lat: 0, lng: 0, createdBy: null };
const canton: Rink = { id: "r-canton", name: "Canton Ice House", address: "1 Main", city: "Canton", region: "MA", lat: 0, lng: 0, createdBy: null };

function card(id: string, startsAt: string, patch: Partial<SkateCard> = {}): SkateCard {
  return {
    id,
    title: `Skate ${id}`,
    startsAt,
    endsAt: null,
    priceCents: 2000,
    totalSpots: 14,
    spotsRemaining: 3,
    goalieSpots: 2,
    goalieSpotsRemaining: 0,
    goaliePriceCents: 0,
    goaliePriceMode: "free",
    skillLevel: "B",
    notes: null,
    openToPublic: true,
    openGoaliesToPublic: false,
    status: "scheduled",
    rinkId: cranston.id,
    rinkName: cranston.name,
    rinkAddress: "",
    rinkCity: cranston.city,
    rinkRegion: "RI",
    lat: 0,
    lng: 0,
    captainId: "c",
    captainName: "Dana",
    distanceMiles: 0,
    kind: "pickup",
    ...patch,
  };
}

function session(id: string, startsAt: string, patch: Partial<PulseSessionInput> = {}): PulseSessionInput {
  return {
    id,
    rinkId: adelard.id,
    rink: adelard,
    kind: "public_skate",
    title: "Public Skating",
    startsAt,
    endsAt: null,
    priceText: null,
    source: "scrape",
    sourceUrl: "https://schedule.bondsports.co/schedule/Adelard-Arena-Master-Calendar",
    externalKey: id,
    hidden: false,
    lastSeenAt: "2026-12-16T06:00:00.000Z",
    createdAt: "2026-12-16T06:00:00.000Z",
    ...patch,
  };
}

// Wednesday Dec 16, 2026, 10:00 PM Eastern (03:00 UTC on the 17th).
const now = new Date("2026-12-17T03:00:00.000Z");

describe("buildPulse", () => {
  it("orders soonest first and groups by Eastern day, across midnight UTC", () => {
    const { days, total } = buildPulse({
      now,
      checkedAt: {},
      skates: [card("late", "2026-12-17T04:30:00.000Z"), card("tomorrow", "2026-12-17T23:00:00.000Z")],
      sessions: [session("s1", "2026-12-17T03:30:00.000Z"), session("s2", "2026-12-19T17:00:00.000Z")],
    });
    expect(total).toBe(4);
    // 10:30 PM and 11:30 PM Wednesday Eastern are still "Today" even though they are Thursday in UTC.
    expect(days.map((d) => [d.label, d.items.map((i) => i.id)])).toEqual([
      ["Today", ["session:s1", "skate:late"]],
      ["Tomorrow", ["skate:tomorrow"]],
      ["Saturday, Dec 19", ["session:s2"]],
    ]);
  });

  it("drops started, hidden, full, cancelled and beyond-window items", () => {
    const { total, days } = buildPulse({
      now,
      checkedAt: {},
      skates: [
        card("started", "2026-12-17T02:00:00.000Z"),
        card("full", "2026-12-18T23:00:00.000Z", { spotsRemaining: 0 }),
        card("closed", "2026-12-18T23:00:00.000Z", { openToPublic: false }),
        card("cancelled", "2026-12-18T23:00:00.000Z", { status: "cancelled" }),
        // Seven calendar days: today (Wed Dec 16) through Tue Dec 22. 11 PM Tue is in; 12:30 AM Wed Dec 23 is out.
        card("day7", "2026-12-23T04:00:00.000Z"),
        card("day8", "2026-12-23T05:30:00.000Z"),
      ],
      sessions: [session("hidden", "2026-12-18T17:00:00.000Z", { hidden: true })],
    });
    expect(total).toBe(1);
    expect(days[0].items[0].id).toBe("skate:day7");
  });

  it("filters by type and rink, and by region", () => {
    const input = {
      now,
      checkedAt: {},
      skates: [
        card("pickup", "2026-12-18T23:00:00.000Z"),
        card("sub", "2026-12-18T23:30:00.000Z", { kind: "sub" }),
        card("ma", "2026-12-18T23:45:00.000Z", { rinkId: canton.id, rinkRegion: "MA" }),
      ],
      sessions: [
        session("hockey", "2026-12-18T17:00:00.000Z", { kind: "open_hockey" }),
        session("other", "2026-12-18T18:00:00.000Z", { kind: "other" }),
        session("stick", "2026-12-18T15:00:00.000Z", { kind: "stick_puck", rinkId: cranston.id, rink: cranston }),
      ],
      region: "RI",
    };
    const ids = (type: string | null, rinkId: string | null = null) =>
      buildPulse({ ...input, type, rinkId }).days.flatMap((d) => d.items.map((i) => i.id));
    expect(ids("sub")).toEqual(["skate:sub"]);
    expect(ids("pickup")).toEqual(["skate:pickup"]);
    expect(ids("open_hockey")).toEqual(["session:hockey"]);
    expect(ids("stick_puck")).toEqual(["session:stick"]);
    expect(ids("all")).toHaveLength(5);
    expect(ids("nonsense")).toHaveLength(5);
    expect(ids(null, cranston.id)).toEqual(["session:stick", "skate:pickup", "skate:sub"]);
  });

  it("describes subs, pickup spots and rink sessions", () => {
    const { days } = buildPulse({
      now,
      checkedAt: { [adelard.id]: "2026-12-17T00:00:00.000Z" },
      notes: { [adelard.id]: "Bring skates" },
      skates: [
        card("sub", "2026-12-18T23:30:00.000Z", {
          kind: "sub",
          openToPublic: false,
          spotsRemaining: 0,
          openGoaliesToPublic: true,
          goalieSpotsRemaining: 1,
          goaliePriceMode: "custom",
          goaliePriceCents: 1500,
          skillLevel: "C",
        }),
        card("pickup", "2026-12-18T23:00:00.000Z", { openGoaliesToPublic: true, goalieSpotsRemaining: 1 }),
      ],
      sessions: [session("s", "2026-12-18T17:00:00.000Z", { priceText: "$8" })],
    });
    const [s, pickup, sub] = days[0].items;
    expect(sub.detail).toBe("Goalie needed · C level · $15.00");
    expect(sub.href).toBe("/skates/sub");
    expect(pickup.detail).toBe("3 skater spots · 1 goalie spot · $20.00 · B level · goalies free");
    expect(s).toMatchObject({
      detail: "$8",
      href: null,
      note: "Bring skates",
      source: { host: "schedule.bondsports.co", checkedAt: "2026-12-17T00:00:00.000Z", manual: false },
    });
  });

  it("keeps day labels right across the November DST change", () => {
    // Saturday Oct 31, 2026, 11 PM EDT. Sunday Nov 1 has 25 hours.
    const fallNow = new Date("2026-11-01T03:00:00.000Z");
    expect(easternMidnight(fallNow, 1).toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(easternMidnight(fallNow, 2).toISOString()).toBe("2026-11-02T05:00:00.000Z");
    const { days } = buildPulse({
      now: fallNow,
      checkedAt: {},
      skates: [card("sun-late", "2026-11-02T04:30:00.000Z"), card("mon", "2026-11-02T05:30:00.000Z")],
      sessions: [],
    });
    // 11:30 PM EST Sunday is still Sunday ("Tomorrow"); 12:30 AM Monday is the next day.
    expect(days.map((d) => [d.label, d.items.length])).toEqual([
      ["Tomorrow", 1],
      ["Monday, Nov 2", 1],
    ]);
    expect(dayLabel("2026-10-31", fallNow)).toBe("Today");
  });
});

describe("fillDays", () => {
  it("lists all seven days in order, keeping items and adding empty days", () => {
    const { days } = buildPulse({ now, checkedAt: {}, skates: [card("sat", "2026-12-19T23:00:00.000Z")], sessions: [] });
    const filled = fillDays(days, now);
    expect(filled.map((d) => d.label)).toEqual([
      "Today",
      "Tomorrow",
      "Friday, Dec 18",
      "Saturday, Dec 19",
      "Sunday, Dec 20",
      "Monday, Dec 21",
      "Tuesday, Dec 22",
    ]);
    expect(filled.map((d) => d.items.length)).toEqual([0, 0, 0, 1, 0, 0, 0]);
  });
});

describe("pulse helpers", () => {
  it("parses filter values", () => {
    expect(parsePulseType("stick_puck")).toBe("stick_puck");
    expect(parsePulseType("other")).toBe("all");
    expect(parsePulseType(undefined)).toBe("all");
  });

  it("formats checked-ago and time ranges in Eastern time", () => {
    expect(checkedAgo("2026-12-17T00:00:00.000Z", now)).toBe("checked 3h ago");
    expect(checkedAgo("2026-12-17T02:59:30.000Z", now)).toBe("checked just now");
    expect(checkedAgo("2026-12-14T03:00:00.000Z", now)).toBe("checked 3d ago");
    expect(checkedAgo(null, now)).toBeNull();
    expect(timeRange("2026-12-16T15:00:00.000Z", "2026-12-16T17:00:00.000Z")).toBe("10:00 AM – 12:00 PM");
  });
});
