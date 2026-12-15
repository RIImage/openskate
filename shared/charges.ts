import { formatUsd } from "./format";
import { fitSms, SMS_OPENER } from "./sms";
import type { PaymentMethod, RosterStatus } from "./types";

export type ChargeStatus = "unpaid" | "paid" | "waived" | "void";

export type ChargeDecision =
  | { action: "leave" }
  | { action: "void" }
  | { action: "upsert"; status: "unpaid" | "paid" | "waived"; amountCents: number; method: PaymentMethod | null };

/**
 * One charge per roster row.
 * In + a price + not paid adds (or reopens) an unpaid charge.
 * Paid and waived settle it. Out or pending before the skate voids an open charge.
 * Out after the skate starts leaves the charge so a no-show still owes.
 */
export function chargeDecision(input: {
  rosterStatus: RosterStatus;
  paymentStatus: string;
  paymentMethod: PaymentMethod | null;
  priceCents: number;
  skateStartsAt: string;
  now?: Date;
}): ChargeDecision {
  const now = input.now ?? new Date();
  const started = new Date(input.skateStartsAt).getTime() <= now.getTime();
  const price = Math.max(0, input.priceCents);
  if (input.rosterStatus !== "in") {
    return started ? { action: "leave" } : { action: "void" };
  }
  if (price <= 0 || input.paymentStatus === "waived" || input.paymentStatus === "refunded" || input.paymentStatus === "season") {
    return { action: "upsert", status: "waived", amountCents: 0, method: null };
  }
  if (input.paymentStatus === "paid") {
    return { action: "upsert", status: "paid", amountCents: price, method: input.paymentMethod };
  }
  return { action: "upsert", status: "unpaid", amountCents: price, method: input.paymentMethod };
}

export function outstandingCents(amounts: number[]): number {
  return amounts.reduce((sum, cents) => sum + Math.max(0, cents), 0);
}

export type DueBreakdown = {
  priorCents: number;
  thisCents: number;
  totalCents: number;
};

/** Prior unpaid charges plus this skate, when this skate is not already paid or free. */
export function dueBreakdown(input: { priorUnpaidCents: number; thisSkateCents: number; thisSkateSettled: boolean }): DueBreakdown {
  const priorCents = Math.max(0, input.priorUnpaidCents);
  const thisCents = input.thisSkateSettled ? 0 : Math.max(0, input.thisSkateCents);
  return { priorCents, thisCents, totalCents: priorCents + thisCents };
}

export function balanceInviteLine(due: DueBreakdown): string | null {
  if (due.totalCents <= 0) return null;
  if (due.priorCents > 0 && due.thisCents > 0) {
    return `This skate ${formatUsd(due.thisCents)}. Earlier unpaid ${formatUsd(due.priorCents)}. Total due ${formatUsd(due.totalCents)}.`;
  }
  if (due.priorCents > 0) return `You still owe ${formatUsd(due.priorCents)} from earlier skates.`;
  return `This skate ${formatUsd(due.thisCents)}.`;
}

export function remindedWithin24h(sentAt: string | null | undefined, now = new Date()): boolean {
  if (!sentAt) return false;
  const then = new Date(sentAt).getTime();
  if (!Number.isFinite(then)) return false;
  return now.getTime() - then < 24 * 60 * 60 * 1000;
}

export function remindedAgo(sentAt: string | null | undefined, now = new Date()): string | null {
  if (!sentAt) return null;
  const then = new Date(sentAt).getTime();
  if (!Number.isFinite(then)) return null;
  const hours = Math.max(0, Math.floor((now.getTime() - then) / (60 * 60 * 1000)));
  if (hours < 1) return "Reminded just now";
  if (hours < 24) return `Reminded ${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `Reminded ${days}d ago`;
}

export function paymentReminderText(input: {
  owedCents: number;
  skates: Array<{ label: string; amountCents: number }>;
  instructions: string | null;
}): string {
  const lines = input.skates.slice(0, 3).map((skate) => `${skate.label} ${formatUsd(skate.amountCents)}`);
  if (input.skates.length > 3) lines.push(`+${input.skates.length - 3} more`);
  const how = input.instructions?.trim()
    ? `Pay cash at the rink, or ${input.instructions.trim()}`
    : "Pay cash at the rink, or Venmo the captain.";
  return fitSms(`${SMS_OPENER} You owe ${formatUsd(input.owedCents)}. ${lines.join(". ")}. ${how} Reply PAID after you send it.`);
}

export function paidClaimText(input: { playerName: string; owedCents: number; reviewUrl: string }): string {
  return fitSms(`${SMS_OPENER} ${input.playerName} says they paid ${formatUsd(input.owedCents)}. Confirm it: ${input.reviewUrl}`);
}

export function paidClaimReply(captainName: string, owedCents: number): string {
  if (owedCents <= 0) return `${SMS_OPENER} Got it. Your captain still confirms when the payment shows up.`;
  return fitSms(`${SMS_OPENER} Got it. ${captainName} will confirm your ${formatUsd(owedCents)} payment.`);
}
