import { createSkateAction } from "@/app/actions";
import { GoaliePriceChoice } from "@/components/goalie-price-choice";
import { StateForm, SubmitButton } from "@/components/bits";
import { Input, Label, Select, TextArea } from "@/components/ui/input";
import { getRepo } from "@/lib/repo";
import { SKILL_LEVELS } from "@/shared/types";
import { redirect } from "next/navigation";

export default async function NewSkatePage() {
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const [rinks, groups] = await Promise.all([repo.listRinks(), repo.listGroups(profile.id)]);

  return (
    <>
      <h1 className="font-display text-4xl uppercase leading-none">New skate</h1>
      <StateForm action={createSkateAction} className="grid gap-3 rounded-3xl bg-white p-4 ring-1 ring-line">
        <div className="grid gap-1">
          <Label htmlFor="title">Title</Label>
          <Input id="title" name="title" placeholder="Thursday B at Thayer" required />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="startsAt">Date and time (Eastern)</Label>
          <Input id="startsAt" name="startsAt" type="datetime-local" required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1">
            <Label htmlFor="minutes">Length (minutes)</Label>
            <Input id="minutes" name="minutes" type="number" min={30} max={180} defaultValue={90} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="totalSpots">Skater spots</Label>
            <Input id="totalSpots" name="totalSpots" type="number" min={2} max={40} defaultValue={16} required />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1">
            <Label htmlFor="price">Price per skater ($)</Label>
            <Input id="price" name="price" inputMode="decimal" defaultValue="20" required />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="skill">Skill</Label>
            <Select id="skill" name="skill" defaultValue="B">
              {SKILL_LEVELS.map((level) => (
                <option key={level}>{level}</option>
              ))}
            </Select>
          </div>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="goalieSpots">Goalie spots</Label>
          <Input id="goalieSpots" name="goalieSpots" type="number" min={0} max={4} defaultValue={2} required />
        </div>
        <GoaliePriceChoice mode="free" customDollars="0" />
        <p className="text-xs text-slate-500">Free is the default. Same as skaters uses the skater price. Custom amount is your own number.</p>
        <div className="grid gap-1">
          <Label htmlFor="rinkId">Rink</Label>
          <Select id="rinkId" name="rinkId" defaultValue={rinks[0]?.id}>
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
            <p className="text-xs text-slate-600">Pick a rink from the list. To add one that is not listed, copy its coordinates from Google Maps.</p>
          </div>
        </details>
        <div className="grid gap-1">
          <Label htmlFor="groupId">Group</Label>
          <Select id="groupId" name="groupId" defaultValue="">
            <option value="">No group</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </Select>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="addRegulars" className="h-4 w-4" />
          Add this group&apos;s regulars as Pending
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="openToPublic" className="h-4 w-4" />
          Open skater spots to marketplace
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="openGoalies" className="h-4 w-4" />
          Open goalie spots to marketplace
        </label>
        <div className="grid gap-1">
          <Label htmlFor="notes">Public note</Label>
          <TextArea id="notes" name="notes" placeholder="Shown on the marketplace if you open spots." />
        </div>
        <SubmitButton pendingLabel="Creating…">Create skate</SubmitButton>
      </StateForm>
    </>
  );
}
