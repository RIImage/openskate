import { SUPPORT_EMAIL } from "@/shared/support";
import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import {
  SMS_CAPTAIN_ADD_CONSENT,
  SMS_HELP,
  SMS_SPOT_CONSENT,
  ensureSmsCompliance,
  inviteSms,
  noticeSms,
} from "@/shared/sms";

const CONTACT = SUPPORT_EMAIL;
const CONFIRM = "https://openskate.org/confirm/example";

export const metadata: Metadata = {
  title: "Text message updates",
  description:
    "How skaters opt in to text message updates from Open Skate. Sent from toll-free (855) 550-7185.",
  alternates: { canonical: "/sms-opt-in" },
  robots: { index: true, follow: true },
};

const samples: { label: string; body: string }[] = [
  {
    label: "Request received. This is a first text, so it includes how to opt out.",
    body: ensureSmsCompliance(
      noticeSms({
        detail: "The captain has your skater request.",
        whenShort: "Thu, Nov 5, 8:00 PM",
        rinkName: "Levy Rink",
        link: "https://openskate.org/request/example",
      }),
      { includeStop: true },
    ),
  },
  {
    label: "One text with your confirm link. Open it to say in or out.",
    body: ensureSmsCompliance(
      inviteSms({
        whenShort: "Thu, Nov 5, 8:00 PM",
        rinkName: "Levy Rink",
        teamLabel: "White",
        roleLine: null,
        paymentLine: null,
        confirmUrl: CONFIRM,
      }),
      { includeStop: true },
    ),
  },
  {
    label: "Time or rink change.",
    body: ensureSmsCompliance(
      noticeSms({
        detail: "Time changed to 9:00 PM.",
        whenShort: "Thu, Nov 5, 9:00 PM",
        rinkName: "Levy Rink",
        link: CONFIRM,
      }),
    ),
  },
];

export default function SmsOptInPage() {
  return (
    <div>
      <header className="border-b border-line bg-white px-4 py-4">
        <div className="mx-auto max-w-lg">
          <Wordmark />
        </div>
      </header>
      <main className="mx-auto grid max-w-lg gap-4 px-4 py-6 text-sm leading-relaxed text-slate-700">
        <h1 className="font-display text-5xl uppercase leading-none text-ink">Text message updates from Open Skate</h1>
        <p>
          Open Skate sends these texts about pickup hockey in Rhode Island, Connecticut, and Massachusetts. Messages come from the toll-free number{" "}
          <a className="font-semibold text-glacier" href="tel:+18555507185">
            (855) 550-7185
          </a>
          . No account and no login. This page is public.
        </p>

        <h2 className="text-base font-semibold text-ink">How you opt in</h2>
        <p>
          Entering a mobile number is optional. The spot request on a public skate page is the opt-in. The consent line sits next to the mobile field. If you leave the number blank, Open Skate does not text you. There is no pre-checked box and no separate signup.
        </p>
        <section className="rounded-3xl bg-white p-5 text-ink ring-1 ring-line">
          <h3 className="font-display text-3xl uppercase">Request a spot</h3>
          <p className="mt-1 text-sm text-slate-600">Name and mobile. The mobile number is optional. A captain texts you for an invite, a cancellation, or a message they send on purpose. No account.</p>
          <div className="mt-4 grid gap-3">
            <div className="grid gap-1">
              <Label htmlFor="fullName">Name</Label>
              <Input id="fullName" name="example-name" autoComplete="name" placeholder="Your name" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="phone">Mobile phone (optional)</Label>
              <Input id="phone" name="example-phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="(401) 555-1234" />
              <p className="text-xs leading-relaxed text-slate-500">
                {SMS_SPOT_CONSENT}{" "}
                <Link className="font-semibold text-glacier" href="/privacy">
                  Privacy
                </Link>
                {" · "}
                <Link className="font-semibold text-glacier" href="/terms">
                  Terms
                </Link>
              </p>
            </div>
            <Button type="button" variant="puck" className="h-14 w-full">
              Request a spot
            </Button>
            <p className="text-xs text-slate-500">Example only. Nothing on this page is submitted, stored, or texted.</p>
          </div>
        </section>

        <h2 className="text-base font-semibold text-ink">What the texts are about</h2>
        <p>
          Texts are only about skates you requested or were added to. You get one text with your personal link. Open it to say in or out and choose cash or Venmo. A captain can also text a payment reminder. Open Skate does not send marketing texts.
        </p>

        <h2 className="text-base font-semibold text-ink">When a captain adds you</h2>
        <p>
          A captain can add a player who already agreed to texts about skates. On the captain&apos;s contact form, the line next to the mobile number says: {SMS_CAPTAIN_ADD_CONSENT} The player gets one invite text for that skate. The first text to a number says to reply STOP to opt out. Reply STOP and Open Skate stops texting that number. Reply START to opt back in.
        </p>

        <h2 className="text-base font-semibold text-ink">How often, and how to stop</h2>
        <p>One invite text per skate, plus a payment reminder if you owe and the captain sends it.</p>
        <p>Message and data rates may apply.</p>
        <p>Reply STOP to opt out, HELP for help. Reply START to opt back in.</p>
        <p>Mobile numbers are never sold or shared for marketing. They are used only for skate messages.</p>
        <p>Help by text: {SMS_HELP}</p>

        <h2 className="text-base font-semibold text-ink">Sample messages</h2>
        <ul className="grid gap-3">
          {samples.map((sample) => (
            <li key={sample.label} className="rounded-2xl bg-ice px-3 py-3 text-ink">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{sample.label}</p>
              <p className="mt-1">{sample.body}</p>
            </li>
          ))}
        </ul>

        <p>
          <Link href="/privacy" className="font-semibold text-glacier">
            Privacy
          </Link>
          {" · "}
          <Link href="/terms" className="font-semibold text-glacier">
            Terms
          </Link>
        </p>
        <p>
          Questions:{" "}
          <a className="font-semibold text-glacier" href={`mailto:${CONTACT}`}>
            {CONTACT}
          </a>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
