import "server-only";

import Stripe from "stripe";

/** Off unless STRIPE_ENABLED is exactly "true". The rest of the app does not need Stripe keys. */
export function stripeEnabled(): boolean {
  return process.env.STRIPE_ENABLED === "true";
}

export function getStripe(): Stripe | null {
  if (!stripeEnabled()) return null;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key);
}

export function stripeConfigured(): boolean {
  return stripeEnabled() && Boolean(process.env.STRIPE_SECRET_KEY);
}
