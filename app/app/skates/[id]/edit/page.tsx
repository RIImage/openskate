import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { updateSkateAction } from "@/app/actions";
import { GoaliePriceChoice } from "@/components/goalie-price-choice";
import { Notice } from "@/components/brand";
import { SubmitButton } from "@/components/bits";
import { Input, Label, Select, TextArea } from "@/components/ui/input";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { formatUsd } from "@/shared/format";
import { toNyLocalInput } from "@/shared/time";
import { SKILL_LEVELS } from "@/shared/types";

export default async function EditSkatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const notice = one((await searchParams).notice);
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const skate = await repo.getSkate(id);
  if (!skate || (profile.role !== "admin" && skate.captainId !== profile.id)) notFound();
  const [rinks, groups] = await Promise.all([repo.listRinks(), repo.listGroups(skate.captainId)]);
  const minutes = skate.endsAt
    ? Math.max(30, Math.round((new Date(skate.endsAt).getTime() - new Date(skate.startsAt).getTime()) / 60000))
    : 90;

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-4xl uppercase leading-none">Edit skate</h1>
        <Link href={`/app/skates/${skate.id}`} className="text-sm font-semibold text-glacier">
          Roster
        </Link>
      </div>
      <Notice text={notice} />
      <form action={updateSkateAction} className="grid gap-3 rounded-3xl bg-white p-4 ring-1 ring-line">
        <input type="hidden" name="skateId" value={skate.id} />
        <div className="grid gap-1">
          <Label htmlFor="title">Title</Label>
          <Input id="title" name="title" defaultValue={skate.title} required />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="startsAt">Date and time (Eastern)</Label>
          <Input id="startsAt" name="startsAt" type="datetime-local" defaultValue={toNyLocalInput(skate.startsAt)} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1">
            <Label htmlFor="minutes">Length (minutes)</Label>
            <Input id="minutes" name="minutes" type="number" min={30} max={180} defaultValue={minutes} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="totalSpots">Skater spots</Label>
            <Input id="totalSpots" name="totalSpots" type="number" min={2} max={40} defaultValue={skate.totalSpots} required />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1">
            <Label htmlFor="price">Price per skater ($)</Label>
            <Input id="price" name="price" inputMode="decimal" defaultValue={String(skate.priceCents / 100)} required />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="skill">Skill</Label>
            <Select id="skill" name="skill" defaultValue={skate.skillLevel}>
              {SKILL_LEVELS.map((level) => (
                <option key={level}>{level}</option>
              ))}
            </Select>
          </div>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="goalieSpots">Goalie spots</Label>
          <Input id="goalieSpots" name="goalieSpots" type="number" min={0} max={4} defaultValue={skate.goalieSpots} required />
        </div>
        <GoaliePriceChoice
          key={`${skate.goaliePriceMode}-${skate.goaliePriceCents}`}
          mode={skate.goaliePriceMode}
          customDollars={skate.goaliePriceMode === "custom" ? String(skate.goaliePriceCents / 100) : "0"}
        />
        <div className="grid gap-1">
          <Label htmlFor="rinkId">Rink</Label>
          <Select id="rinkId" name="rinkId" defaultValue={skate.rinkId}>
            {rinks.map((rink) => (
              <option key={rink.id} value={rink.id}>
                {rink.name} — {rink.city}, {rink.region}
              </option>
            ))}
            <option value="new">Add a place…</option>
          </Select>
        </div>
        <details className="rounded-2xl bg-ice p-3 text-sm">
          <summary className="cursor-pointer font-semibold">New place details</summary>
          <div className="mt-3 grid gap-2">
            <Input name="rinkName" placeholder="Rink name" />
            <Input name="rinkAddress" placeholder="Street address" />
            <div className="grid grid-cols-2 gap-2">
              <Input name="rinkCity" placeholder="City" />
              <Input name="rinkRegion" placeholder="RI" defaultValue="RI" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input name="lat" placeholder="Latitude" inputMode="decimal" />
              <Input name="lng" placeholder="Longitude" inputMode="decimal" />
            </div>
          </div>
        </details>
        <div className="grid gap-1">
          <Label htmlFor="groupId">Group</Label>
          <Select id="groupId" name="groupId" defaultValue={skate.groupId ?? ""}>
            <option value="">No group</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </Select>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="openToPublic" defaultChecked={skate.openToPublic} className="h-4 w-4" />
          Open skater spots to marketplace
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="openGoalies" defaultChecked={skate.openGoaliesToPublic} className="h-4 w-4" />
          Open goalie spots to marketplace
        </label>
        <div className="grid gap-1">
          <Label htmlFor="paymentInstructions">Venmo handle for this skate</Label>
          <TextArea
            id="paymentInstructions"
            name="paymentInstructions"
            defaultValue={skate.paymentInstructions ?? ""}
            placeholder="Venmo @handle. Leave blank to use the handle on your account."
          />
          <p className="text-xs text-slate-500">Skater price is {formatUsd(skate.priceCents)} right now.</p>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="notes">Public note</Label>
          <TextArea id="notes" name="notes" defaultValue={skate.notes ?? ""} />
        </div>
        <SubmitButton pendingLabel="Saving…">Save skate</SubmitButton>
      </form>
    </>
  );
}
