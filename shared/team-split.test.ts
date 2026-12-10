import { describe, expect, it } from "vitest";
import { autoSplitTeams, type SplitPlayer } from "./team-split";

function lcg(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe("autoSplitTeams", () => {
  const teams = ["white", "dark"];

  it("spreads goalies one per team, then balances skaters", () => {
    const players: SplitPlayer[] = [
      { id: "g1", role: "goalie" },
      { id: "g2", role: "goalie" },
      { id: "s1", role: "skater" },
      { id: "s2", role: "skater" },
      { id: "s3", role: "skater" },
      { id: "s4", role: "skater" },
    ];
    const split = autoSplitTeams(players, teams, () => 0);
    expect(split.g1).not.toBe(split.g2);
    const white = Object.values(split).filter((team) => team === "white").length;
    const dark = Object.values(split).filter((team) => team === "dark").length;
    expect(white).toBe(3);
    expect(dark).toBe(3);
  });

  it("spreads skill levels across teams when players have a skill", () => {
    const players: SplitPlayer[] = [
      { id: "a1", role: "skater", skill: "A" },
      { id: "a2", role: "skater", skill: "A" },
      { id: "b1", role: "skater", skill: "B" },
      { id: "b2", role: "skater", skill: "B" },
    ];
    const split = autoSplitTeams(players, teams, () => 0);
    const skills = (team: string) =>
      players.filter((player) => split[player.id] === team).map((player) => player.skill).sort();
    expect(skills("white")).toEqual(["A", "B"]);
    expect(skills("dark")).toEqual(["A", "B"]);
  });

  it("shuffles players so two runs do not have to match", () => {
    const players: SplitPlayer[] = ["aaron", "mia", "noah", "zach"].map((id) => ({ id, role: "skater" as const }));
    const first = autoSplitTeams(players, teams, lcg(1));
    const second = autoSplitTeams(players, teams, lcg(99));
    expect(first).not.toEqual(second);
    for (const split of [first, second]) {
      const white = Object.values(split).filter((team) => team === "white").length;
      expect(white).toBe(2);
    }
  });

  it("leaves everyone unassigned when there is no team", () => {
    expect(autoSplitTeams([{ id: "a", role: "skater" }], [], () => 0)).toEqual({ a: null });
  });
});
