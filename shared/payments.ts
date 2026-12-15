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
  if (method === "app") return "Venmo";
  return "Not chosen";
}

const OTHER_APP = /\b(?:paypal(?:\.me)?|apple\s*cash|cash\s*app|zelle)\b/i;

/** Player-facing Venmo note. Drops PayPal, Apple Cash, and other apps. Never throws. */
export function venmoInstructions(value: string | null | undefined): string | null {
  const raw = value?.replace(/\r/g, "").trim();
  if (!raw) return null;
  const lines = raw
    .split("\n")
    .map((line) => keepVenmoLine(line))
    .filter((line): line is string => Boolean(line));
  const text = lines.join("\n").trim();
  return text || null;
}

function keepVenmoLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  if (!OTHER_APP.test(trimmed)) return trimmed;
  const stripped = trimmed
    .replace(/\b(?:paypal(?:\.me)?|apple\s*cash|cash\s*app|zelle)\b[^.\n]*/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[,.\-–—:\s]+|[,.\-–—:\s]+$/g, "")
    .replace(/\s+or\s*$/i, "")
    .trim();
  if (!stripped || OTHER_APP.test(stripped) || !/venmo|@\w+/i.test(stripped)) return null;
  return stripped;
}

/** Skate Venmo note wins. Otherwise the captain's account note. Other apps are left out. */
export function resolvePaymentInstructions(skate: string | null | undefined, profile: string | null | undefined): string | null {
  return venmoInstructions(skate) ?? venmoInstructions(profile);
}

/** Drop a leading "Venmo" so the payment box does not read "Venmo: Venmo @handle". */
export function displayVenmoNote(instructions: string): string {
  const rest = instructions.trim().replace(/^venmo\b\s*:?\s*/i, "").trim();
  return rest || instructions.trim();
}

/** Nothing more to collect for this skate. */
export function paymentSettled(status: string): boolean {
  return status === "paid" || status === "waived" || status === "refunded" || status === "season";
}

export function paymentStatusLabel(status: string): string {
  if (status === "season") return "paid for season";
  return status;
}

export function paymentSummary(entries: Payable[], priceCents: number) {
  const active = entries.filter((entry) => entry.status !== "out");
  const settled = (entry: Payable) => paymentSettled(entry.paymentStatus);
  const paid = active.filter((entry) => entry.paymentStatus === "paid");
  return {
    paidCount: paid.length,
    seasonCount: active.filter((entry) => entry.paymentStatus === "season").length,
    cashDue: active.filter((entry) => entry.paymentMethod === "cash" && !settled(entry)).length,
    appDue: active.filter((entry) => entry.paymentMethod === "app" && !settled(entry)).length,
    collectedCents: paid.reduce((sum, entry) => sum + Math.max(0, entry.amountCents ?? priceCents), 0),
  };
}

export function paymentChoiceDetail(method: PaymentMethod, instructions: string | null): string {
  if (method === "cash") return "You're in. Pay cash at the rink. The captain marks you paid.";
  const how = instructions ? `Pay on Venmo: ${instructions}` : "The captain hasn't posted a Venmo handle yet.";
  return `You're in. You chose Venmo. ${how}`;
}

export function invitePaymentLines(method: PaymentMethod | null, instructions: string | null): string[] {
  const choice =
    method === "cash"
      ? "Payment: Cash — pay at the rink."
      : method === "app"
        ? instructions
          ? `Payment: Venmo — ${instructions}`
          : "Payment: Venmo. The captain hasn't posted a handle yet."
        : "Payment: choose Cash (at the rink) or Venmo when you confirm.";
  const lines = [choice];
  if (instructions && method == null) lines.push(`Venmo: ${instructions}`);
  return lines;
}
