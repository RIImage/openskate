import Link from "next/link";
import type { PlayerRole, RosterStatus } from "@/shared/types";

type BoardPlayer = { id: string; fullName: string; role: PlayerRole; status: RosterStatus; teamId: string | null; isTeamCaptain: boolean };
type BoardTeam = { id: string; name: string; jerseyColor: string };

const SWATCHES: Array<[RegExp, string]> = [
  [/white|light/i, "#ffffff"],
  [/black|dark/i, "#1f2933"],
  [/navy/i, "#1e3a8a"],
  [/blue/i, "#2563eb"],
  [/red|maroon|crimson/i, "#dc2626"],
  [/green/i, "#16a34a"],
  [/yellow|gold/i, "#eab308"],
  [/orange/i, "#ea580c"],
  [/grey|gray|silver/i, "#9ca3af"],
  [/purple/i, "#7c3aed"],
];

function swatch(color: string): string {
  return SWATCHES.find(([pattern]) => pattern.test(color))?.[1] ?? "#cbd5e1";
}

function Column({ title, color, players, highlightId }: { title: string; color: string | null; players: BoardPlayer[]; highlightId?: string }) {
  const sorted = [...players].sort((a, b) => Number(b.role === "goalie") - Number(a.role === "goalie") || a.fullName.localeCompare(b.fullName));
  const inCount = players.filter((player) => player.status === "in").length;
  return (
    <div className="min-w-0 rounded-2xl bg-ice p-3">
      <div className="flex items-center gap-2">
        {color ? <span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-slate-400" style={{ background: swatch(color) }} /> : null}
        <p className="truncate font-semibold">{title}</p>
        <span className="ml-auto text-xs font-semibold text-slate-600">{inCount} in</span>
      </div>
      {sorted.length === 0 ? <p className="mt-2 text-xs text-slate-500">Nobody yet</p> : null}
      <ul className="mt-2 grid gap-1 text-sm">
        {sorted.map((player) => (
          <li key={player.id} className={`flex items-center gap-1 ${player.status === "pending" ? "text-slate-400" : ""}`}>
            <span className={`truncate ${player.id === highlightId ? "font-bold text-ink" : ""}`}>
              {player.fullName}
              {player.id === highlightId ? " (you)" : ""}
            </span>
            {player.role === "goalie" ? <span className="rounded bg-white px-1 text-[10px] font-bold text-glacier">G</span> : null}
            {player.isTeamCaptain ? <span className="rounded bg-white px-1 text-[10px] font-bold text-good">C</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Both teams side by side. Pending players are grey; Out players are hidden. */
export function TeamsBoard({
  skateId,
  teams,
  players,
  editable = true,
  highlightId,
}: {
  skateId: string;
  teams: BoardTeam[];
  players: BoardPlayer[];
  editable?: boolean;
  highlightId?: string;
}) {
  const active = players.filter((player) => player.status !== "out");
  const teamIds = new Set(teams.map((team) => team.id));
  const loose = active.filter((player) => !player.teamId || !teamIds.has(player.teamId));
  if (teams.length === 0 && active.length === 0) return null;
  return (
    <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Teams</h2>
        {editable ? (
          <Link href={`/app/skates/${skateId}/builder`} className="text-sm font-semibold text-glacier">
            Edit in team builder
          </Link>
        ) : null}
      </div>
      <div className={`mt-3 grid gap-2 ${teams.length >= 2 ? "grid-cols-2" : "grid-cols-1"}`}>
        {teams.map((team) => (
          <Column
            key={team.id}
            title={team.name || team.jerseyColor}
            color={team.jerseyColor || team.name}
            players={active.filter((player) => player.teamId === team.id)}
            highlightId={highlightId}
          />
        ))}
      </div>
      {loose.length > 0 ? (
        <div className="mt-2">
          <Column title={teams.length ? "No team yet" : "Everyone (no teams yet)"} color={null} players={loose} highlightId={highlightId} />
        </div>
      ) : null}
      <p className="mt-2 text-xs text-slate-500">G goalie · C team captain · grey = pending</p>
    </section>
  );
}
