import type { RosterStatus, TeamSide } from "./types";

export type SpotEntry = { status: RosterStatus };

/** Pending confirmations and approved-but-unpaid guests hold a spot. Out does not. */
export function spotsTaken(entries: SpotEntry[]): number {
  return entries.filter((entry) => entry.status !== "out").length;
}

export function spotsRemaining(totalSpots: number, entries: SpotEntry[]): number {
  return Math.max(0, totalSpots - spotsTaken(entries));
}

export function canRequestSpot(totalSpots: number, entries: SpotEntry[]): boolean {
  return spotsRemaining(totalSpots, entries) > 0;
}

export function applyPaymentPaid<T extends { status: RosterStatus; paymentStatus: string }>(
  entry: T,
): T {
  return { ...entry, status: "in", paymentStatus: "paid" };
}

export type Assignment = {
  team: TeamSide | null;
  jerseyColor: string | null;
  isTeamCaptain: boolean;
};

/** Jersey color is whatever they wear. It is not derived from Light or Dark. */
export function normalizeAssignment(input: {
  team: TeamSide | null;
  jerseyColor: string | null;
  isTeamCaptain: boolean;
}): Assignment {
  const team = input.team === "light" || input.team === "dark" ? input.team : null;
  const jerseyColor = input.jerseyColor?.trim() || null;
  return { team, jerseyColor, isTeamCaptain: Boolean(team && input.isTeamCaptain) };
}

export function assignmentChanged(prev: Assignment, next: Assignment): boolean {
  return (
    prev.team !== next.team ||
    (prev.jerseyColor ?? "") !== (next.jerseyColor ?? "") ||
    prev.isTeamCaptain !== next.isTeamCaptain
  );
}

export const JERSEY_COLORS = ["White", "Black", "Red", "Blue", "Green", "Yellow", "Orange", "Navy", "Gray", "Maroon"] as const;

export function teamLabel(team: TeamSide | null): string | null {
  if (team === "light") return "Light";
  if (team === "dark") return "Dark";
  return null;
}
