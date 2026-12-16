import type { Metadata } from "next";
import Link from "next/link";
import { Notice, Wordmark } from "@/components/brand";
import { PublicNav } from "@/components/public-nav";
import { SiteFooter } from "@/components/site-footer";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { groupIceByDay, iceContactHref, ICE_DAYS } from "@/shared/ice";
import { checkedAgo, dayKey, dayLabel, timeRange } from "@/shared/pulse";

export const metadata: Metadata = {
  title: "Ice for rent",
  description: "Open ice Rhode Island rinks have for rent in the next 3 weeks. Contact the rink to book.",
};

export default async function IcePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const notice = one(query.notice);
  const rinkParam = one(query.rink) ?? "";
  const now = new Date();
  const repo = await getRepo();
  const rinks = await repo.listRinks();
  const rinkId = rinks.some((rink) => rink.id === rinkParam) ? rinkParam : null;
  const { slots } = await repo.listIceSlots({ from: now, days: ICE_DAYS, rinkId });
  const days = groupIceByDay(slots, now, dayLabel, dayKey);
  const withSlots = rinks.filter((rink) => rink.region === "RI");

  return (
    <div>
      <header className="ice-sheet text-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Wordmark tone="light" />
          <PublicNav current="ice" />
        </div>
        <div className="mx-auto max-w-3xl px-4 pb-6 pt-1">
          <h1 className="font-display text-4xl uppercase leading-none sm:text-6xl">Ice for rent</h1>
          <p className="mt-2 max-w-xl text-sm text-white/80 sm:text-base">
            Open ice Rhode Island rinks have to rent in the next 3 weeks. Book directly with the rink. Looking to skate instead?{" "}
            <Link href="/" className="font-semibold text-white underline underline-offset-4">
              See the Rink Pulse
            </Link>
            .
          </p>
          <p className="mt-3 text-sm">
            <Link href="/ice/post" className="font-semibold text-white underline underline-offset-4">
              Rink with open ice? Post it free
            </Link>
          </p>
        </div>
      </header>
      <main id="ice" className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-4 px-4 py-5">
        <Notice text={notice} />
        <form method="get" action="/ice" className="flex flex-wrap items-center gap-2">
          <label htmlFor="rink" className="text-sm font-semibold">
            Rink
          </label>
          <select id="rink" name="rink" defaultValue={rinkId ?? ""} className="h-10 min-w-0 flex-1 rounded-full bg-white px-3 text-sm ring-1 ring-line sm:flex-none">
            <option value="">All Rhode Island rinks</option>
            {withSlots.map((rink) => (
              <option key={rink.id} value={rink.id}>
                {rink.name} — {rink.city}
              </option>
            ))}
          </select>
          <button type="submit" className="h-10 rounded-full bg-glacier px-4 text-sm font-semibold text-white">
            Show
          </button>
          {rinkId ? (
            <Link href="/ice" className="text-sm font-semibold text-glacier">
              Clear
            </Link>
          ) : null}
        </form>
        <p className="text-sm text-slate-600" aria-live="polite">
          {slots.length === 0 ? "No open ice posted right now." : `${slots.length} open ${slots.length === 1 ? "slot" : "slots"} in the next 3 weeks.`}
        </p>
        {days.map((day) => (
          <section key={day.key} aria-labelledby={`ice-${day.key}`} data-day={day.key}>
            <h2 id={`ice-${day.key}`} className="sticky top-0 z-10 -mx-4 bg-paper/95 px-4 py-2 font-display text-2xl uppercase leading-none backdrop-blur">
              {day.label}
            </h2>
            <ul className="grid gap-2">
              {day.slots.map((slot) => {
                const href = iceContactHref(slot.contact) ?? slot.sourceUrl;
                const checked = slot.source === "scrape" ? checkedAgo(slot.lastSeenAt, now) : null;
                return (
                  <li key={slot.id} data-ice-slot={slot.id} className="rounded-2xl border-l-4 border-l-sky-600 bg-white p-4 ring-1 ring-line">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-sky-800">Ice for rent</span>
                      <span className="text-sm font-semibold tabular-nums">{timeRange(slot.startsAt, slot.endsAt)}</span>
                    </div>
                    <h3 className="mt-2 font-semibold leading-snug">{slot.rink.name}</h3>
                    <p className="text-sm text-slate-600">{slot.rink.city}</p>
                    {slot.priceText ? <p className="mt-1 text-sm font-semibold">{slot.priceText}</p> : null}
                    {slot.notes ? <p className="mt-1 text-sm text-slate-700">{slot.notes}</p> : null}
                    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      {href ? (
                        <a href={href} className="font-semibold text-glacier" {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}>
                          Contact to book{slot.contactName ? `: ${slot.contactName}` : ""} {slot.contact && !href.startsWith("http") ? `· ${slot.contact}` : "↗"}
                        </a>
                      ) : null}
                      <span className="text-xs text-slate-500">{slot.source === "scrape" ? `From the rink's calendar${checked ? ` · ${checked}` : ""}` : "Posted by the rink"}</span>
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <div className="rounded-3xl bg-white p-4 text-sm text-slate-600 ring-1 ring-line">
          Open Skate lists ice the rinks tell us is open. Booking, price and payment are between you and the rink. Ice can go fast, so contact them before you plan on it.
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
