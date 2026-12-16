import { zonedParts, zonedToUtc } from "./time";

/** Texts one captain may send to players in one calendar month (Eastern). */
export const CAPTAIN_SMS_MONTHLY_LIMIT = 450;

/**
 * Texts a captain sends to players count. Alerts to the captain (spot requests, "I paid"),
 * automatic replies to a player's text, and password resets do not: players trigger those,
 * and they must never use up a captain's allowance.
 */
export const CAPTAIN_SMS_TEMPLATES = ["skate_invite", "skate_blast", "skate_cancelled"] as const;

export function countsTowardAllowance(template: string): boolean {
  return (CAPTAIN_SMS_TEMPLATES as readonly string[]).includes(template);
}

/** Start of the current Eastern calendar month, and of the next one (when the allowance resets). */
export function allowanceMonth(now = new Date()): { start: Date; resetsAt: Date; resetsLabel: string } {
  const parts = zonedParts(now);
  const start = zonedToUtc(parts.year, parts.month, 1, 0, 0);
  const nextYear = parts.month === 12 ? parts.year + 1 : parts.year;
  const nextMonth = parts.month === 12 ? 1 : parts.month + 1;
  const resetsAt = zonedToUtc(nextYear, nextMonth, 1, 0, 0);
  const resetsLabel = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(resetsAt);
  return { start, resetsAt, resetsLabel };
}

export type Allowance = { used: number; limit: number; remaining: number; resetsLabel: string };

export function allowanceFrom(used: number, now = new Date(), limit = CAPTAIN_SMS_MONTHLY_LIMIT): Allowance {
  const safeUsed = Math.max(0, Math.floor(used));
  return { used: safeUsed, limit, remaining: Math.max(0, limit - safeUsed), resetsLabel: allowanceMonth(now).resetsLabel };
}

export function allowanceLine(allowance: Allowance): string {
  return `Texts this month: ${allowance.used} of ${allowance.limit}. Resets ${allowance.resetsLabel}.`;
}

/**
 * Invites and blasts go out whole or not at all. Returns the message to show the captain
 * when the batch would go over, or null when it fits.
 */
export function batchBlockedReason(textsNeeded: number, allowance: Allowance): string | null {
  if (textsNeeded <= allowance.remaining) return null;
  const left = allowance.remaining === 0 ? "You have no texts left" : `You have ${allowance.remaining} of ${allowance.limit} left`;
  return `Nothing was sent. This needs ${textsNeeded} text${textsNeeded === 1 ? "" : "s"}. ${left} this month. The limit resets ${allowance.resetsLabel}.`;
}
