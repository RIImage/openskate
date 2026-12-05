import type { Metadata } from "next";
import Link from "next/link";
import {
  Banknote,
  CircleCheck,
  ClipboardList,
  Link2,
  MapPin,
  MessageCircle,
  Search,
  Shirt,
  SlidersHorizontal,
  Smartphone,
  Store,
  type LucideIcon,
} from "lucide-react";
import { Wordmark } from "@/components/brand";
import { PublicNav } from "@/components/public-nav";
import { SiteFooter } from "@/components/site-footer";
import { SkillBadge, Pill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CANONICAL_APP_ORIGIN } from "@/lib/app-url";
import type { SkillLevel } from "@/shared/types";

const CONTACT = "rhodeislandimage@gmail.com";
const DESCRIPTION =
  "Run your pickup skate without the group-text chaos. Fill empty spots with local skaters near East Greenwich, Rhode Island. No account needed.";

export const metadata: Metadata = {
  metadataBase: new URL(CANONICAL_APP_ORIGIN),
  title: "How it works",
  description: DESCRIPTION,
  alternates: { canonical: "/how-it-works" },
  openGraph: {
    title: "How Open Skate works",
    description: DESCRIPTION,
    url: "/how-it-works",
    siteName: "Open Skate",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "How Open Skate works",
    description: DESCRIPTION,
  },
};

const skills: { level: SkillLevel; line: string }[] = [
  { level: "A", line: "Fast. You have played a lot." },
  { level: "B", line: "Solid. You keep up." },
  { level: "C", line: "Comfortable rec hockey." },
  { level: "D", line: "Newer or casual." },
  { level: "Mixed", line: "Every level on that skate." },
];

const captainFeatures: { title: string; body: string; icon: LucideIcon }[] = [
  {
    title: "In, Out, Pending",
    body: "See who is coming. Players reply on their link, or text back IN or OUT. Pending means they have not answered.",
    icon: ClipboardList,
  },
  {
    title: "Teams and jerseys",
    body: "Put each player on a team. A team is a name plus a jersey color, like White and Dark.",
    icon: Shirt,
  },
  {
    title: "Time and rink",
    body: "The date, the time, and the rink live on the skate. So does the price.",
    icon: MapPin,
  },
  {
    title: "One link to share",
    body: "When spots are public, copy one link and send it. Your regulars still get their own confirm link.",
    icon: Link2,
  },
  {
    title: "Leftover spots",
    body: "Open empty skater spots on the marketplace. Goalie spots can go up on their own. Tag the skate A, B, C, D, or Mixed.",
    icon: Store,
  },
  {
    title: "Approve requests",
    body: "Local skaters ask for a spot. You say yes or no.",
    icon: CircleCheck,
  },
  {
    title: "Who paid",
    body: "Players pick Cash or App. You mark them paid when the cash or the app payment shows up.",
    icon: Banknote,
  },
  {
    title: "Chat on the skate",
    body: "The group talks on the skate page. Messages stay there. They are not blasted out as texts.",
    icon: MessageCircle,
  },
];

const skaterFeatures: { title: string; body: string; icon: LucideIcon }[] = [
  {
    title: "No account, no download",
    body: "You do not make an account. You do not install an app. A link is enough.",
    icon: Smartphone,
  },
  {
    title: "Spots near East Greenwich",
    body: "Browse open ice within about 40 miles. That covers Rhode Island, eastern Connecticut, and southern Massachusetts.",
    icon: Search,
  },
  {
    title: "Filter by skill",
    body: "Narrow the list to A, B, C, D, or Mixed. You can also pick skater or goalie, and change the miles.",
    icon: SlidersHorizontal,
  },
  {
    title: "Request a spot",
    body: "Leave your name and mobile. Email is optional. You get a text with a link. The captain approves it.",
    icon: CircleCheck,
  },
  {
    title: "Your own link",
    body: "On the skate, your link is where you say In or Out and chat with the group. The chat stays on the page.",
    icon: Link2,
  },
  {
    title: "Pay the organizer",
    body: "Cash at the rink, or by app. App means Venmo, PayPal, or Apple Cash, using the note the captain posts.",
    icon: Banknote,
  },
];

const captainSteps = [
  { title: "Set the skate", body: "Add the time, the rink, the price, and the teams with jersey colors." },
  { title: "See who is in", body: "Text confirm links. Track In, Out, and Pending. Share one public link." },
  { title: "Fill what is left", body: "Open leftover spots, approve requests, and mark who paid." },
];

const skaterSteps = [
  { title: "Find a skate", body: "Look within about 40 miles of East Greenwich. Filter by skill." },
  { title: "Request a spot", body: "Name and mobile. No account and no app to download." },
  { title: "Use your link", body: "Confirm In or Out, chat with the group, and pay cash or by app." },
];

const skillCloser =
  "Mixed is the label for that skate. It does not list every skate. Pick All levels to see them all. The captain chooses the tag. It is not a tryout.";

const faqs: { q: string; a: string }[] = [
  {
    q: "Do I need an account?",
    a: `No. Skaters use a link. There is nothing to download. Captains do not sign up on this site. Joseph Morel creates each captain. If you run a skate, email ${CONTACT}.`,
  },
  {
    q: "How do I pay?",
    a: "Pick Cash or App when you request a spot or confirm In. Cash is at the rink. App is Venmo, PayPal, or Apple Cash, using the note the captain posts. The captain marks you paid. Some goalie spots are free. The captain still says yes.",
  },
  {
    q: "What areas?",
    a: "The list starts at 40 miles from East Greenwich, Rhode Island. That reaches across Rhode Island, into eastern Connecticut, and into southern Massachusetts. Widen the miles on the skate list, or tap Use my location.",
  },
  {
    q: "What do skill levels mean?",
    a: `Captains tag each skate. Around here that usually means: ${skills.map((skill) => `${skill.level}: ${skill.line}`).join(" ")} ${skillCloser}`,
  },
];

function withMail(text: string) {
  const [before, after] = text.split(CONTACT);
  if (after === undefined) return text;
  return (
    <>
      {before}
      <a className="font-semibold text-glacier" href={`mailto:${CONTACT}`}>
        {CONTACT}
      </a>
      {after}
    </>
  );
}

function FeatureList({ items }: { items: { title: string; body: string; icon: LucideIcon }[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => {
        const Icon = item.icon;
        return (
        <li key={item.title} className="flex gap-3 rounded-3xl bg-white p-4 ring-1 ring-line">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-ice text-glacier">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-semibold">{item.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.body}</p>
          </div>
        </li>
        );
      })}
    </ul>
  );
}

function Steps({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <ol className="grid gap-3 sm:grid-cols-3">
      {steps.map((step, index) => (
        <li key={step.title} className="rounded-3xl bg-ice p-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink font-display text-lg leading-none text-white">
            {index + 1}
          </span>
          <p className="mt-3 font-semibold">{step.title}</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">{step.body}</p>
        </li>
      ))}
    </ol>
  );
}

function Ctas() {
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Button asChild variant="puck" className="h-14 w-full px-6 text-base sm:w-auto">
        <Link href="/skates">Find a skate near you</Link>
      </Button>
      <a
        href={`mailto:${CONTACT}`}
        className="inline-flex h-14 w-full items-center justify-center rounded-full border border-white/40 px-6 text-center text-base font-semibold text-white hover:bg-white/10 sm:w-auto"
      >
        Run a skate? Get in touch
      </a>
    </div>
  );
}

export default function HowItWorksPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: "How Open Skate works",
        url: `${CANONICAL_APP_ORIGIN}/how-it-works`,
        description: DESCRIPTION,
        isPartOf: { "@type": "WebSite", name: "Open Skate", url: CANONICAL_APP_ORIGIN },
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((faq) => ({
          "@type": "Question",
          name: faq.q,
          acceptedAnswer: { "@type": "Answer", text: faq.a },
        })),
      },
    ],
  };

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <header className="ice-sheet text-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Wordmark tone="light" />
          <PublicNav current="how" />
        </div>
        <div className="mx-auto max-w-3xl px-4 pb-10 pt-4">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-white/70">Pickup hockey</p>
          <h1 className="mt-3 max-w-xl font-display text-5xl uppercase leading-[0.92] tracking-wide sm:text-6xl">
            Run your pickup skate without the group-text chaos.
          </h1>
          <p className="mt-4 max-w-xl text-base text-white/80">
            Fill empty spots with local skaters. East Greenwich, Rhode Island, and the rinks around it.
          </p>
          <div className="mt-6">
            <Ctas />
          </div>
          <p className="mt-4 max-w-xl text-sm text-white/70">
            Captains are added by Joseph Morel. There is no sign-up page.
          </p>
        </div>
      </header>
      <main className="mx-auto grid max-w-3xl gap-10 px-4 py-8">
        <section className="grid gap-4" aria-labelledby="captains-heading">
          <div>
            <h2 id="captains-heading" className="font-display text-4xl uppercase leading-none">
              For captains
            </h2>
            <p className="mt-2 max-w-xl text-slate-600">You already have the group. Keep the roster, the ice, and the open spots in one place.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Pill tone="good">In</Pill>
              <Pill tone="out">Out</Pill>
              <Pill tone="warn">Pending</Pill>
            </div>
          </div>
          <FeatureList items={captainFeatures} />
          <div className="grid gap-3">
            <h3 className="font-display text-2xl uppercase leading-none">Three steps</h3>
            <Steps steps={captainSteps} />
          </div>
        </section>
        <section className="grid gap-4" aria-labelledby="skaters-heading">
          <div>
            <h2 id="skaters-heading" className="font-display text-4xl uppercase leading-none">
              For skaters
            </h2>
            <p className="mt-2 max-w-xl text-slate-600">No account. No download. Find a spot and play.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {skills.map((skill) => (
                <SkillBadge key={skill.level} level={skill.level} />
              ))}
            </div>
          </div>
          <FeatureList items={skaterFeatures} />
          <div className="grid gap-3">
            <h3 className="font-display text-2xl uppercase leading-none">Three steps</h3>
            <Steps steps={skaterSteps} />
          </div>
        </section>
        <section className="grid gap-4" aria-labelledby="questions-heading">
          <h2 id="questions-heading" className="font-display text-4xl uppercase leading-none">
            Questions
          </h2>
          <div className="grid gap-3">
            {faqs.map((faq) => (
              <article key={faq.q} className="rounded-3xl bg-white p-4 ring-1 ring-line">
                <h3 className="font-semibold">{faq.q}</h3>
                {faq.q === "What do skill levels mean?" ? (
                  <>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">Captains tag each skate. Around here that usually means:</p>
                    <ul className="mt-3 grid gap-2">
                      {skills.map((skill) => (
                        <li key={skill.level} className="flex items-center gap-3 text-sm text-slate-600">
                          <SkillBadge level={skill.level} />
                          <span>{skill.line}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600">{skillCloser}</p>
                  </>
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{withMail(faq.a)}</p>
                )}
              </article>
            ))}
          </div>
        </section>
        <section className="ice-sheet rounded-3xl px-5 py-8 text-white" aria-labelledby="close-heading">
          <h2 id="close-heading" className="font-display text-4xl uppercase leading-none">
            See you on the ice.
          </h2>
          <p className="mt-3 max-w-xl text-white/80">Find an open spot, or tell Joseph you run a skate.</p>
          <div className="mt-6">
            <Ctas />
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
