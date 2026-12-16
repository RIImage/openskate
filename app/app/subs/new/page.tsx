import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createSubPostAction } from "@/app/actions";
import { StateForm, SubmitButton } from "@/components/bits";
import { Input, Label, Select, TextArea } from "@/components/ui/input";
import { getRepo } from "@/lib/repo";
import { MAX_SUB_SKATERS } from "@/shared/subs";
import { SKILL_LEVELS } from "@/shared/types";

export const metadata: Metadata = { title: "Post a sub need" };

export default async function NewSubPostPage() {
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  const rinks = await repo.listRinks();
  const ri = rinks.filter((rink) => rink.region === "RI");
  const others = rinks.filter((rink) => rink.region !== "RI");

  return (
    <>
      <h1 className="font-display text-4xl uppercase leading-none">Sub needed</h1>
      <p className="text-sm text-slate-600">
        Short a player for a league game? Post it here. It shows on the Rhode Island Rink Pulse until the game starts or you mark it filled.
        Requests land in your inbox like any spot request. Players don&apos;t need an account.
      </p>
      <StateForm action={createSubPostAction} className="grid gap-3 rounded-3xl bg-white p-4 ring-1 ring-line">
        <div className="grid gap-1">
          <Label htmlFor="team">League and team</Label>
          <Input id="team" name="team" placeholder="Tuesday Men's C - Red" maxLength={60} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="rinkId">Rink</Label>
          <Select id="rinkId" name="rinkId" defaultValue={ri[0]?.id} required>
            <optgroup label="Rhode Island">
              {ri.map((rink) => (
                <option key={rink.id} value={rink.id}>
                  {rink.name} — {rink.city}
                </option>
              ))}
            </optgroup>
            <optgroup label="Connecticut and Massachusetts">
              {others.map((rink) => (
                <option key={rink.id} value={rink.id}>
                  {rink.name} — {rink.city}, {rink.region}
                </option>
              ))}
            </optgroup>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1">
            <Label htmlFor="startsAt">Game time (Eastern)</Label>
            <Input id="startsAt" name="startsAt" type="datetime-local" required />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="minutes">Length (minutes)</Label>
            <Input id="minutes" name="minutes" type="number" min={15} max={240} defaultValue={60} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1">
            <Label htmlFor="role">Need a</Label>
            <Select id="role" name="role" defaultValue="skater">
              <option value="skater">Skater</option>
              <option value="goalie">Goalie</option>
            </Select>
          </div>
          <div className="grid gap-1">
            <Label htmlFor="spots">How many</Label>
            <Input id="spots" name="spots" type="number" min={1} max={MAX_SUB_SKATERS} defaultValue={1} required />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1">
            <Label htmlFor="skill">Skill</Label>
            <Select id="skill" name="skill" defaultValue="C">
              {SKILL_LEVELS.map((level) => (
                <option key={level}>{level}</option>
              ))}
            </Select>
          </div>
          <div className="grid gap-1">
            <Label htmlFor="price">Price ($, optional)</Label>
            <Input id="price" name="price" inputMode="decimal" placeholder="Free" />
          </div>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="note">Note</Label>
          <TextArea id="note" name="note" placeholder="Jersey color, position, arrive 15 minutes early…" maxLength={500} />
        </div>
        <SubmitButton pendingLabel="Posting…">Post sub need</SubmitButton>
      </StateForm>
    </>
  );
}
