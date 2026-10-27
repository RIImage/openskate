import { describe, expect, it } from "vitest";
import { applyPaymentPaid, assignmentChanged, canRequestSpot, normalizeAssignment, spotsRemaining, spotsTaken } from "./roster";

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

  it("keeps team, jersey, and team captain as separate facts", () => {
    const light = { team: "light" as const, jerseyColor: "Red", isTeamCaptain: false };
    expect(assignmentChanged(light, { team: "light", jerseyColor: "White", isTeamCaptain: true })).toBe(true);
    expect(assignmentChanged(light, light)).toBe(false);
    expect(normalizeAssignment({ team: "light", jerseyColor: "", isTeamCaptain: false })).toEqual({
      team: "light",
      jerseyColor: null,
      isTeamCaptain: false,
    });
    expect(normalizeAssignment({ team: null, jerseyColor: "Black", isTeamCaptain: true })).toEqual({
      team: null,
      jerseyColor: "Black",
      isTeamCaptain: false,
    });
  });
});
