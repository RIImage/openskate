import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requestJoin } from "@/app/actions";
import { Wordmark } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import { ShareLink, StateForm } from "@/components/bits";
import { SpotRequestFields } from "@/components/spot-request";
import { SkillBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { appUrl } from "@/lib/env";
import { getRepo } from "@/lib/repo";
import { formatMiles, formatUsd } from "@/shared/format";
import { EAST_GREENWICH } from "@/shared/geo";
import { marketplaceSpotLine, priceForRole } from "@/shared/roster";
import { formatWhen } from "@/shared/time";

async function loadPublic(id: string) {
  const repo = await getRepo();
  const skate = await repo.getPublicSkate(id, EAST_GREENWICH);
  if (!skate) return null;
  const teams = await repo.listTeams(id);
  return { skate, teams };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const loaded = await loadPublic(id);
  if (!loaded) return { title: "Skate" };
  const { skate } = loaded;
  const when = formatWhen(skate.startsAt);
  const spots = marketplaceSpotLine(skate);
  const title = skate.title;
  const description = `${when} at ${skate.rinkName}. ${spots}.`;
  const url = `${await appUrl()}/skates/${skate.id}`;
  return {
    title,
    description,
    openGraph: { title, description, url, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export default async function SkatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const loaded = await loadPublic(id);
  if (!loaded) notFound();
  const { skate, teams } = loaded;
  const skaterOpen = skate.openToPublic && skate.spotsRemaining > 0;
  const goalieOpen = skate.openGoaliesToPublic && skate.goalieSpots > 0 && skate.goalieSpotsRemaining > 0;
  const goaliePrice = priceForRole(skate, "goalie");
  const spots = marketplaceSpotLine(skate);
  const full = !skaterOpen && !goalieOpen;
  const map = `https://maps.google.com/?q=${skate.lat},${skate.lng}`;
  const publicUrl = `${await appUrl()}/skates/${skate.id}`;

  return (
    <div>
      <header className="border-b border-line bg-white px-4 py-4">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <Wordmark />
          <Link href="/skates" className="text-sm font-semibold text-glacier">
            All spots
          </Link>
        </div>
      </header>
      <main className="mx-auto grid max-w-lg gap-4 px-4 py-5 pb-28">
        <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
          <div className="flex items-start justify-between gap-3">
            <p className="font-display text-4xl uppercase leading-none">{formatWhen(skate.startsAt)}</p>
            <SkillBadge level={skate.skillLevel} />
          </div>
          <h1 className="mt-3 text-2xl font-semibold">{skate.title}</h1>
          <p className="mt-1 text-slate-600">
            {skate.rinkName}
            <br />
            {skate.rinkAddress}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {formatMiles(skate.distanceMiles)} from East Greenwich · {skate.captainName}
          </p>
          <a className="mt-2 inline-block text-sm font-semibold text-glacier" href={map}>
            Open in maps
          </a>
          <div className="mt-4 flex gap-4 text-sm font-semibold">
            <span>{formatUsd(skate.priceCents)} per skater</span>
            {skate.openGoaliesToPublic && skate.goalieSpots > 0 ? (
              <span>{goaliePrice <= 0 ? "Goalies skate free" : `${formatUsd(goaliePrice)} goalie`}</span>
            ) : null}
            <span>{full ? "Full" : spots}</span>
          </div>
          {skate.notes ? <p className="mt-3 text-sm text-slate-700">{skate.notes}</p> : null}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {full ? null : (
              <Button asChild variant="puck">
                <a href="#request">Request a spot</a>
              </Button>
            )}
            <ShareLink url={publicUrl} title={skate.title} />
          </div>
          <p className="mt-2 break-all text-xs text-slate-500">{publicUrl}</p>
        </div>
        <section id="request" className="rounded-3xl bg-white p-5 ring-1 ring-line">
          <h2 className="font-display text-3xl uppercase">Request a spot</h2>
          <p className="mt-1 text-sm text-slate-600">
            Name and mobile. This skate is {skate.skillLevel}. Pick skater or goalie. You&apos;ll get a text with a link. No account.
          </p>
          {full ? (
            <p className="mt-4 rounded-2xl bg-amber-50 px-3 py-3 text-sm text-amber-950">Skater and goalie spots are full.</p>
          ) : (
            <StateForm action={requestJoin} className="mt-4 grid gap-3">
              <input type="hidden" name="skateId" value={skate.id} />
              <div className="grid gap-1">
                <Label htmlFor="fullName">Name</Label>
                <Input id="fullName" name="fullName" autoComplete="name" required />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="phone">Mobile phone</Label>
                <Input id="phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="(401) 555-1234" required />
                <p className="text-xs leading-relaxed text-slate-500">
                  By entering your mobile number you agree to receive texts from Open Skate about this skate (invites, confirmations, payment reminders). Msg &amp; data rates may apply. Msg frequency varies. Reply STOP to opt out, HELP for help.{" "}
                  <a className="font-semibold text-glacier" href="/privacy">
                    Privacy
                  </a>
                  {" · "}
                  <a className="font-semibold text-glacier" href="/terms">
                    Terms
                  </a>
                </p>
              </div>
              <div className="grid gap-1">
                <Label htmlFor="email">Email (optional)</Label>
                <Input id="email" name="email" type="email" autoComplete="email" />
              </div>
              <SpotRequestFields
                teams={teams}
                skaterOpen={skaterOpen}
                goalieOpen={goalieOpen}
                goalieSpots={skate.goalieSpots}
                skaterPriceCents={skate.priceCents}
                goaliePriceCents={goaliePrice}
                instructions={null}
              />
            </StateForm>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
