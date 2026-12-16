import { describe, expect, it } from "vitest";
import { buildSubPost, skaterSpotsError, subIsOpen, subNeedLine } from "./subs";

const now = new Date("2026-12-16T12:00:00.000Z");
const base = {
  team: "Tuesday Men's C - Red",
  rinkId: "rink",
  startsAt: "2026-12-18T01:00:00.000Z",
  endsAt: "2026-12-18T02:00:00.000Z",
  role: "skater" as const,
  spots: 2,
  skillLevel: "C",
  priceCents: null,
  note: "  Dark jerseys  ",
};

describe("buildSubPost", () => {
  it("stores a skater sub as open skater spots", () => {
    const result = buildSubPost(base, now);
    expect(result).toEqual({
      ok: true,
      fields: expect.objectContaining({
        title: "Tuesday Men's C - Red: sub needed",
        totalSpots: 2,
        goalieSpots: 0,
        priceCents: 0,
        openToPublic: true,
        openGoaliesToPublic: false,
        notes: "Dark jerseys",
        skillLevel: "C",
      }),
    });
  });

  it("stores a goalie sub as open goalie spots with its price", () => {
    const result = buildSubPost({ ...base, team: "", role: "goalie", spots: 1, priceCents: 2500 }, now);
    expect(result.ok && result.fields).toMatchObject({
      title: "League sub: 1 goalie",
      totalSpots: 0,
      goalieSpots: 1,
      goaliePriceMode: "custom",
      goaliePriceCents: 2500,
      openToPublic: false,
      openGoaliesToPublic: true,
    });
  });

  it.each([
    [{ rinkId: "" }, "Pick a rink."],
    [{ startsAt: null }, "Pick a date and time."],
    [{ startsAt: "2026-12-16T11:00:00.000Z", endsAt: null }, "Pick a time that hasn't started yet."],
    [{ endsAt: "2026-12-18T00:00:00.000Z" }, "The game has to end after it starts."],
    [{ spots: 0 }, "Ask for 1 to 10 skaters."],
    [{ role: "goalie" as const, spots: 5 }, "Ask for 1 to 4 goalies."],
    [{ skillLevel: "Z" }, "Pick a skill level."],
    [{ priceCents: -100 }, "Enter a price in dollars, or leave it blank if subs play free."],
  ])("rejects %j", (patch, error) => {
    expect(buildSubPost({ ...base, ...patch }, now)).toEqual({ ok: false, error });
  });
});

describe("sub helpers", () => {
  it("allows 0 skater spots only on subs", () => {
    expect(skaterSpotsError("sub", 0)).toBeNull();
    expect(skaterSpotsError("pickup", 0)).toBe("Spots should be between 2 and 40.");
    expect(skaterSpotsError("pickup", 12)).toBeNull();
  });

  it("knows when a sub is filled and what it still needs", () => {
    const open = { openToPublic: true, spotsRemaining: 2, openGoaliesToPublic: true, goalieSpotsRemaining: 1 };
    expect(subIsOpen(open)).toBe(true);
    expect(subNeedLine(open)).toBe("Goalie needed · 2 skaters needed");
    const filled = { ...open, spotsRemaining: 0, goalieSpotsRemaining: 0 };
    expect(subIsOpen(filled)).toBe(false);
    expect(subNeedLine(filled)).toBe("Filled");
    expect(subIsOpen({ ...open, openToPublic: false, openGoaliesToPublic: false })).toBe(false);
  });
});
