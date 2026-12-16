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
import { formatUsd } from "@/shared/format";
import { SOUTHERN_NEW_ENGLAND_QUERY } from "@/shared/geo";
import { marketplaceSpotLine, priceForRole } from "@/shared/roster";
import { SMS_SPOT_CONSENT } from "@/shared/sms";
import { subNeedLine } from "@/shared/subs";
import { formatWhen } from "@/shared/time";

async function loadPublic(id: string) {
  const repo = await getRepo();
  const skate = await repo.getPublicSkate(id, SOUTHERN_NEW_ENGLAND_QUERY);
  if (!skate) return null;
  return { skate };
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
  const { skate } = loaded;
  const skaterOpen = skate.openToPublic && skate.spotsRemaining > 0;
  const goalieOpen = skate.openGoaliesToPublic && skate.goalieSpots > 0 && skate.goalieSpotsRemaining > 0;
  const goaliePrice = priceForRole(skate, "goalie");
  const spots = marketplaceSpotLine(skate);
  const full = !skaterOpen && !goalieOpen;
  const sub = skate.kind === "sub";
  const map = `https://maps.google.com/?q=${skate.lat},${skate.lng}`;
  const publicUrl = `${await appUrl()}/skates/${skate.id}`;
  const instructions = full ? null : await (await getRepo()).publicPaymentNote(skate.id);

  return (
    <div className={full ? undefined : "pb-28"}>
      <header className="border-b border-line bg-white px-4 py-4">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <Wordmark />
          <Link href="/" className="text-sm font-semibold text-glacier">
            Rink Pulse
          </Link>
        </div>
      </header>
      <main className="mx-auto grid max-w-lg gap-4 px-4 py-5">
        <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
          <div className="flex items-start justify-between gap-3">
            <p className="font-display text-4xl uppercase leading-none">{formatWhen(skate.startsAt)}</p>
            <SkillBadge level={skate.skillLevel} />
          </div>
          {sub ? (
            <p className="mt-3 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-amber-900">
              League sub · {subNeedLine(skate)}
            </p>
          ) : null}
          <h1 className="mt-3 text-2xl font-semibold">{skate.title}</h1>
          <p className="mt-1 text-slate-600">
            {skate.rinkName}
            <br />
            {skate.rinkAddress}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {skate.captainName}
          </p>
          <a className="mt-2 inline-block text-sm font-semibold text-glacier" href={map}>
            Open in maps
          </a>
          <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold">
            {sub && !skaterOpen ? null : <span>{skate.priceCents > 0 ? `${formatUsd(skate.priceCents)} per skater` : "Skaters play free"}</span>}
            {skate.openGoaliesToPublic && skate.goalieSpots > 0 ? (
              <span>{goaliePrice <= 0 ? "Goalies skate free" : `${formatUsd(goaliePrice)} goalie`}</span>
            ) : null}
            <span>{full ? "Full" : spots}</span>
          </div>
          {skate.notes ? <p className="mt-3 text-sm text-slate-700">{skate.notes}</p> : null}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {full ? null : (
              <Button asChild variant="puck">
                <a href="#request">{sub ? "Offer to sub" : "Request a spot"}</a>
              </Button>
            )}
            <ShareLink url={publicUrl} title={skate.title} />
          </div>
          <p className="mt-2 break-all text-xs text-slate-500">{publicUrl}</p>
        </div>
        <section id="request" className="rounded-3xl bg-white p-5 ring-1 ring-line">
          <h2 className="font-display text-3xl uppercase">{sub ? "Offer to sub" : "Request a spot"}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {sub
              ? `Name and mobile. This is a ${skate.skillLevel} league game. The team's captain reviews your offer and gets back to you. No account.`
              : `Name and mobile. This skate is ${skate.skillLevel}. Pick skater or goalie. The captain reviews the request. Requesting a spot does not text you. No account.`}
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
                  {SMS_SPOT_CONSENT}{" "}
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
                skaterOpen={skaterOpen}
                goalieOpen={goalieOpen}
                goalieSpots={skate.goalieSpots}
                skaterPriceCents={skate.priceCents}
                goaliePriceCents={goaliePrice}
                instructions={instructions}
              />
            </StateForm>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
