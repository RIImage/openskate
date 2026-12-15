import { formatUsd } from "./format";
import type { GoaliePriceMode, PlayerRole, RosterStatus, TeamSide } from "./types";

export type SpotEntry = { status: RosterStatus; role?: PlayerRole };

export function parsePlayerRole(value: unknown): PlayerRole {
  return value === "goalie" ? "goalie" : "skater";
}

export function roleLabel(role: PlayerRole): string {
  return role === "goalie" ? "Goalie" : "Skater";
}

export function parseGoaliePriceMode(value: unknown): GoaliePriceMode {
  return value === "same" || value === "custom" ? value : "free";
}

export function priceForRole(
  skate: { priceCents: number; goaliePriceCents: number; goaliePriceMode?: GoaliePriceMode },
  role: PlayerRole,
): number {
  if (role !== "goalie") return skate.priceCents;
  const mode = skate.goaliePriceMode ?? "free";
  if (mode === "same") return skate.priceCents;
  if (mode === "custom") return skate.goaliePriceCents;
  return 0;
}

export function goaliesConfirmed(entries: Array<{ status: RosterStatus; role?: PlayerRole }>): number {
  return entries.filter((entry) => entry.status === "in" && parsePlayerRole(entry.role) === "goalie").length;
}

export function skatersConfirmed(entries: Array<{ status: RosterStatus; role?: PlayerRole }>): number {
  return entries.filter((entry) => entry.status === "in" && parsePlayerRole(entry.role) === "skater").length;
}

export function goaliesNeeded(goalieSpots: number, confirmedGoalies: number): number {
  return Math.max(0, goalieSpots - confirmedGoalies);
}

export function needGoalieLabel(needed: number): string {
  return needed === 1 ? "Need 1 goalie" : `Need ${needed} goalies`;
}

export type MarketplacePosition = "any" | "skater" | "goalie";

export function skateIsListed(
  card: { openToPublic: boolean; spotsRemaining: number; openGoaliesToPublic: boolean; goalieSpotsRemaining: number },
  position: MarketplacePosition = "any",
): boolean {
  const skater = card.openToPublic && card.spotsRemaining > 0;
  const goalie = card.openGoaliesToPublic && card.goalieSpotsRemaining > 0;
  if (position === "skater") return skater;
  if (position === "goalie") return goalie;
  return skater || goalie;
}

export function marketplaceSpotLine(card: {
  openToPublic: boolean;
  spotsRemaining: number;
  openGoaliesToPublic: boolean;
  goalieSpotsRemaining: number;
}): string {
  const parts: string[] = [];
  if (card.openToPublic) {
    parts.push(card.spotsRemaining === 0 ? "Skaters full" : `${card.spotsRemaining} skater spot${card.spotsRemaining === 1 ? "" : "s"}`);
  }
  if (card.openGoaliesToPublic) {
    parts.push(
      card.goalieSpotsRemaining === 0
        ? "Goalies full"
        : `${card.goalieSpotsRemaining} goalie spot${card.goalieSpotsRemaining === 1 ? "" : "s"}`,
    );
  }
  return parts.join(" · ") || "Full";
}

export function captainRequestSubject(role: PlayerRole, name: string, when: string): string {
  return `${role === "goalie" ? "Goalie" : "Skater"} request: ${name} for ${when}`;
}

/** What this player is being asked to do, including a free goalie spot. */
export function roleSpotLine(role: PlayerRole, priceCents: number): string {
  if (role === "goalie" && priceCents <= 0) return "You're the goalie. No charge.";
  if (role === "goalie") return `You're the goalie. ${formatUsd(priceCents)}.`;
  if (priceCents <= 0) return "Skater spot. No charge.";
  return `Skater spot. ${formatUsd(priceCents)}.`;
}

export function rosterStatusLabel(status: RosterStatus): string {
  if (status === "in") return "In";
  if (status === "out") return "Out";
  return "Not confirmed";
}

export function joinStatusLabel(status: "pending" | "approved" | "declined"): string {
  if (status === "approved") return "Approved";
  if (status === "declined") return "Declined";
  return "Waiting on the captain";
}

/** What to do when the same person asks again. A decline can be reopened. An approval stays. */
export function joinReuse(status: "pending" | "approved" | "declined"): "refresh" | "reopen" | "keep" {
  if (status === "declined") return "reopen";
  if (status === "pending") return "refresh";
  return "keep";
}

/** Captain-facing goalie price. "Same as skaters" uses the skater price, not the stored zero. */
export function goaliePriceLabel(skate: { priceCents: number; goaliePriceCents: number; goaliePriceMode?: GoaliePriceMode }): string {
  const price = priceForRole(skate, "goalie");
  return price <= 0 ? "Goalies free" : `${formatUsd(price)} goalie`;
}

/** Pending confirmations and approved guests hold a spot. Out does not. Goalies and skaters are separate. */
export function spotsTaken(entries: SpotEntry[], role: PlayerRole = "skater"): number {
  return entries.filter((entry) => entry.status !== "out" && parsePlayerRole(entry.role) === role).length;
}

export function spotsRemaining(totalSpots: number, entries: SpotEntry[], role: PlayerRole = "skater"): number {
  return Math.max(0, totalSpots - spotsTaken(entries, role));
}

export function canRequestSpot(totalSpots: number, entries: SpotEntry[], role: PlayerRole = "skater"): boolean {
  return spotsRemaining(totalSpots, entries, role) > 0;
}

export function hasOpenIce(skate: { totalSpots: number; goalieSpots: number }, entries: SpotEntry[]): boolean {
  return (
    spotsRemaining(skate.totalSpots, entries, "skater") > 0 ||
    (skate.goalieSpots > 0 && spotsRemaining(skate.goalieSpots, entries, "goalie") > 0)
  );
}

/** Marketplace line. Skates with no goalie spots keep the older "spots left" wording. */
export function publicSpotLine(card: { spotsRemaining: number; goalieSpots: number; goalieSpotsRemaining: number }): string {
  if (card.goalieSpots <= 0) {
    return card.spotsRemaining === 1 ? "1 spot left" : `${card.spotsRemaining} spots left`;
  }
  const skaters = card.spotsRemaining === 0 ? "Skaters full" : `${card.spotsRemaining} skater spot${card.spotsRemaining === 1 ? "" : "s"}`;
  const goalies =
    card.goalieSpotsRemaining === 0 ? "Goalies full" : `${card.goalieSpotsRemaining} goalie spot${card.goalieSpotsRemaining === 1 ? "" : "s"}`;
  return `${skaters} · ${goalies}`;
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
/** Plain text a captain can paste into a group chat. In players only, grouped by team. */
export function whosInPlainText(input: {
  title: string;
  whenLabel: string;
  rinkName: string;
  teams: Array<{ id: string; label: string }>;
  players: Array<{ fullName: string; role: PlayerRole; teamId: string | null }>;
}): string {
  const byTeam = new Map<string, string[]>();
  const unassigned: string[] = [];
  for (const player of [...input.players].sort((a, b) => a.fullName.localeCompare(b.fullName))) {
    const line = player.role === "goalie" ? `${player.fullName} (goalie)` : player.fullName;
    if (!player.teamId) {
      unassigned.push(line);
      continue;
    }
    const list = byTeam.get(player.teamId) ?? [];
    list.push(line);
    byTeam.set(player.teamId, list);
  }
  const blocks: string[] = [];
  for (const team of input.teams) {
    const names = byTeam.get(team.id);
    if (!names?.length) continue;
    blocks.push([team.label, ...names.map((name) => `- ${name}`)].join("\n"));
  }
  if (unassigned.length) blocks.push(["No team", ...unassigned.map((name) => `- ${name}`)].join("\n"));
  const goalies = input.players.filter((player) => player.role === "goalie").length;
  const skaters = input.players.length - goalies;
  const counts = `${input.players.length} in · ${goalies} goalie${goalies === 1 ? "" : "s"} · ${skaters} skater${skaters === 1 ? "" : "s"}`;
  return [input.title, input.whenLabel, input.rinkName, "", blocks.join("\n\n"), "", counts].filter((part) => part !== undefined).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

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

/**
 * A skate already on the schedule at the same rink and start time, if any.
 * Used before "Same time next week" so a second tap opens the copy instead of making another.
 */
export function findSameSlot<T extends { id: string; rinkId: string; startsAt: string; status: string }>(
  skates: T[],
  slot: { rinkId: string; startsAt: string },
  ignoreId?: string,
): T | null {
  const at = new Date(slot.startsAt).getTime();
  return (
    skates.find(
      (skate) =>
        skate.id !== ignoreId &&
        skate.status !== "cancelled" &&
        skate.rinkId === slot.rinkId &&
        new Date(skate.startsAt).getTime() === at,
    ) ?? null
  );
}

/**
 * Season pass holders who belong on a new skate: same group as the skate (or both groupless),
 * not already on its roster. They join as Pending with payment marked "season".
 */
export function seasonPassAdds<T extends { id: string; groupId: string | null; seasonPass?: boolean }>(
  contacts: T[],
  groupId: string | null,
  alreadyOn: Iterable<string | null> = [],
): T[] {
  const taken = new Set(alreadyOn);
  return contacts.filter(
    (contact) => contact.seasonPass === true && (contact.groupId ?? null) === (groupId ?? null) && !taken.has(contact.id),
  );
}

export type TeamBoardPlayer = {
  id: string;
  fullName: string;
  role: PlayerRole;
  status: RosterStatus;
  teamId: string | null;
  isTeamCaptain: boolean;
};

/** "Dana Ricci" -> "Dana R." so players can see teammates without the full roster leaking. */
export function shortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? "Player";
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/** What a player sees on their link: In and Pending only, short names, no contact info. */
export function playerTeamBoard(
  rows: Array<TeamBoardPlayer>,
): TeamBoardPlayer[] {
  return rows
    .filter((row) => row.status !== "out")
    .map((row) => ({
      id: row.id,
      fullName: shortName(row.fullName),
      role: row.role,
      status: row.status,
      teamId: row.teamId,
      isTeamCaptain: row.isTeamCaptain,
    }));
}
