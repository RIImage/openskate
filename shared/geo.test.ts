import { describe, expect, it } from "vitest";
import { EAST_GREENWICH, DEFAULT_RADIUS_MILES, haversineMiles, matchesSkill, withinMiles } from "./geo";

describe("haversineMiles", () => {
  it("is zero for the same point", () => {
    expect(haversineMiles(EAST_GREENWICH, EAST_GREENWICH)).toBe(0);
  });

  it("matches a known long-haul distance within a mile", () => {
    const nyc = { lat: 40.7128, lng: -74.006 };
    const lax = { lat: 34.0522, lng: -118.2437 };
    const miles = haversineMiles(nyc, lax);
    expect(miles).toBeGreaterThan(2440);
    expect(miles).toBeLessThan(2465);
  });

  it("treats one degree of latitude as about 69 miles", () => {
    const north = { lat: EAST_GREENWICH.lat + 1, lng: EAST_GREENWICH.lng };
    expect(haversineMiles(EAST_GREENWICH, north)).toBeCloseTo(69.1, 0);
  });

  it("keeps a 40-mile radius around East Greenwich", () => {
    const nearby = { lat: EAST_GREENWICH.lat + 20 / 69, lng: EAST_GREENWICH.lng };
    const far = { lat: EAST_GREENWICH.lat + 70 / 69, lng: EAST_GREENWICH.lng };
    expect(withinMiles(EAST_GREENWICH, nearby, DEFAULT_RADIUS_MILES)).toBe(true);
    expect(withinMiles(EAST_GREENWICH, far, DEFAULT_RADIUS_MILES)).toBe(false);
  });
});

describe("matchesSkill", () => {
  it("lets All through and filters a level", () => {
    expect(matchesSkill("B", null)).toBe(true);
    expect(matchesSkill("B", "All")).toBe(true);
    expect(matchesSkill("B", "B")).toBe(true);
    expect(matchesSkill("A", "B")).toBe(false);
  });
});
