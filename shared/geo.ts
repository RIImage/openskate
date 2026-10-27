export const EAST_GREENWICH = {
  lat: 41.6629,
  lng: -71.4495,
  label: "East Greenwich, RI",
};

export const DEFAULT_RADIUS_MILES = 40;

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
