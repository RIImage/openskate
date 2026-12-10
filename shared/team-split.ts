import type { PlayerRole } from "./types";

export type SplitPlayer = {
  id: string;
  role: PlayerRole;
  /** Present only when this player has a skill of their own. The skate's level is not a player skill. */
  skill?: string | null;
};

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = copy[index];
    copy[index] = copy[swap] as T;
    copy[swap] = current as T;
  }
  return copy;
}

function fewest(teamIds: string[], score: (teamId: string) => number): string {
  let best = teamIds[0] as string;
  let bestScore = score(best);
  for (const teamId of teamIds.slice(1)) {
    const next = score(teamId);
    if (next < bestScore) {
      best = teamId;
      bestScore = next;
    }
  }
  return best;
}

function interleaveBySkill(players: SplitPlayer[], random: () => number): SplitPlayer[] {
  const groups = new Map<string, SplitPlayer[]>();
  for (const player of players) {
    const skill = player.skill?.trim() || "";
    const list = groups.get(skill) ?? [];
    list.push(player);
    groups.set(skill, list);
  }
  const buckets = shuffle([...groups.keys()], random).map((skill) => shuffle(groups.get(skill) ?? [], random));
  const ordered: SplitPlayer[] = [];
  let remaining = true;
  while (remaining) {
    remaining = false;
    for (const bucket of buckets) {
      const next = bucket.shift();
      if (!next) continue;
      ordered.push(next);
      remaining = true;
    }
  }
  return ordered;
}

/**
 * Assign players to teams. Goalies go one per team first. Skaters then fill the
 * smaller teams. When players have their own skill, those skills are spread too.
 * The shuffle is not alphabetical.
 */
export function autoSplitTeams(
  players: SplitPlayer[],
  teamIds: string[],
  random: () => number = Math.random,
): Record<string, string | null> {
  const assignments: Record<string, string | null> = {};
  for (const player of players) assignments[player.id] = null;
  if (!teamIds.length) return assignments;

  const counts = new Map(teamIds.map((id) => [id, { skaters: 0, goalies: 0, skills: new Map<string, number>() }]));
  for (const goalie of shuffle(players.filter((player) => player.role === "goalie"), random)) {
    const teamId = fewest(teamIds, (id) => counts.get(id)?.goalies ?? 0);
    assignments[goalie.id] = teamId;
    const row = counts.get(teamId);
    if (row) row.goalies += 1;
  }

  const skaters = players.filter((player) => player.role !== "goalie");
  const ordered = skaters.some((player) => player.skill?.trim()) ? interleaveBySkill(skaters, random) : shuffle(skaters, random);
  for (const skater of ordered) {
    const skill = skater.skill?.trim() || "";
    const teamId = fewest(teamIds, (id) => {
      const row = counts.get(id);
      if (!row) return 0;
      return row.skaters * 1000 + (skill ? (row.skills.get(skill) ?? 0) : 0);
    });
    assignments[skater.id] = teamId;
    const row = counts.get(teamId);
    if (!row) continue;
    row.skaters += 1;
    if (skill) row.skills.set(skill, (row.skills.get(skill) ?? 0) + 1);
  }
  return assignments;
}
