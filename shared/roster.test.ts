import { describe, expect, it } from "vitest";
import {
  applyPaymentPaid,
  assignmentChanged,
  canRequestSpot,
  defaultJersey,
  spotsRemaining,
  spotsTaken,
} from "./roster";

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

  it("notices team and jersey changes", () => {
    expect(
      assignmentChanged(
        { team: "light", jerseyColor: "White" },
        { team: "dark", jerseyColor: "Black" },
      ),
    ).toBe(true);
    expect(
      assignmentChanged({ team: "light", jerseyColor: "White" }, { team: "light", jerseyColor: "White" }),
    ).toBe(false);
    expect(defaultJersey("light")).toBe("White");
    expect(defaultJersey("dark")).toBe("Black");
  });
});
