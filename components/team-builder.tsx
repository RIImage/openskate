"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { saveTeamBuilder } from "@/app/actions";
import { SubmitButton } from "@/components/bits";
import { Notice } from "@/components/brand";
import { Pill } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/input";
import { autoSplitTeams } from "@/shared/team-split";
import type { PlayerRole, RosterStatus } from "@/shared/types";

export type BuilderPlayer = {
  id: string;
  fullName: string;
  role: PlayerRole;
  status: RosterStatus;
  teamId: string | null;
  isTeamCaptain: boolean;
  skill: string | null;
};

export type BuilderTeam = {
  id: string;
  name: string;
  jerseyColor: string;
};

type DraftTeam = { key: string; name: string; jerseyColor: string };

function counts(players: BuilderPlayer[], teamKey: string | null, assignments: Record<string, string | null>) {
  const here = players.filter((player) => player.status !== "out" && (assignments[player.id] ?? null) === teamKey);
  const goalies = here.filter((player) => player.role === "goalie").length;
  return { skaters: here.length - goalies, goalies };
}

export function TeamBuilder({
  skateId,
  title,
  notice,
  players,
  teams,
}: {
  skateId: string;
  title: string;
  notice: string | null;
  players: BuilderPlayer[];
  teams: BuilderTeam[];
}) {
  const active = players.filter((player) => player.status !== "out");
  const out = players.filter((player) => player.status === "out");
  const [draftTeams, setDraftTeams] = useState(teams);
  const [created, setCreated] = useState<DraftTeam[]>([]);
  const [assignments, setAssignments] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(active.map((player) => [player.id, player.teamId])),
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("");
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const columns = useMemo(
    () => [
      { key: null as string | null, name: "Unassigned", jerseyColor: "", editable: false },
      ...draftTeams.map((team) => ({ key: team.id, name: team.name, jerseyColor: team.jerseyColor, editable: true })),
      ...created.map((team) => ({ key: team.key, name: team.name, jerseyColor: team.jerseyColor, editable: true })),
    ],
    [created, draftTeams],
  );

  function move(playerId: string, teamKey: string | null) {
    setAssignments((current) => ({ ...current, [playerId]: teamKey }));
    setSelected(null);
  }

  function autoSplit() {
    const teamIds = columns.flatMap((column) => (column.key ? [column.key] : []));
    const split = autoSplitTeams(
      active
        .filter((player) => player.status === "in")
        .map((player) => ({ id: player.id, role: player.role, skill: player.skill })),
      teamIds,
    );
    setAssignments((current) => {
      const next = { ...current };
      for (const player of active) {
        if (player.status === "in") next[player.id] = split[player.id] ?? null;
      }
      return next;
    });
    setSelected(null);
  }

  function clearTeams() {
    setAssignments(Object.fromEntries(active.map((player) => [player.id, null])));
    setSelected(null);
  }

  function addTeam() {
    const name = newName.trim();
    const jerseyColor = newColor.trim();
    if (!name || !jerseyColor) return;
    setCreated((current) => [...current, { key: `new-${crypto.randomUUID()}`, name, jerseyColor }]);
    setNewName("");
    setNewColor("");
  }

  const payload = JSON.stringify({
    teams: draftTeams,
    created: created.map(({ key, name, jerseyColor }) => ({ key, name, jerseyColor })),
    assignments: active.map((player) => ({ rosterId: player.id, teamKey: assignments[player.id] ?? null })),
  });

  const panel = (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-paper">
      <div className="mx-auto grid max-w-6xl gap-4 px-4 py-4 pb-16">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href={`/app/skates/${skateId}`} className="text-sm font-semibold text-glacier">
              Back to roster
            </Link>
            <h1 className="font-display text-4xl uppercase leading-none">Team builder</h1>
            <p className="text-sm text-slate-600">{title}</p>
          </div>
          <form action={saveTeamBuilder} className="flex flex-wrap gap-2">
            <input type="hidden" name="skateId" value={skateId} />
            <input type="hidden" name="payload" value={payload} />
            <SubmitButton pendingLabel="Saving…">Save teams</SubmitButton>
          </form>
        </div>
        <Notice text={notice} />
        <p className="text-sm text-slate-600">
          Drag a player onto a team. On a phone, tap a player, then tap the team. Saving does not text or email anyone.
          {selected ? " A player is selected." : ""}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={autoSplit} className="inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-sm font-semibold text-white">
            Auto-split
          </button>
          <button type="button" onClick={clearTeams} className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line">
            Clear teams
          </button>
        </div>
        <div className="grid gap-3 lg:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
          {columns.map((column) => {
            const tally = counts(active, column.key, assignments);
            const sitting = active.filter((player) => (assignments[player.id] ?? null) === column.key);
            return (
              <section
                key={column.key ?? "unassigned"}
                className="grid content-start gap-2 rounded-3xl bg-white p-3 ring-1 ring-line"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const playerId = event.dataTransfer.getData("text/plain");
                  if (playerId) move(playerId, column.key);
                }}
              >
                <div className="grid gap-2">
                  {column.editable && column.key ? (
                    <div className="grid gap-1">
                      <Input
                        aria-label="Team name"
                        value={column.name}
                        onChange={(event) => updateTeam(column.key as string, { name: event.target.value })}
                      />
                      <Input
                        aria-label="Jersey color"
                        value={column.jerseyColor}
                        onChange={(event) => updateTeam(column.key as string, { jerseyColor: event.target.value })}
                      />
                    </div>
                  ) : (
                    <h2 className="font-semibold">{column.name}</h2>
                  )}
                  <p className="text-xs font-semibold text-slate-500">
                    {tally.skaters} skater{tally.skaters === 1 ? "" : "s"} · {tally.goalies} goalie{tally.goalies === 1 ? "" : "s"}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (selected) move(selected, column.key);
                    }}
                    className="min-h-11 rounded-2xl bg-ice px-3 text-left text-sm font-semibold"
                  >
                    {selected ? "Place selected player here" : "Drop or tap a player"}
                  </button>
                </div>
                <ul className="grid min-h-16 gap-2">
                  {sitting.map((player) => (
                    <li key={player.id}>
                      <button
                        type="button"
                        draggable
                        aria-pressed={selected === player.id}
                        onDragStart={(event) => {
                          event.dataTransfer.setData("text/plain", player.id);
                          event.dataTransfer.effectAllowed = "move";
                        }}
                        onClick={() => setSelected((current) => (current === player.id ? null : player.id))}
                        className={`grid w-full gap-1 rounded-2xl px-3 py-3 text-left ring-1 ${selected === player.id ? "bg-ice ring-glacier" : "bg-paper ring-line"}`}
                      >
                        <span className="font-semibold">{player.fullName}</span>
                        <span className="flex flex-wrap gap-1">
                          {player.role === "goalie" ? <Pill tone="ice">Goalie</Pill> : null}
                          <Pill tone={player.status === "in" ? "good" : "warn"}>{player.status === "in" ? "In" : "Pending"}</Pill>
                          {player.skill ? <Pill>{player.skill}</Pill> : null}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        <form
          className="grid gap-2 rounded-3xl bg-white p-3 ring-1 ring-line sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            addTeam();
          }}
        >
          <div className="grid gap-1">
            <Label htmlFor="builder-team-name">New team</Label>
            <Input id="builder-team-name" value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={40} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="builder-jersey">Jersey color</Label>
            <Input id="builder-jersey" value={newColor} onChange={(event) => setNewColor(event.target.value)} maxLength={40} />
          </div>
          <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-4 text-sm font-semibold ring-1 ring-line">
            Add team
          </button>
        </form>
        <p className="text-xs text-slate-500">New teams are kept when you press Save teams. Players do not have their own skill on file, so auto-split balances by count.</p>
        {out.length ? (
          <details className="rounded-3xl bg-white p-3 ring-1 ring-line">
            <summary className="cursor-pointer font-semibold">Out ({out.length})</summary>
            <ul className="mt-2 grid gap-1 text-sm text-slate-600">
              {out.map((player) => (
                <li key={player.id}>{player.fullName}</li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
    </div>
  );

  function updateTeam(key: string, patch: { name?: string; jerseyColor?: string }) {
    setDraftTeams((current) => current.map((team) => (team.id === key ? { ...team, ...patch } : team)));
    setCreated((current) => current.map((team) => (team.key === key ? { ...team, ...patch } : team)));
  }

  if (!mounted) return null;
  return createPortal(panel, document.body);
}
