import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { PublicNav } from "@/components/public-nav";
import { SiteFooter } from "@/components/site-footer";
import { UseLocation } from "@/components/bits";
import { SkillBadge } from "@/components/ui/badge";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { formatMiles, formatUsd } from "@/shared/format";
import { marketplaceSpotLine, priceForRole, skateIsListed, type MarketplacePosition } from "@/shared/roster";
import { DEFAULT_RADIUS_MILES, EAST_GREENWICH, SOUTHERN_NEW_ENGLAND_QUERY, SOUTHERN_NEW_ENGLAND_STATES } from "@/shared/geo";
import { formatWhenCard } from "@/shared/time";
import { RADIUS_OPTIONS, SKILL_LEVELS } from "@/shared/types";

export const metadata: Metadata = {
  title: "Find a skate",
  description: "Open pickup hockey spots in Rhode Island, Connecticut, and Massachusetts. No account needed.",
};

export default async function MarketplacePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const skill = one(query.skill) ?? "All";
  const stateRaw = (one(query.state) ?? "All").toUpperCase();
  const state = stateRaw === "ALL" || !SOUTHERN_NEW_ENGLAND_STATES.includes(stateRaw as (typeof SOUTHERN_NEW_ENGLAND_STATES)[number]) ? "All" : stateRaw;
  const positionRaw = one(query.position) ?? "any";
  const position: MarketplacePosition = positionRaw === "skater" || positionRaw === "goalie" ? positionRaw : "any";
  const wide = one(query.scope) === "all";
  const nearYou = !wide && one(query.near) === "you";
  const lat = Number(one(query.lat));
  const lng = Number(one(query.lng));
  const hasPin = nearYou && Number.isFinite(lat) && Number.isFinite(lng);
  const pin = hasPin ? { lat, lng } : EAST_GREENWICH;
  const requestedMiles = Number(one(query.miles) ?? DEFAULT_RADIUS_MILES);
  const radius = RADIUS_OPTIONS.includes(requestedMiles as (typeof RADIUS_OPTIONS)[number]) ? requestedMiles : DEFAULT_RADIUS_MILES;
  const repo = await getRepo();
  const skates = (await repo.listOpenSkates({
    origin: wide ? SOUTHERN_NEW_ENGLAND_QUERY : pin,
    miles: wide ? null : radius,
    skill: skill === "All" ? null : skill,
    region: state === "All" ? null : state,
  })).filter((skate) => skateIsListed(skate, position));

  function href(next: { miles?: number; skill?: string; position?: MarketplacePosition; state?: string; scope?: "eg" | "all" | "you" }) {
    const params = new URLSearchParams();
    params.set("skill", next.skill ?? skill);
    params.set("state", next.state ?? state);
    params.set("position", next.position ?? position);
    const scope = next.scope ?? (wide ? "all" : hasPin ? "you" : "eg");
    if (scope === "all") {
      params.set("scope", "all");
      return `/skates?${params.toString()}`;
    }
    if (scope === "you" && hasPin) {
      params.set("near", "you");
      params.set("lat", String(pin.lat));
      params.set("lng", String(pin.lng));
      params.set("miles", String(next.miles ?? radius));
      return `/skates?${params.toString()}`;
    }
    const miles = next.miles ?? DEFAULT_RADIUS_MILES;
    if (miles !== DEFAULT_RADIUS_MILES) params.set("miles", String(miles));
    return `/skates?${params.toString()}`;
  }

  return (
    <div>
      <header className="ice-sheet text-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Wordmark tone="light" />
          <PublicNav />
        </div>
        <div className="mx-auto max-w-3xl px-4 pb-8 pt-2">
          <p className="font-display text-5xl uppercase leading-none tracking-wide sm:text-6xl">Open ice in southern New England</p>
          <p className="mt-3 max-w-xl text-base text-white/80">
            Captains post the spots their roster didn&apos;t fill. Browse pickup hockey
            {wide
              ? " across Rhode Island, Connecticut, and Massachusetts"
              : hasPin
                ? `, within ${radius} miles of you`
                : `, within ${radius} miles of East Greenwich, RI`}.
          </p>
        </div>
      </header>
      <main className="mx-auto grid max-w-3xl gap-4 px-4 py-5">
        <div className="flex flex-wrap items-center gap-2">
          {(["any", "skater", "goalie"] as const).map((option) => (
            <Link
              key={option}
              href={href({ position: option })}
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-base font-semibold ${position === option ? "bg-ink text-white" : "bg-white text-ink ring-1 ring-line"}`}
            >
              {option === "any" ? "Any" : option === "skater" ? "Skater" : "Goalie"}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {["All", ...SKILL_LEVELS].map((level) => (
            <Link
              key={level}
              href={href({ skill: level })}
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-base font-semibold ${skill === level ? "bg-ink text-white" : "bg-white text-ink ring-1 ring-line"}`}
            >
              {level === "All" ? "All levels" : level}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(["All", ...SOUTHERN_NEW_ENGLAND_STATES] as const).map((option) => (
            <Link
              key={option}
              href={href({ state: option })}
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-base font-semibold ${state === option ? "bg-ink text-white" : "bg-white text-ink ring-1 ring-line"}`}
            >
              {option === "All" ? "All states" : option}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {wide
            ? null
            : RADIUS_OPTIONS.map((option) => (
                <Link
                  key={option}
                  href={href({ miles: option })}
                  className={`inline-flex min-h-11 items-center rounded-full px-4 text-base font-semibold ${radius === option ? "bg-glacier text-white" : "bg-white text-ink ring-1 ring-line"}`}
                >
                  {option} mi
                </Link>
              ))}
          <UseLocation />
          {wide ? (
            <Link href={href({ scope: "eg" })} className="inline-flex min-h-11 items-center text-base font-semibold text-glacier">
              About 40 miles from East Greenwich
            </Link>
          ) : (
            <Link href={href({ scope: "all" })} className="inline-flex min-h-11 items-center text-base font-semibold text-glacier">
              All of southern New England
            </Link>
          )}
        </div>
        {skates.length === 0 ? (
          <div className="rounded-3xl bg-white p-6 ring-1 ring-line">
            <h2 className="font-display text-3xl uppercase">No open ice in this list</h2>
            <p className="mt-2 text-sm text-slate-600">
              Nothing public
              {wide
                ? state === "All"
                  ? " in Rhode Island, Connecticut, or Massachusetts"
                  : ` in ${state}`
                : hasPin
                  ? ` within ${radius} miles of you`
                  : ` within ${radius} miles of East Greenwich, RI`}
              {skill !== "All" ? ` at level ${skill}` : ""}
              {position !== "any" ? ` for ${position}s` : ""}. Check back after captains post leftover spots.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3">
            {skates.map((skate) => (
              <li key={skate.id}>
                <Link href={`/skates/${skate.id}`} className="block rounded-3xl bg-white p-4 ring-1 ring-line">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-3xl uppercase leading-none">{formatWhenCard(skate.startsAt)}</p>
                      <h2 className="mt-1 text-lg font-semibold">
                        {skate.kind === "sub" ? <span className="mr-2 rounded-full bg-amber-100 px-2 py-0.5 align-middle text-xs font-bold uppercase text-amber-900">League sub</span> : null}
                        {skate.title}
                      </h2>
                      <p className="text-sm text-slate-600">
                        {skate.rinkName} · {skate.rinkCity}, {skate.rinkRegion}
                        {!wide ? ` · ${formatMiles(skate.distanceMiles)}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <SkillBadge level={skate.skillLevel} />
                      {skate.openGoaliesToPublic && skate.goalieSpotsRemaining > 0 ? (
                        <span className="rounded-full bg-ice px-2.5 py-1 text-xs font-semibold text-ink">Goalie needed</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-sm font-semibold">
                    <span>
                      {marketplaceSpotLine(skate)}
                    </span>
                    <span>
                      {formatUsd(skate.priceCents)} / skater
                      {skate.openGoaliesToPublic && skate.goalieSpots > 0
                        ? ` · ${priceForRole(skate, "goalie") <= 0 ? "goalies free" : `${formatUsd(priceForRole(skate, "goalie"))} goalie`}`
                        : ""}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-slate-500">
          Skaters don&apos;t need an account. Captains sign in from the link the admin sends.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
