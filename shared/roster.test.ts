import { describe, expect, it } from "vitest";
import { applyPaymentPaid, assignmentChanged, assignmentFromTeam, assignmentLabel, canRequestSpot, spotsRemaining, spotsTaken } from "./roster";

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
