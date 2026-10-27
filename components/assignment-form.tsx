"use client";

import { useState } from "react";
import { saveAssignment } from "@/app/actions";
import { SubmitButton } from "@/components/bits";
import { Input, Select } from "@/components/ui/input";
import type { TeamSide } from "@/shared/types";

export function AssignmentForm({
  skateId,
  rosterId,
  fullName,
  team,
  jerseyColor,
  isTeamCaptain,
}: {
  skateId: string;
  rosterId: string;
  fullName: string;
  team: TeamSide | null;
  jerseyColor: string | null;
  isTeamCaptain: boolean;
}) {
  const [side, setSide] = useState(team ?? "");
  const [captain, setCaptain] = useState(isTeamCaptain && Boolean(team));

  return (
    <form action={saveAssignment} className="mt-3 grid gap-2">
      <input type="hidden" name="skateId" value={skateId} />
      <input type="hidden" name="rosterId" value={rosterId} />
      <div className="grid grid-cols-2 gap-2">
        <Select
          name="team"
          aria-label={`Team for ${fullName}`}
          value={side}
          onChange={(event) => {
            const value = event.target.value;
            setSide(value);
            if (!value) setCaptain(false);
          }}
        >
          <option value="">No team</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </Select>
        <Input
          name="jersey"
          aria-label={`Jersey color for ${fullName}`}
          defaultValue={jerseyColor ?? ""}
          placeholder="Jersey color"
          list="jersey-colors"
        />
      </div>
      <label className={`flex items-center gap-2 text-sm ${side ? "text-ink" : "text-slate-400"}`}>
        <input
          type="checkbox"
          name="teamCaptain"
          value="on"
          checked={captain}
          disabled={!side}
          onChange={(event) => setCaptain(event.target.checked)}
          className="h-4 w-4 accent-glacier"
        />
        Team captain
      </label>
      <SubmitButton size="sm" variant="outline" pendingLabel="Saving…">
        Save assignment
      </SubmitButton>
    </form>
  );
}
