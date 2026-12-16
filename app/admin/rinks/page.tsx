import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { addManualSession, deleteManualSession, refreshRinkSchedules, setRinkSourceEnabled, setSessionHidden } from "@/app/admin/rinks/actions";
import { Notice } from "@/components/brand";
import { StateForm, SubmitButton } from "@/components/bits";
import { Pill } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/input";
import { getRepo, RepoError } from "@/lib/repo";
import { one } from "@/lib/query";
import { checkedAgo, PULSE_TYPE_LABEL, timeRange } from "@/shared/pulse";
import { MAX_MANUAL_WEEKS } from "@/shared/rink-sessions";
import { RINK_SOURCES } from "@/shared/rink-scrapers/sources";
import { formatWhenShort } from "@/shared/time";
import type { RinkSource } from "@/shared/types";
import type { PulseSessionInput } from "@/shared/pulse";

export const maxDuration = 60;

export const metadata: Metadata = { title: "Rink schedules" };

const STATUS_TONE: Record<string, "good" | "warn" | "out" | "ice"> = { ok: "good", error: "out", blocked: "warn", skipped: "ice" };

export default async function AdminRinksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const notice = one((await searchParams).notice);
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || profile.role !== "admin") redirect("/admin");

  const now = new Date();
  const rinks = (await repo.listRinks()).filter((rink) => rink.region === "RI");
  const statuses = new Map<string, RinkSource>((await repo.listRinkSources()).map((row) => [row.rinkId, row]));
  let sessions: PulseSessionInput[] = [];
  let setupError: string | null = null;
  try {
    sessions = await repo.listRinkSessionsAdmin({ from: now, days: 14 });
  } catch (error) {
    setupError = error instanceof RepoError ? error.message : "Rink sessions could not be loaded.";
  }
  const countByRink = new Map<string, number>();
  for (const session of sessions) {
    if (!session.hidden) countByRink.set(session.rinkId, (countByRink.get(session.rinkId) ?? 0) + 1);
  }

  return (
    <main className="mx-auto grid w-full min-w-0 max-w-3xl gap-5 overflow-x-clip px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin" className="text-sm font-semibold text-glacier">
            ← Admin
          </Link>
          <h1 className="font-display text-5xl uppercase leading-none">Rink schedules</h1>
        </div>
        <form action={refreshRinkSchedules}>
          <SubmitButton pendingLabel="Checking rinks…">Refresh rink schedules now</SubmitButton>
        </form>
      </div>
      <Notice text={notice} />
      {setupError ? <Notice text={setupError} /> : null}
      <p className="text-sm text-slate-600">
        Rinks with a readable schedule refresh once a day. The rest have no feed we may read: add their sessions by hand below.
        Research: docs/research/rink-sources.md.
      </p>

      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="text-lg font-semibold">Rhode Island rinks</h2>
        <ul className="mt-3 grid gap-3">
          {rinks.map((rink) => {
            const config = RINK_SOURCES.find((source) => source.rinkId === rink.id);
            const auto = Boolean(config?.feeds.length);
            const status = statuses.get(rink.id);
            const enabled = status?.enabled !== false;
            return (
              <li key={rink.id} className="rounded-2xl bg-ice p-3 text-sm" data-rink={config?.slug ?? rink.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {rink.name} <span className="font-normal text-slate-500">· {rink.city}</span>
                    </p>
                    <p className="text-slate-600">
                      {auto ? (enabled ? "Auto" : "Auto (off)") : "Manual"}
                      {" · "}
                      {countByRink.get(rink.id) ?? 0} upcoming in 14 days
                      {config ? (
                        <>
                          {" · "}
                          <a href={config.scheduleUrl} className="font-semibold text-glacier" target="_blank" rel="noreferrer">
                            Schedule
                          </a>
                        </>
                      ) : null}
                    </p>
                    {config?.note ? <p className="text-xs text-slate-500">{config.note}</p> : null}
                    {auto && status?.lastRunAt ? (
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <Pill tone={STATUS_TONE[status.lastStatus ?? ""] ?? "ice"}>{status.lastStatus ?? "never"}</Pill>
                        {checkedAgo(status.lastRunAt, now)}
                        {status.lastCount != null ? ` · ${status.lastCount} found` : ""}
                      </p>
                    ) : auto ? (
                      <p className="mt-1 text-xs text-slate-500">Not checked yet.</p>
                    ) : null}
                    {auto && status?.lastError ? <p className="mt-1 break-words text-xs text-red-700">{status.lastError}</p> : null}
                  </div>
                  {auto ? (
                    <div className="flex gap-2">
                      <form action={refreshRinkSchedules}>
                        <input type="hidden" name="rinkId" value={rink.id} />
                        <SubmitButton variant="outline" size="sm" pendingLabel="…">
                          Check
                        </SubmitButton>
                      </form>
                      <form action={setRinkSourceEnabled}>
                        <input type="hidden" name="rinkId" value={rink.id} />
                        <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
                        <SubmitButton variant="outline" size="sm" pendingLabel="…">
                          {enabled ? "Turn off" : "Turn on"}
                        </SubmitButton>
                      </form>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="text-lg font-semibold">Add a session by hand</h2>
        <p className="mt-1 text-sm text-slate-600">For rinks we can&apos;t read. Copy what the rink posted, and link to where it posted it.</p>
        <StateForm action={addManualSession} className="mt-3 grid gap-3">
          <div className="grid gap-1">
            <Label htmlFor="rinkId">Rink</Label>
            <Select id="rinkId" name="rinkId" required>
              {rinks.map((rink) => (
                <option key={rink.id} value={rink.id}>
                  {rink.name} — {rink.city}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1">
              <Label htmlFor="kind">Type</Label>
              <Select id="kind" name="kind" defaultValue="public_skate">
                <option value="public_skate">Public skate</option>
                <option value="open_hockey">Open hockey</option>
                <option value="stick_puck">Stick &amp; puck</option>
                <option value="other">Other</option>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor="title">Rink&apos;s name for it</Label>
              <Input id="title" name="title" placeholder="Public Skating" required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1">
              <Label htmlFor="startsAt">Starts (Eastern)</Label>
              <Input id="startsAt" name="startsAt" type="datetime-local" required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="minutes">Length (minutes)</Label>
              <Input id="minutes" name="minutes" type="number" min={15} max={600} defaultValue={90} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1">
              <Label htmlFor="priceText">Price</Label>
              <Input id="priceText" name="priceText" placeholder="$10" />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="weeks">Repeat weekly for</Label>
              <Select id="weeks" name="weeks" defaultValue="1">
                {Array.from({ length: MAX_MANUAL_WEEKS }, (_, index) => index + 1).map((weeks) => (
                  <option key={weeks} value={weeks}>
                    {weeks === 1 ? "This date only" : `${weeks} weeks`}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid gap-1">
            <Label htmlFor="sourceUrl">Where the rink posted it</Label>
            <Input id="sourceUrl" name="sourceUrl" type="url" placeholder="https://www.facebook.com/…" />
          </div>
          <SubmitButton pendingLabel="Adding…">Add session</SubmitButton>
        </StateForm>
      </section>

      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="text-lg font-semibold">Next 14 days</h2>
        <p className="mt-1 text-sm text-slate-600">Hide a wrong row. A hidden scraped row stays hidden after the next refresh.</p>
        {sessions.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No rink sessions yet.</p>
        ) : (
          <ul className="mt-3 grid gap-2">
            {sessions.map((session) => (
              <li
                key={session.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3 text-sm ${session.hidden ? "bg-slate-100 text-slate-500" : "bg-ice"}`}
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    {formatWhenShort(session.startsAt)} · {timeRange(session.startsAt, session.endsAt)}
                  </p>
                  <p>
                    {PULSE_TYPE_LABEL[session.kind]} · {session.title} · {session.rink.name}
                    {session.priceText ? ` · ${session.priceText}` : ""}
                  </p>
                  <p className="text-xs text-slate-500">
                    {session.source === "manual" ? "Added by hand" : "Scraped"}
                    {session.hidden ? " · hidden" : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  <form action={setSessionHidden}>
                    <input type="hidden" name="id" value={session.id} />
                    <input type="hidden" name="hidden" value={session.hidden ? "false" : "true"} />
                    <SubmitButton variant="outline" size="sm" pendingLabel="…">
                      {session.hidden ? "Show" : "Hide"}
                    </SubmitButton>
                  </form>
                  {session.source === "manual" ? (
                    <form action={deleteManualSession}>
                      <input type="hidden" name="id" value={session.id} />
                      <SubmitButton variant="outline" size="sm" pendingLabel="…">
                        Delete
                      </SubmitButton>
                    </form>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
