import { SUPPORT_EMAIL } from "@/shared/support";
import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Terms",
  description: "Open Skate terms, including text message terms.",
};

export default function TermsPage() {
  return (
    <div>
      <header className="border-b border-line bg-white px-4 py-4">
        <div className="mx-auto max-w-lg">
          <Wordmark />
        </div>
      </header>
      <main className="mx-auto grid max-w-lg gap-4 px-4 py-6 text-sm leading-relaxed text-slate-700">
        <h1 className="font-display text-5xl uppercase leading-none text-ink">Terms</h1>
        <p>
          Open Skate helps captains run pickup hockey and fill leftover spots. Playing is arranged with the captain. Open Skate does not guarantee a spot, ice time, or a refund. Questions:{" "}
          <a className="font-semibold text-glacier" href={`mailto:${SUPPORT_EMAIL}`}>
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
        <h2 className="text-base font-semibold text-ink">Text messages</h2>
        <p>
          By entering your mobile number on a spot request, or by asking a captain to add you, you agree to receive texts from Open Skate about that skate. Those texts are an invite when the captain sends one, a cancellation if the skate is cancelled, and a message the captain sends on purpose. Team, roster, schedule, and payment changes do not text you on their own.
        </p>
        <p>Message frequency varies. Message and data rates may apply.</p>
        <p>Reply STOP to opt out. Reply HELP for help. Reply START to opt back in.</p>
        <p>
          We do not share or sell mobile numbers or text opt-in data with third parties for their marketing. Numbers are used only for skate messages.
        </p>
        <p>
          SMS consent is collected when you enter a mobile number on a spot request, or when you ask a captain to add your number. The wording is on{" "}
          <Link href="/sms-opt-in" className="font-semibold text-glacier">
            text message updates
          </Link>
          .
        </p>
        <p>
          <Link href="/privacy" className="font-semibold text-glacier">
            Privacy
          </Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
