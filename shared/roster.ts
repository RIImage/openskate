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

export function assignmentChanged(
  prev: { team: TeamSide | null; jerseyColor: string | null },
  next: { team: TeamSide | null; jerseyColor: string | null },
): boolean {
  return prev.team !== next.team || (prev.jerseyColor ?? "") !== (next.jerseyColor ?? "");
}

export function defaultJersey(team: TeamSide | null): string | null {
  if (team === "light") return "White";
  if (team === "dark") return "Black";
  return null;
}

export function teamLabel(team: TeamSide | null): string | null {
  if (team === "light") return "Light";
  if (team === "dark") return "Dark";
  return null;
}
