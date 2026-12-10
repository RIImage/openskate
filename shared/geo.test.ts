import { describe, expect, it } from "vitest";
import { DEFAULT_RADIUS_MILES, haversineMiles, inSouthernNewEngland, matchesSkill, withinMiles } from "./geo";

const EAST_GREENWICH = { lat: 41.6629, lng: -71.4495 };

const PROVIDENCE = { lat: 41.824, lng: -71.4128 };

describe("haversineMiles", () => {
  it("is zero for the same point", () => {
    expect(haversineMiles(PROVIDENCE, PROVIDENCE)).toBe(0);
  });

  it("matches a known long-haul distance within a mile", () => {
    const nyc = { lat: 40.7128, lng: -74.006 };
    const lax = { lat: 34.0522, lng: -118.2437 };
    const miles = haversineMiles(nyc, lax);
    expect(miles).toBeGreaterThan(2440);
    expect(miles).toBeLessThan(2465);
  });

  it("treats one degree of latitude as about 69 miles", () => {
    const north = { lat: PROVIDENCE.lat + 1, lng: PROVIDENCE.lng };
    expect(haversineMiles(PROVIDENCE, north)).toBeCloseTo(69.1, 0);
  });

  it("keeps East Greenwich inside 40 miles of Warwick and outside Marlborough", () => {
    const thayer = { lat: 41.70679, lng: -71.41543 };
    const marlborough = { lat: 42.36519, lng: -71.59616 };
    expect(withinMiles(EAST_GREENWICH, thayer, DEFAULT_RADIUS_MILES)).toBe(true);
    expect(withinMiles(EAST_GREENWICH, marlborough, DEFAULT_RADIUS_MILES)).toBe(false);
    expect(haversineMiles(EAST_GREENWICH, marlborough)).toBeGreaterThan(45);
    expect(haversineMiles(EAST_GREENWICH, marlborough)).toBeLessThan(55);
  });

  it("keeps a 40-mile optional radius and the three-state list", () => {
    const nearby = { lat: PROVIDENCE.lat + 20 / 69, lng: PROVIDENCE.lng };
    const far = { lat: PROVIDENCE.lat + 70 / 69, lng: PROVIDENCE.lng };
    expect(withinMiles(PROVIDENCE, nearby, DEFAULT_RADIUS_MILES)).toBe(true);
    expect(withinMiles(PROVIDENCE, far, DEFAULT_RADIUS_MILES)).toBe(false);
    expect(inSouthernNewEngland("ri", "All")).toBe(true);
    expect(inSouthernNewEngland("CT", "MA")).toBe(false);
    expect(inSouthernNewEngland("NY", null)).toBe(false);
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
