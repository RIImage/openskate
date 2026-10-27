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
  teamId: string | null;
  team: TeamSide | null;
  jerseyColor: string | null;
  isTeamCaptain: boolean;
};

export const DEFAULT_SKATE_TEAMS = [
  { name: "White", jerseyColor: "White" },
  { name: "Dark", jerseyColor: "Dark" },
] as const;

/** One label for a configured team. Matching name and color render once. */
export function assignmentLabel(team: { name: string; jerseyColor: string } | null | undefined): string | null {
  if (!team) return null;
  const name = team.name.trim();
  const color = team.jerseyColor.trim();
  if (!name) return color || null;
  if (!color || name.toLowerCase() === color.toLowerCase()) return name;
  return `${name} · ${color}`;
}

/** Map a configured team onto the old light/dark column when the name is one of those sides. */
export function legacySide(name: string, jerseyColor: string): TeamSide | null {
  const nameKey = name.trim().toLowerCase();
  if (nameKey === "white" || nameKey === "light") return "light";
  if (nameKey === "dark" || nameKey === "black") return "dark";
  const colorKey = jerseyColor.trim().toLowerCase();
  if (colorKey === "white" || colorKey === "light") return "light";
  if (colorKey === "dark" || colorKey === "black") return "dark";
  return null;
}

export function assignmentFromTeam(
  team: { id: string; name: string; jerseyColor: string } | null,
  isTeamCaptain: boolean,
): Assignment {
  if (!team) return { teamId: null, team: null, jerseyColor: null, isTeamCaptain: false };
  const jerseyColor = team.jerseyColor.trim();
  return {
    teamId: team.id,
    team: legacySide(team.name, jerseyColor),
    jerseyColor: jerseyColor || null,
    isTeamCaptain,
  };
}

export function assignmentChanged(prev: Assignment, next: Assignment): boolean {
  return prev.teamId !== next.teamId || prev.isTeamCaptain !== next.isTeamCaptain;
}

export function teamLabel(team: TeamSide | null): string | null {
  if (team === "light") return "Light";
  if (team === "dark") return "Dark";
  return null;
}
