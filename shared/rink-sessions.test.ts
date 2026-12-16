import { describe, expect, it } from "vitest";
import { manualSessionRows, planScrapeMerge } from "./rink-sessions";
import type { RinkSession } from "./types";

const ranAt = "2026-12-16T12:00:00.000Z";
const window = { from: "2026-12-16T05:00:00.000Z", to: "2027-01-16T05:00:00.000Z" };

function row(id: string, externalKey: string, startsAt: string, patch: Partial<RinkSession> = {}): RinkSession {
  return {
    id,
    rinkId: "rink",
    kind: "public_skate",
    title: "Public Skating",
    startsAt,
    endsAt: null,
    priceText: null,
    source: "scrape",
    sourceUrl: "https://example.com",
    externalKey,
    hidden: false,
    lastSeenAt: "2026-12-15T12:00:00.000Z",
    createdAt: "2026-12-15T12:00:00.000Z",
    ...patch,
  };
}

describe("planScrapeMerge", () => {
  it("upserts by key and removes only future scraped rows the rink dropped", () => {
    const existing = [
      row("keep", "a", "2026-12-18T17:00:00.000Z"),
      row("gone", "b", "2026-12-19T17:00:00.000Z"),
      row("past", "c", "2026-12-16T10:00:00.000Z"),
      row("manual", "manual:x:0", "2026-12-20T17:00:00.000Z", { source: "manual" }),
      row("outside", "d", "2027-02-01T17:00:00.000Z"),
      row("other-rink", "e", "2026-12-21T17:00:00.000Z", { rinkId: "other" }),
    ];
    const plan = planScrapeMerge(existing, {
      rinkId: "rink",
      sourceUrl: "https://example.com/schedule",
      window,
      ranAt,
      sessions: [
        { externalKey: "a", title: "Public Skating", startsAt: "2026-12-18T17:00:00.000Z", endsAt: null, priceText: "$8", kind: "public_skate" },
        { externalKey: "new", title: "Stick & Puck", startsAt: "2026-12-22T15:00:00.000Z", endsAt: null, priceText: null, kind: "stick_puck" },
        { externalKey: "new", title: "Stick & Puck", startsAt: "2026-12-22T15:00:00.000Z", endsAt: null, priceText: null, kind: "stick_puck" },
      ],
    });
    expect(plan.removeIds).toEqual(["gone"]);
    expect(plan.upserts.map((u) => u.externalKey)).toEqual(["a", "new"]);
    expect(plan.upserts[0]).toMatchObject({ source: "scrape", sourceUrl: "https://example.com/schedule", lastSeenAt: ranAt, priceText: "$8" });
  });
});

describe("manualSessionRows", () => {
  const base = {
    rinkId: "rink",
    kind: "open_hockey" as const,
    title: "  Noon   Hockey ",
    startsAt: "2026-10-26T16:00:00.000Z",
    endsAt: "2026-10-26T17:30:00.000Z",
    priceText: "$15",
    sourceUrl: "https://www.facebook.com/rink",
    weeks: 3,
  };

  it("repeats weekly at the same Eastern time across the DST change", () => {
    const rows = manualSessionRows(base);
    expect(rows.map((r) => r.startsAt)).toEqual(["2026-10-26T16:00:00.000Z", "2026-11-02T17:00:00.000Z", "2026-11-09T17:00:00.000Z"]);
    expect(rows[1].endsAt).toBe("2026-11-02T18:30:00.000Z");
    expect(rows[0]).toMatchObject({ title: "Noon Hockey", source: "manual", hidden: false, priceText: "$15" });
    expect(new Set(rows.map((r) => r.externalKey)).size).toBe(3);
    expect(rows.every((r) => r.externalKey.startsWith("manual:"))).toBe(true);
  });

  it.each([
    [{ rinkId: "" }, "Pick a rink."],
    [{ title: "x" }, "Name the session, like Public Skate."],
    [{ startsAt: "nope" }, "Pick a date and time."],
    [{ endsAt: "2026-10-26T15:00:00.000Z" }, "The session has to end after it starts."],
    [{ weeks: 13 }, "Repeat for 1 to 12 weeks."],
    [{ sourceUrl: "facebook.com" }, "The schedule link should start with https://"],
  ])("rejects %j", (patch, error) => {
    expect(() => manualSessionRows({ ...base, ...patch })).toThrow(error);
  });
});
