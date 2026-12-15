import { describe, expect, it } from "vitest";
import { applyPaymentPaid, assignmentChanged, assignmentFromTeam, assignmentLabel, canRequestSpot, captainRequestSubject, findSameSlot, goaliePriceLabel, goaliesNeeded, joinReuse, needGoalieLabel, priceForRole, publicSpotLine, roleSpotLine, skateIsListed, spotsRemaining, spotsTaken, whosInPlainText } from "./roster";

describe("roster spots", () => {
  const entries = [
    { status: "in" as const },
    { status: "pending" as const },
    { status: "out" as const },
  ];

  it("holds spots for in and pending, not out", () => {
    expect(spotsTaken(entries)).toBe(2);
    expect(spotsRemaining(10, entries)).toBe(8);
    expect(spotsRemaining(2, entries)).toBe(0);
  });

  it("blocks a request when the skate is full", () => {
    expect(canRequestSpot(2, entries)).toBe(false);
    expect(canRequestSpot(3, entries)).toBe(true);
  });

  it("keeps goalies out of the skater count", () => {
    const mixed = [
      { status: "in" as const, role: "skater" as const },
      { status: "pending" as const, role: "goalie" as const },
      { status: "out" as const, role: "goalie" as const },
    ];
    expect(spotsTaken(mixed, "skater")).toBe(1);
    expect(spotsTaken(mixed, "goalie")).toBe(1);
    expect(spotsRemaining(10, mixed, "goalie")).toBe(9);
    expect(publicSpotLine({ spotsRemaining: 4, goalieSpots: 2, goalieSpotsRemaining: 1 })).toBe("4 skater spots · 1 goalie spot");
    expect(publicSpotLine({ spotsRemaining: 3, goalieSpots: 0, goalieSpotsRemaining: 0 })).toBe("3 spots left");
    expect(roleSpotLine("goalie", 0)).toBe("You're the goalie. No charge.");
    expect(priceForRole({ priceCents: 2000, goaliePriceCents: 500, goaliePriceMode: "free" }, "goalie")).toBe(0);
    expect(priceForRole({ priceCents: 2000, goaliePriceCents: 0, goaliePriceMode: "same" }, "goalie")).toBe(2000);
    expect(priceForRole({ priceCents: 2000, goaliePriceCents: 500, goaliePriceMode: "custom" }, "goalie")).toBe(500);
    expect(goaliePriceLabel({ priceCents: 2000, goaliePriceCents: 0, goaliePriceMode: "same" })).toBe("$20.00 goalie");
    expect(goaliePriceLabel({ priceCents: 2000, goaliePriceCents: 0, goaliePriceMode: "free" })).toBe("Goalies free");
    expect(joinReuse("declined")).toBe("reopen");
    expect(joinReuse("pending")).toBe("refresh");
    expect(joinReuse("approved")).toBe("keep");
    expect(goaliesNeeded(2, 0)).toBe(2);
    expect(needGoalieLabel(1)).toBe("Need 1 goalie");
    expect(needGoalieLabel(2)).toBe("Need 2 goalies");
    expect(skateIsListed({ openToPublic: false, spotsRemaining: 4, openGoaliesToPublic: true, goalieSpotsRemaining: 1 }, "goalie")).toBe(true);
    expect(skateIsListed({ openToPublic: true, spotsRemaining: 0, openGoaliesToPublic: false, goalieSpotsRemaining: 2 }, "any")).toBe(false);
    expect(captainRequestSubject("goalie", "Casey Net", "Sun, Nov 1, 6:00 PM")).toBe("Goalie request: Casey Net for Sun, Nov 1, 6:00 PM");
    expect(captainRequestSubject("skater", "Matt", "Thu, Nov 5, 8:00 PM")).toBe("Skater request: Matt for Thu, Nov 5, 8:00 PM");
  });

  it("writes a plain who's-in list grouped by team", () => {
    const text = whosInPlainText({
      title: "Thursday B at Thayer",
      whenLabel: "Thursday, December 17 at 8:00 PM ET",
      rinkName: "Thayer Arena",
      teams: [
        { id: "white", label: "White" },
        { id: "dark", label: "Dark" },
      ],
      players: [
        { fullName: "Alex Costa", role: "skater", teamId: "dark" },
        { fullName: "Pat McKenna", role: "goalie", teamId: "white" },
        { fullName: "Erin Souza", role: "skater", teamId: "white" },
        { fullName: "Riley Duarte", role: "skater", teamId: null },
      ],
    });
    expect(text).toBe(
      [
        "Thursday B at Thayer",
        "Thursday, December 17 at 8:00 PM ET",
        "Thayer Arena",
        "",
        "White",
        "- Erin Souza",
        "- Pat McKenna (goalie)",
        "",
        "Dark",
        "- Alex Costa",
        "",
        "No team",
        "- Riley Duarte",
        "",
        "4 in · 1 goalie · 3 skaters",
      ].join("\n"),
    );
  });

  it("marks a paid guest in", () => {
    expect(applyPaymentPaid({ status: "pending" as const, paymentStatus: "unpaid" })).toEqual({
      status: "in",
      paymentStatus: "paid",
    });
  });

  it("treats a configured team as one assignment", () => {
    const white = { id: "team-white", name: "White", jerseyColor: "White" };
    const sharks = { id: "team-sharks", name: "Sharks", jerseyColor: "Teal" };
    expect(assignmentLabel(white)).toBe("White");
    expect(assignmentLabel(sharks)).toBe("Sharks · Teal");
    expect(assignmentFromTeam(white, true)).toEqual({
      teamId: "team-white",
      team: "light",
      jerseyColor: "White",
      isTeamCaptain: true,
    });
    expect(assignmentFromTeam(sharks, false).team).toBeNull();
    expect(assignmentFromTeam(null, true)).toEqual({
      teamId: null,
      team: null,
      jerseyColor: null,
      isTeamCaptain: false,
    });
    const assigned = assignmentFromTeam(white, false);
    expect(assignmentChanged(assigned, assignmentFromTeam(white, true))).toBe(true);
    expect(assignmentChanged(assigned, assigned)).toBe(false);
  });
});

describe("findSameSlot", () => {
  const base = { rinkId: "r1", startsAt: "2026-12-17T01:00:00.000Z", status: "scheduled" };
  it("finds a skate at the same rink and time, ignoring time-zone spelling", () => {
    const skates = [{ id: "a", ...base, startsAt: "2026-12-16T20:00:00-05:00" }];
    expect(findSameSlot(skates, base)?.id).toBe("a");
  });
  it("skips cancelled skates, other rinks, other times, and the ignored id", () => {
    const skates = [
      { id: "a", ...base, status: "cancelled" },
      { id: "b", ...base, rinkId: "r2" },
      { id: "c", ...base, startsAt: "2026-12-17T02:00:00.000Z" },
      { id: "d", ...base },
    ];
    expect(findSameSlot(skates, base, "d")).toBeNull();
  });
});
