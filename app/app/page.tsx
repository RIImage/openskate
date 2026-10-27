import Link from "next/link";
import { SkillBadge, Pill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getRepo } from "@/lib/repo";
import { formatUsd } from "@/shared/format";
import { formatWhenShort } from "@/shared/time";
import { redirect } from "next/navigation";

export default async function DashboardPage() {
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || profile.role !== "captain") redirect("/captains");
  const skates = await repo.listCaptainSkates(profile.id);
  const upcoming = skates.filter((skate) => skate.status === "scheduled");

  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl uppercase leading-none">Your ice</h1>
          <p className="mt-1 text-sm text-slate-600">{upcoming.length} scheduled</p>
        </div>
        <Button asChild>
          <Link href="/app/skates/new">New skate</Link>
        </Button>
      </div>
      {upcoming.length === 0 ? (
        <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
          <h2 className="text-lg font-semibold">No skates yet</h2>
          <p className="mt-1 text-sm text-slate-600">Add a rink, a time, and your regulars. Then email confirm links.</p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {upcoming.map((skate) => (
            <li key={skate.id}>
              <Link href={`/app/skates/${skate.id}`} className="block rounded-3xl bg-white p-4 ring-1 ring-line">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-3xl uppercase leading-none">{formatWhenShort(skate.startsAt)}</p>
                    <h2 className="mt-1 font-semibold">{skate.title}</h2>
                    <p className="text-sm text-slate-600">
                      {skate.rink.name} · {skate.rink.city}
                    </p>
                  </div>
                  <SkillBadge level={skate.skillLevel} />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Pill tone="good">{skate.inCount} in</Pill>
                  <Pill tone="warn">{skate.pendingCount} pending</Pill>
                  <Pill>{skate.spotsRemaining} open</Pill>
                  {skate.openToPublic ? <Pill tone="ice">Public</Pill> : <Pill tone="out">Private</Pill>}
                  <span className="ml-auto text-sm font-semibold">{formatUsd(skate.priceCents)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
