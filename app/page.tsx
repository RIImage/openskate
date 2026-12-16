import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { PublicNav } from "@/components/public-nav";
import { SiteFooter } from "@/components/site-footer";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import {
  buildPulse,
  checkedAgo,
  fillDays,
  PULSE_DAYS,
  PULSE_FILTERS,
  PULSE_TYPE_LABEL,
  timeRange,
  type PulseItem,
  type PulseType,
} from "@/shared/pulse";
import { RINK_SOURCES } from "@/shared/rink-scrapers/sources";

export const metadata: Metadata = {
  title: { absolute: "Rhode Island Rink Pulse · Open Skate" },
  description:
    "Every open-ice chance at Rhode Island rinks for the next 7 days: pickup spots, league subs, open hockey, stick & puck, and public skate.",
};

const REGION = "RI";

/** Card accent per type. Color is never the only signal: every card also says its type in words. */
const TYPE_STYLE: Record<PulseType, { bar: string; chip: string }> = {
  pickup: { bar: "border-l-glacier", chip: "bg-ice text-glacier" },
  sub: { bar: "border-l-amber-500", chip: "bg-amber-100 text-amber-900" },
  open_hockey: { bar: "border-l-puck", chip: "bg-red-50 text-puck" },
  stick_puck: { bar: "border-l-violet-600", chip: "bg-violet-50 text-violet-800" },
  public_skate: { bar: "border-l-emerald-600", chip: "bg-emerald-50 text-emerald-800" },
  other: { bar: "border-l-slate-400", chip: "bg-slate-100 text-slate-700" },
};

function PulseCard({ item, now }: { item: PulseItem; now: Date }) {
  const style = TYPE_STYLE[item.type];
  const body = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${style.chip}`} data-type={item.type}>
          {PULSE_TYPE_LABEL[item.type]}
        </span>
        <span className="text-sm font-semibold tabular-nums">{timeRange(item.startsAt, item.endsAt)}</span>
      </div>
      <h3 className="mt-2 font-semibold leading-snug">{item.title}</h3>
      <p className="text-sm text-slate-600">
        {item.rinkName} · {item.rinkCity}
      </p>
      {item.detail ? <p className="mt-1 text-sm font-semibold">{item.detail}</p> : null}
      {item.note ? <p className="mt-1 text-xs text-slate-600">{item.note}</p> : null}
    </>
  );
  if (item.href) {
    return (
      <li data-pulse-item={item.type} data-starts={item.startsAt}>
        <Link href={item.href} className={`block rounded-2xl border-l-4 bg-white p-4 ring-1 ring-line hover:ring-glacier ${style.bar}`}>
          {body}
          <p className="mt-2 text-sm font-semibold text-glacier">{item.type === "sub" ? "Offer to sub →" : "Request a spot →"}</p>
        </Link>
      </li>
    );
  }
  const source = item.source;
  const checked = source && !source.manual ? checkedAgo(source.checkedAt, now) : null;
  return (
    <li data-pulse-item={item.type} data-starts={item.startsAt} className={`rounded-2xl border-l-4 bg-white p-4 ring-1 ring-line ${style.bar}`}>
      {body}
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        <span>
          {source?.manual ? "Added by Open Skate from the rink's posting" : `From ${source?.host ?? "the rink"}`}
          {checked ? ` · ${checked}` : ""}
        </span>
        {source?.url ? (
          <a href={source.url} target="_blank" rel="noreferrer" className="font-semibold text-glacier">
            Confirm with rink ↗
          </a>
        ) : null}
      </p>
    </li>
  );
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const typeParam = one(query.type) ?? "all";
  const rinkParam = one(query.rink) ?? "";
  const now = new Date();
  const repo = await getRepo();
  const [data, rinks] = await Promise.all([repo.listPulse({ region: REGION, from: now, days: PULSE_DAYS }), repo.listRinks()]);
  const riRinks = rinks.filter((rink) => rink.region === REGION);
  const rinkId = riRinks.some((rink) => rink.id === rinkParam) ? rinkParam : null;
  const notes = Object.fromEntries(RINK_SOURCES.filter((source) => source.feeds.length > 0 && source.note).map((source) => [source.rinkId, source.note]));
  const pulse = buildPulse({ skates: data.skates, sessions: data.sessions, checkedAt: {}, notes, now, type: typeParam, rinkId, region: REGION });
  const days = fillDays(pulse.days, now);
  const rinkName = rinkId ? riRinks.find((rink) => rink.id === rinkId)?.name : null;

  function href(next: { type?: string; rink?: string | null }) {
    const params = new URLSearchParams();
    const type = next.type ?? pulse.type;
    const rink = next.rink === undefined ? rinkId : next.rink;
    if (type !== "all") params.set("type", type);
    if (rink) params.set("rink", rink);
    const qs = params.toString();
    return qs ? `/?${qs}#pulse` : "/#pulse";
  }

  return (
    <div>
      <header className="ice-sheet text-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Wordmark tone="light" />
          <PublicNav />
        </div>
        <div className="mx-auto max-w-3xl px-4 pb-6 pt-1">
          <h1 className="font-display text-4xl uppercase leading-none tracking-wide sm:text-6xl">Rhode Island Rink Pulse</h1>
          <p className="mt-2 max-w-xl text-sm text-white/80 sm:text-base">
            Every open-ice chance at Rhode Island rinks for the next 7 days, in one list. Pickup spots and league subs from captains,
            plus each rink&apos;s own open hockey, stick &amp; puck, and public skate. No account needed.
          </p>
          <p className="mt-3 text-sm">
            <Link href="/app/subs/new" className="font-semibold text-white underline underline-offset-4">
              Captain short a player? Post a sub need
            </Link>
            <span className="text-white/60"> · </span>
            <Link href="/ice" className="font-semibold text-white underline underline-offset-4">
              Need ice? See ice for rent
            </Link>
          </p>
        </div>
      </header>
      <main id="pulse" className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-4 px-4 py-5">
        <nav aria-label="Filter by type" className="-mx-4 overflow-x-auto px-4">
          <ul className="flex gap-2 pb-1">
            {PULSE_FILTERS.map((filter) => {
              const active = pulse.type === filter.value;
              return (
                <li key={filter.value}>
                  <Link
                    href={href({ type: filter.value })}
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex h-10 items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold ring-1 ${
                      active ? "bg-ink text-white ring-ink" : "bg-white text-ink ring-line hover:ring-glacier"
                    }`}
                  >
                    {filter.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <form method="get" action="/" className="flex flex-wrap items-center gap-2">
          {pulse.type !== "all" ? <input type="hidden" name="type" value={pulse.type} /> : null}
          <label htmlFor="rink" className="text-sm font-semibold">
            Rink
          </label>
          <select
            id="rink"
            name="rink"
            defaultValue={rinkId ?? ""}
            className="h-10 min-w-0 flex-1 rounded-full bg-white px-3 text-sm ring-1 ring-line sm:flex-none"
          >
            <option value="">All Rhode Island rinks</option>
            {riRinks.map((rink) => (
              <option key={rink.id} value={rink.id}>
                {rink.name} — {rink.city}
              </option>
            ))}
          </select>
          <button type="submit" className="h-10 rounded-full bg-glacier px-4 text-sm font-semibold text-white">
            Show
          </button>
          {rinkId ? (
            <Link href={href({ rink: null })} className="text-sm font-semibold text-glacier">
              Clear
            </Link>
          ) : null}
        </form>
        <p className="text-sm text-slate-600" aria-live="polite">
          {pulse.total === 0
            ? "Nothing matches in the next 7 days."
            : `${pulse.total} ${pulse.total === 1 ? "chance" : "chances"} to skate${rinkName ? ` at ${rinkName}` : ""} in the next 7 days.`}
        </p>
        {days.map((day) => (
          <section key={day.key} aria-labelledby={`day-${day.key}`} data-day={day.key}>
            <h2 id={`day-${day.key}`} className="sticky top-0 z-10 -mx-4 bg-paper/95 px-4 py-2 font-display text-2xl uppercase leading-none backdrop-blur">
              {day.label}
            </h2>
            {day.items.length === 0 ? (
              <p className="rounded-2xl bg-white/60 px-4 py-3 text-sm text-slate-500 ring-1 ring-line">Nothing posted yet.</p>
            ) : (
              <ul className="grid gap-2">
                {day.items.map((item) => (
                  <PulseCard key={item.id} item={item} now={now} />
                ))}
              </ul>
            )}
          </section>
        ))}
        <div className="rounded-3xl bg-white p-4 text-sm text-slate-600 ring-1 ring-line">
          <p>
            Rink sessions come from each rink&apos;s own schedule and can change. Always confirm with the rink before you go.
            Looking beyond Rhode Island?{" "}
            <Link href="/skates" className="font-semibold text-glacier">
              Browse open skates in CT and MA
            </Link>
            .
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
