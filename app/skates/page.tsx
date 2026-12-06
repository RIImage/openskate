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
import { DEFAULT_RADIUS_MILES, SOUTHERN_NEW_ENGLAND_QUERY, SOUTHERN_NEW_ENGLAND_STATES } from "@/shared/geo";
import { formatWhenShort } from "@/shared/time";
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
  const nearYou = one(query.near) === "you";
  const lat = Number(one(query.lat));
  const lng = Number(one(query.lng));
  const origin = nearYou && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  const requestedMiles = Number(one(query.miles) ?? DEFAULT_RADIUS_MILES);
  const radius = RADIUS_OPTIONS.includes(requestedMiles as (typeof RADIUS_OPTIONS)[number]) ? requestedMiles : DEFAULT_RADIUS_MILES;
  const repo = await getRepo();
  const skates = (await repo.listOpenSkates({
    origin: origin ?? SOUTHERN_NEW_ENGLAND_QUERY,
    miles: origin ? radius : null,
    skill: skill === "All" ? null : skill,
    region: state === "All" ? null : state,
  })).filter((skate) => skateIsListed(skate, position));

  function href(next: { miles?: number; skill?: string; position?: MarketplacePosition; state?: string; clearNear?: boolean }) {
    const params = new URLSearchParams();
    params.set("skill", next.skill ?? skill);
    params.set("state", next.state ?? state);
    params.set("position", next.position ?? position);
    if (!next.clearNear && origin) {
      params.set("lat", String(origin.lat));
      params.set("lng", String(origin.lng));
      params.set("near", "you");
      params.set("miles", String(next.miles ?? radius));
    }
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
            Captains post the spots their roster didn&apos;t fill. Browse pickup hockey in Rhode Island, Connecticut, and Massachusetts
            {origin ? `, within ${radius} miles of you` : ""}.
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
          {origin
            ? RADIUS_OPTIONS.map((option) => (
                <Link
                  key={option}
                  href={href({ miles: option })}
                  className={`inline-flex min-h-11 items-center rounded-full px-4 text-base font-semibold ${radius === option ? "bg-glacier text-white" : "bg-white text-ink ring-1 ring-line"}`}
                >
                  {option} mi
                </Link>
              ))
            : null}
          <UseLocation />
          {origin ? (
            <Link href={href({ clearNear: true })} className="inline-flex min-h-11 items-center text-base font-semibold text-glacier">
              Any distance
            </Link>
          ) : null}
        </div>
        {skates.length === 0 ? (
          <div className="rounded-3xl bg-white p-6 ring-1 ring-line">
            <h2 className="font-display text-3xl uppercase">No open ice in this list</h2>
            <p className="mt-2 text-sm text-slate-600">
              Nothing public
              {origin ? ` within ${radius} miles of you` : state === "All" ? " in Rhode Island, Connecticut, or Massachusetts" : ` in ${state}`}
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
                      <p className="font-display text-3xl uppercase leading-none">{formatWhenShort(skate.startsAt)}</p>
                      <h2 className="mt-1 text-lg font-semibold">{skate.title}</h2>
                      <p className="text-sm text-slate-600">
                        {skate.rinkName} · {skate.rinkCity}, {skate.rinkRegion}
                        {origin ? ` · ${formatMiles(skate.distanceMiles)}` : ""}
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
