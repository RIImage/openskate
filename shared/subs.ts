import type { GoaliePriceMode, PlayerRole, SkateKind, SkillLevel } from "./types";
import { SKILL_LEVELS } from "./types";

export const MAX_SUB_SKATERS = 10;
export const MAX_SUB_GOALIES = 4;

export type SubPostInput = {
  team: string;
  rinkId: string;
  startsAt: string | null;
  endsAt: string | null;
  role: PlayerRole;
  spots: number;
  skillLevel: string;
  priceCents: number | null;
  note: string;
};

/** The skate fields a sub post is stored as. */
export type SubPostFields = {
  title: string;
  rinkId: string;
  startsAt: string;
  endsAt: string | null;
  totalSpots: number;
  goalieSpots: number;
  priceCents: number;
  goaliePriceCents: number;
  goaliePriceMode: GoaliePriceMode;
  skillLevel: SkillLevel;
  notes: string | null;
  openToPublic: boolean;
  openGoaliesToPublic: boolean;
};

export type SubPostResult = { ok: true; fields: SubPostFields } | { ok: false; error: string };

/** Validate a captain's "Sub needed" post and turn it into skate fields. */
export function buildSubPost(input: SubPostInput, now = new Date()): SubPostResult {
  if (!input.rinkId) return { ok: false, error: "Pick a rink." };
  if (!input.startsAt) return { ok: false, error: "Pick a date and time." };
  if (new Date(input.startsAt).getTime() <= now.getTime()) return { ok: false, error: "Pick a time that hasn't started yet." };
  if (input.endsAt && new Date(input.endsAt).getTime() <= new Date(input.startsAt).getTime()) {
    return { ok: false, error: "The game has to end after it starts." };
  }
  const max = input.role === "goalie" ? MAX_SUB_GOALIES : MAX_SUB_SKATERS;
  if (!Number.isInteger(input.spots) || input.spots < 1 || input.spots > max) {
    return { ok: false, error: input.role === "goalie" ? `Ask for 1 to ${max} goalies.` : `Ask for 1 to ${max} skaters.` };
  }
  if (!SKILL_LEVELS.includes(input.skillLevel as SkillLevel)) return { ok: false, error: "Pick a skill level." };
  if (input.priceCents !== null && (!Number.isInteger(input.priceCents) || input.priceCents < 0)) {
    return { ok: false, error: "Enter a price in dollars, or leave it blank if subs play free." };
  }
  const price = input.priceCents ?? 0;
  const team = input.team.trim().replace(/\s+/g, " ").slice(0, 60);
  const who = input.role === "goalie" ? (input.spots === 1 ? "goalie" : "goalies") : input.spots === 1 ? "skater" : "skaters";
  const title = team ? `${team}: sub needed` : `League sub: ${input.spots} ${who}`;
  const goalie = input.role === "goalie";
  return {
    ok: true,
    fields: {
      title,
      rinkId: input.rinkId,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      totalSpots: goalie ? 0 : input.spots,
      goalieSpots: goalie ? input.spots : 0,
      priceCents: goalie ? 0 : price,
      goaliePriceCents: goalie ? price : 0,
      goaliePriceMode: goalie ? (price > 0 ? "custom" : "free") : "free",
      skillLevel: input.skillLevel as SkillLevel,
      notes: input.note.trim().slice(0, 500) || null,
      openToPublic: !goalie,
      openGoaliesToPublic: goalie,
    },
  };
}

/** Spot limits for a skate of this kind. A sub may ask for goalies only (0 skater spots). */
export function skaterSpotsError(kind: SkateKind, totalSpots: number): string | null {
  if (!Number.isInteger(totalSpots)) return "Enter a whole number of spots.";
  if (kind === "sub") {
    return totalSpots < 0 || totalSpots > 40 ? "Spots should be between 0 and 40." : null;
  }
  return totalSpots < 2 || totalSpots > 40 ? "Spots should be between 2 and 40." : null;
}

/** A sub post is filled when no public spot is still open. */
export function subIsOpen(card: {
  openToPublic: boolean;
  openGoaliesToPublic: boolean;
  spotsRemaining: number;
  goalieSpotsRemaining: number;
}): boolean {
  return (card.openToPublic && card.spotsRemaining > 0) || (card.openGoaliesToPublic && card.goalieSpotsRemaining > 0);
}

/** "2 skaters needed" / "Goalie needed". */
export function subNeedLine(card: {
  openToPublic: boolean;
  openGoaliesToPublic: boolean;
  spotsRemaining: number;
  goalieSpotsRemaining: number;
}): string {
  const parts: string[] = [];
  if (card.openGoaliesToPublic && card.goalieSpotsRemaining > 0) {
    parts.push(card.goalieSpotsRemaining === 1 ? "Goalie needed" : `${card.goalieSpotsRemaining} goalies needed`);
  }
  if (card.openToPublic && card.spotsRemaining > 0) {
    parts.push(card.spotsRemaining === 1 ? "1 skater needed" : `${card.spotsRemaining} skaters needed`);
  }
  return parts.join(" · ") || "Filled";
}
