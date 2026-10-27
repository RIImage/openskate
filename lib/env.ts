export function isDemoMode(): boolean {
  const flag = process.env.DEMO_MODE;
  if (flag === "1" || flag === "true") return true;
  if (flag === "0" || flag === "false") return false;
  return !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
}

export function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://127.0.0.1:43123").replace(/\/$/, "");
}

export function emailFrom(): string {
  return process.env.EMAIL_FROM || "Open Skate <onboarding@resend.dev>";
}

export function captainLink(slug: string, token: string): string {
  return `${appUrl()}/c/${slug}?t=${encodeURIComponent(token)}`;
}

export function applicationFeeCents(amountCents: number): number {
  const bps = Number(process.env.STRIPE_APPLICATION_FEE_BPS ?? "0");
  if (!Number.isFinite(bps) || bps <= 0) return 0;
  return Math.round((amountCents * bps) / 10_000);
}
