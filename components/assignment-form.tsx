"use client";

import { useState } from "react";
import { saveAssignment } from "@/app/actions";
import { SubmitButton } from "@/components/bits";
import { Select } from "@/components/ui/input";
import { assignmentLabel } from "@/shared/roster";
import type { SkateTeam } from "@/shared/types";

export function AssignmentForm({
  skateId,
  rosterId,
  fullName,
  teamId,
  isTeamCaptain,
  teams,
}: {
  skateId: string;
  rosterId: string;
  fullName: string;
  teamId: string | null;
  isTeamCaptain: boolean;
  teams: SkateTeam[];
}) {
  const [side, setSide] = useState(teamId ?? "");
  const [captain, setCaptain] = useState(isTeamCaptain && Boolean(teamId));

  return (
    <form action={saveAssignment} className="mt-3 grid gap-2">
      <input type="hidden" name="skateId" value={skateId} />
      <input type="hidden" name="rosterId" value={rosterId} />
      <Select
        name="teamId"
        aria-label={`Team for ${fullName}`}
        value={side}
        onChange={(event) => {
          const value = event.target.value;
          setSide(value);
          if (!value) setCaptain(false);
        }}
      >
        <option value="">No team</option>
        {teams.map((team) => (
          <option key={team.id} value={team.id}>
            {assignmentLabel(team)}
          </option>
        ))}
      </Select>
      <label className={`flex items-center gap-2 text-sm ${side ? "text-ink" : "text-slate-400"}`}>
        <input
          type="checkbox"
          name="teamCaptain"
          value="on"
          checked={captain}
          disabled={!side}
          onChange={(event) => setCaptain(event.target.checked)}
          className="h-6 w-6 accent-glacier"
        />
        Team captain
      </label>
      <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">
        Save assignment
      </SubmitButton>
    </form>
  );
}
