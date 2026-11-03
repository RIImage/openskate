"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/bits";
import { PaymentChoice } from "@/components/payment-choice";
import { Label, Select } from "@/components/ui/input";
import { formatUsd } from "@/shared/format";
import { assignmentLabel } from "@/shared/roster";
import type { PlayerRole, SkateTeam } from "@/shared/types";

export function SpotRequestFields({
  teams,
  skaterOpen,
  goalieOpen,
  goalieSpots,
  skaterPriceCents,
  goaliePriceCents,
  instructions,
}: {
  teams: SkateTeam[];
  skaterOpen: boolean;
  goalieOpen: boolean;
  goalieSpots: number;
  skaterPriceCents: number;
  goaliePriceCents: number;
  instructions: string | null;
}) {
  const initial: PlayerRole = skaterOpen || !goalieOpen ? "skater" : "goalie";
  const [role, setRole] = useState<PlayerRole>(initial);
  const price = role === "goalie" ? goaliePriceCents : skaterPriceCents;
  const showGoalie = goalieSpots > 0;

  return (
    <>
      <input type="hidden" name="role" value={role} />
      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold">What are you playing?</legend>
        <label className={`flex items-start gap-3 rounded-2xl px-3 py-3 text-sm ${skaterOpen ? "bg-ice" : "bg-slate-100 text-slate-400"}`}>
          <input
            type="radio"
            name="roleChoice"
            className="mt-1"
            checked={role === "skater"}
            disabled={!skaterOpen}
            onChange={() => setRole("skater")}
          />
          <span>
            <span className="font-semibold">Skater</span>
            <span className="block">{skaterOpen ? formatUsd(skaterPriceCents) : "Skater spots are full"}</span>
          </span>
        </label>
        {showGoalie ? (
          <label className={`flex items-start gap-3 rounded-2xl px-3 py-3 text-sm ${goalieOpen ? "bg-ice" : "bg-slate-100 text-slate-400"}`}>
            <input
              type="radio"
              name="roleChoice"
              className="mt-1"
              checked={role === "goalie"}
              disabled={!goalieOpen}
              onChange={() => setRole("goalie")}
            />
            <span>
              <span className="font-semibold">Goalie</span>
              <span className="block">
                {goalieOpen ? (goaliePriceCents <= 0 ? "No charge" : formatUsd(goaliePriceCents)) : "Goalie spots are full"}
              </span>
            </span>
          </label>
        ) : null}
      </fieldset>
      {teams.length > 0 ? (
        <div className="grid gap-1">
          <Label htmlFor="teamId">Team</Label>
          <Select id="teamId" name="teamId" defaultValue={teams[0]?.id} required aria-label="Team">
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {assignmentLabel(team)}
              </option>
            ))}
          </Select>
        </div>
      ) : null}
      {!goalieOpen && showGoalie ? (
        <div className="rounded-2xl bg-amber-50 px-3 py-3 text-sm text-amber-950">
          <p>Goalie spots are full.</p>
          {skaterOpen ? (
            <button type="button" className="mt-2 font-semibold underline" onClick={() => setRole("skater")}>
              Request a skater spot instead
            </button>
          ) : null}
        </div>
      ) : null}
      {price > 0 ? <PaymentChoice instructions={instructions} /> : (
        <p className="rounded-2xl bg-ice px-3 py-3 text-sm">
          {role === "goalie" ? "Goalies skate free. The captain still has to say yes." : "No charge for this spot. The captain still has to say yes."}
        </p>
      )}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 p-3 backdrop-blur">
        <div className="mx-auto max-w-lg">
          <SubmitButton variant="puck" className="h-14 w-full" pendingLabel="Sending request…">
            {role === "goalie" ? "Request goalie spot" : "Request a spot"}
          </SubmitButton>
        </div>
      </div>
    </>
  );
}
