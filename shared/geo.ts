/** States the marketplace covers. Not a search pin. */
export const SOUTHERN_NEW_ENGLAND_STATES = ["RI", "CT", "MA"] as const;

export type SouthernNewEnglandState = (typeof SOUTHERN_NEW_ENGLAND_STATES)[number];

/**
 * Only used so the existing database search, which still takes a point and a
 * radius, can return every rink in Rhode Island, Connecticut, and Massachusetts.
 * Skaters do not see this point.
 */
export const SOUTHERN_NEW_ENGLAND_QUERY = { lat: 42.05, lng: -71.8 };

export const SOUTHERN_NEW_ENGLAND_RADIUS_MILES = 250;

/** East Greenwich, RI. The marketplace starts here when a skater has not shared a location. */
export const EAST_GREENWICH = { lat: 41.6629, lng: -71.4495 };

export const DEFAULT_RADIUS_MILES = 40;

export function inSouthernNewEngland(region: string | null | undefined, filter: string | null | undefined): boolean {
  const code = (region ?? "").trim().toUpperCase();
  if (!SOUTHERN_NEW_ENGLAND_STATES.includes(code as SouthernNewEnglandState)) return false;
  if (!filter || filter === "All") return true;
  return code === filter.toUpperCase();
}

const EARTH_RADIUS_MILES = 3958.7613;

export type LatLng = { lat: number; lng: number };

function toRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance in miles. Mirrors the product rule used by the demo store. */
export function haversineMiles(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function withinMiles(a: LatLng, b: LatLng, miles: number): boolean {
  return haversineMiles(a, b) <= miles;
}

export function matchesSkill(skateSkill: string, filter: string | null | undefined): boolean {
  if (!filter || filter === "All") return true;
  return skateSkill === filter;
}
