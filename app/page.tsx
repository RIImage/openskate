import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { PublicNav } from "@/components/public-nav";
import { SiteFooter } from "@/components/site-footer";
import { SkillBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getRepo } from "@/lib/repo";
import { formatUsd } from "@/shared/format";
import { marketplaceSpotLine, priceForRole } from "@/shared/roster";
import { DEFAULT_RADIUS_MILES, EAST_GREENWICH } from "@/shared/geo";
import { formatWhenCard } from "@/shared/time";

export default async function HomePage() {
  const repo = await getRepo();
  const skates = (await repo.listOpenSkates({ origin: EAST_GREENWICH, miles: DEFAULT_RADIUS_MILES, skill: null, region: null })).slice(0, 3);

  return (
    <div>
      <header className="ice-sheet text-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Wordmark tone="light" />
          <PublicNav />
        </div>
        <div className="mx-auto max-w-3xl px-4 pb-10 pt-4">
          <p className="font-display text-5xl uppercase leading-none tracking-wide sm:text-7xl">Pickup hockey. Open spots.</p>
          <p className="mt-4 max-w-xl text-base text-white/80">
            Captains fill their rosters. Leftover ice goes on the marketplace across Rhode Island, Connecticut, and Massachusetts. You don&apos;t need an account to play.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button asChild variant="puck" className="h-14 px-6 text-base">
              <Link href="/skates">Find a skate near you</Link>
            </Button>
            <Link
              href="/how-it-works"
              className="inline-flex h-14 items-center justify-center rounded-full px-6 text-base font-semibold text-white ring-1 ring-white/40 hover:bg-white/10"
            >
              How it works
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto grid max-w-3xl gap-4 px-4 py-6">
        <div className="flex items-end justify-between gap-3">
          <h2 className="font-display text-3xl uppercase leading-none">Coming up near East Greenwich</h2>
          <Link href="/skates" className="text-sm font-semibold text-glacier">
            All open skates
          </Link>
        </div>
        {skates.length === 0 ? (
          <p className="rounded-3xl bg-white p-5 text-sm text-slate-600 ring-1 ring-line">
            No public ice right now. Check the full list after captains open leftover spots.
          </p>
        ) : (
          <ul className="grid gap-3">
            {skates.map((skate) => (
              <li key={skate.id}>
                <Link href={`/skates/${skate.id}`} className="block rounded-3xl bg-white p-4 ring-1 ring-line">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-3xl uppercase leading-none">{formatWhenCard(skate.startsAt)}</p>
                      <h3 className="mt-1 font-semibold">{skate.title}</h3>
                      <p className="text-sm text-slate-600">
                        {skate.rinkName} · {skate.rinkCity}, {skate.rinkRegion}
                      </p>
                    </div>
                    <SkillBadge level={skate.skillLevel} />
                  </div>
                  <p className="mt-3 text-sm font-semibold">
                    {marketplaceSpotLine(skate)} · {formatUsd(skate.priceCents)}
                    {skate.openGoaliesToPublic && skate.goalieSpotsRemaining > 0
                      ? ` · Goalie needed${priceForRole(skate, "goalie") <= 0 ? " · goalies free" : ""}`
                      : ""}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
