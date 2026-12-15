import { SUPPORT_EMAIL } from "@/shared/support";
import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How Open Skate uses your name, mobile number, and skate messages.",
};

export default function PrivacyPage() {
  return (
    <div>
      <header className="border-b border-line bg-white px-4 py-4">
        <div className="mx-auto max-w-lg">
          <Wordmark />
        </div>
      </header>
      <main className="mx-auto grid max-w-lg gap-4 px-4 py-6 text-sm leading-relaxed text-slate-700">
        <h1 className="font-display text-5xl uppercase leading-none text-ink">Privacy</h1>
        <p>
          Open Skate is pickup hockey in Rhode Island, Connecticut, and Massachusetts. Joseph Morel is the sole proprietor. Questions:{" "}
          <a className="font-semibold text-glacier" href={`mailto:${SUPPORT_EMAIL}`}>
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
        <h2 className="text-base font-semibold text-ink">What we collect</h2>
        <p>
          If you request a spot or a captain adds you, we store your name, mobile number, and an optional email. We also store the skate, whether you are a skater or goalie, your in/out reply, and how you chose to pay (cash or the captain&apos;s app). Captains have an account email and a mobile number for alerts.
        </p>
        <h2 className="text-base font-semibold text-ink">How we use it</h2>
        <p>
          Mobile numbers are used only to text you about skates: an invite when the captain sends one, a cancellation if the skate is cancelled, and a message the captain sends on purpose. Team, jersey, and roster changes do not text you. We do not use them for marketing. We do not share or sell mobile numbers or text opt-in data with third parties for their marketing.
        </p>
        <h2 className="text-base font-semibold text-ink">Texts</h2>
        <p>
          Message frequency varies. Message and data rates may apply. Reply STOP to opt out. Reply HELP for help. Reply START to opt back in. Opt-out is stored for that phone number and we stop texting it.
        </p>
        <p>
          Carriers deliver the texts. Twilio is the messaging provider. They process the message so it can be delivered. That is not a sale of your number.
        </p>
        <p>
          SMS consent is the line next to the mobile number on a spot request. The same wording is on{" "}
          <Link href="/sms-opt-in" className="font-semibold text-glacier">
            text message updates
          </Link>
          .
        </p>
        <p>
          <Link href="/terms" className="font-semibold text-glacier">
            SMS terms
          </Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
