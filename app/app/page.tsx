import { captainAllowance } from "@/lib/notify";
import { allowanceLine } from "@/shared/sms-allowance";
import Link from "next/link";
import { CopyButton } from "@/components/bits";
import { SkillBadge, Pill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { appUrl } from "@/lib/env";
import { getRepo } from "@/lib/repo";
import { formatUsd } from "@/shared/format";
import { subIsOpen, subNeedLine } from "@/shared/subs";
import { formatWhenCard } from "@/shared/time";
import { redirect } from "next/navigation";

export default async function DashboardPage() {
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const skates = await repo.listCaptainSkates(profile.id);
  const outstanding = await repo.outstandingCents(profile.id);
  const upcoming = skates.filter((skate) => skate.status === "scheduled");
  const origin = await appUrl();
  const texts = await captainAllowance(profile.id);

  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl uppercase leading-none">Your ice</h1>
          <p className="mt-1 text-sm text-slate-600">{upcoming.length} scheduled</p>
          <Link href="/app/balances" className="mt-2 inline-block text-sm font-semibold text-glacier">
            {formatUsd(outstanding)} outstanding
          </Link>
          <p className={`mt-1 text-sm ${texts.remaining <= 50 ? "font-semibold text-puck" : "text-slate-600"}`} data-testid="text-allowance">
            {allowanceLine(texts)}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild variant="outline">
            <Link href="/app/subs/new">Post a sub need</Link>
          </Button>
          <Button asChild>
            <Link href="/app/skates/new">New skate</Link>
          </Button>
        </div>
      </div>
      {upcoming.length === 0 ? (
        <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
          <h2 className="text-lg font-semibold">No skates yet</h2>
          <p className="mt-1 text-sm text-slate-600">Add a rink, a time, and your regulars. Then text confirm links.</p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {upcoming.map((skate) => {
            const publicUrl = `${origin}/skates/${skate.id}`;
            return (
            <li key={skate.id} className="rounded-3xl bg-white p-4 ring-1 ring-line">
              <Link href={`/app/skates/${skate.id}`} className="block">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-3xl uppercase leading-none">{formatWhenCard(skate.startsAt)}</p>
                    <h2 className="mt-1 font-semibold">{skate.title}</h2>
                    <p className="text-sm text-slate-600">
                      {skate.rink.name} · {skate.rink.city}
                    </p>
                  </div>
                  <SkillBadge level={skate.skillLevel} />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {skate.kind === "sub" ? (
                    <Pill tone={subIsOpen(skate) ? "warn" : "good"}>{subIsOpen(skate) ? `League sub · ${subNeedLine(skate)}` : "League sub · Filled"}</Pill>
                  ) : null}
                  <Pill tone="good">{skate.inCount} in</Pill>
                  <Pill tone="warn">{skate.pendingCount} pending</Pill>
                  <Pill>{skate.spotsRemaining} skaters open</Pill>
                  {skate.goalieSpots > 0 ? <Pill>{skate.goalieSpotsRemaining} goalies open</Pill> : null}
                  {skate.openToPublic ? <Pill tone="ice">Public</Pill> : <Pill tone="out">Private</Pill>}
                  <span className="ml-auto text-sm font-semibold">{formatUsd(skate.priceCents)}</span>
                </div>
              </Link>
              {skate.openToPublic ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <p className="break-all text-xs text-slate-500">{publicUrl}</p>
                  <CopyButton value={publicUrl} label="Copy public link" />
                </div>
              ) : null}
            </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
