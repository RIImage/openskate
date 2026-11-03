import type { PaymentMethod, RosterStatus } from "./types";

export type Payable = {
  status: RosterStatus;
  paymentStatus: string;
  paymentMethod: PaymentMethod | null;
  /** This player's price. Falls back to the skate's skater price when omitted. */
  amountCents?: number;
};

export function parsePaymentMethod(value: unknown): PaymentMethod | null {
  const raw = String(value ?? "");
  return raw === "cash" || raw === "app" ? raw : null;
}

export function paymentMethodLabel(method: PaymentMethod | null): string {
  if (method === "cash") return "Cash";
  if (method === "app") return "App";
  return "Not chosen";
}

/** Skate text wins. Otherwise the captain's account text. */
export function resolvePaymentInstructions(skate: string | null | undefined, profile: string | null | undefined): string | null {
  const local = skate?.trim();
  if (local) return local;
  const fallback = profile?.trim();
  return fallback || null;
}

export function paymentSummary(entries: Payable[], priceCents: number) {
  const active = entries.filter((entry) => entry.status !== "out");
  const settled = (entry: Payable) =>
    entry.paymentStatus === "paid" || entry.paymentStatus === "waived" || entry.paymentStatus === "refunded";
  const paid = active.filter((entry) => entry.paymentStatus === "paid");
  return {
    paidCount: paid.length,
    cashDue: active.filter((entry) => entry.paymentMethod === "cash" && !settled(entry)).length,
    appDue: active.filter((entry) => entry.paymentMethod === "app" && !settled(entry)).length,
    collectedCents: paid.reduce((sum, entry) => sum + Math.max(0, entry.amountCents ?? priceCents), 0),
  };
}

export function paymentChoiceDetail(method: PaymentMethod, instructions: string | null): string {
  if (method === "cash") return "You're in. Pay cash at the rink. The captain marks you paid.";
  const how = instructions
    ? `Pay with: ${instructions}`
    : "The captain hasn't posted Venmo, PayPal, or Apple Cash instructions yet.";
  return `You're in. You chose App. ${how}`;
}

export function invitePaymentLines(method: PaymentMethod | null, instructions: string | null): string[] {
  const choice =
    method === "cash"
      ? "Payment: Cash — pay at the rink."
      : method === "app"
        ? "Payment: App — Venmo, PayPal, Apple Cash, or later in the app."
        : "Payment: choose Cash (at the rink) or App when you confirm.";
  const lines = [choice];
  if (instructions && method !== "cash") lines.push(`App instructions: ${instructions}`);
  return lines;
}
