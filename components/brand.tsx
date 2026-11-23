import Link from "next/link";
import { isDemoMode } from "@/lib/env";
import { smsEnabled } from "@/shared/sms";

export function Mark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="#071525" />
      <circle cx="16" cy="16" r="10" fill="none" stroke="#7fd3e6" strokeWidth="1.5" />
      <path d="M6 16h20M16 6v20" stroke="#fff" strokeWidth="1" />
      <circle cx="16" cy="16" r="2.2" fill="#d7263d" />
    </svg>
  );
}

export function Wordmark({ tone = "ink" }: { tone?: "ink" | "light" }) {
  return (
    <Link href="/" className={`flex items-center gap-2 ${tone === "light" ? "text-white" : "text-ink"}`}>
      <Mark />
      <span className="font-display text-[1.65rem] uppercase leading-none tracking-[0.14em]">Open Skate</span>
    </Link>
  );
}

export function DemoBanner() {
  if (!isDemoMode()) return null;
  const resend = Boolean(process.env.RESEND_API_KEY);
  const texts = smsEnabled(process.env);
  return (
    <p className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-950">
      Local demo. Skate data stays on this machine.
      {texts ? " Texts send through Twilio." : " Texts stay off until Twilio env is set."}
      {resend ? " Resend is connected and will send real email." : " Email is logged until RESEND_API_KEY is set."}
    </p>
  );
}

export function Notice({ text }: { text?: string | null }) {
  if (!text) return null;
  return (
    <p role="status" className="rounded-2xl bg-ice px-4 py-3 text-sm text-ink">
      {text}
    </p>
  );
}
