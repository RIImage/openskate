import { describe, expect, it } from "vitest";
import { allowanceFrom, allowanceLine, allowanceMonth, batchBlockedReason, CAPTAIN_SMS_MONTHLY_LIMIT, countsTowardAllowance } from "./sms-allowance";

const now = new Date("2026-12-16T15:00:00.000Z");

describe("captain text allowance", () => {
  it("is 450 a month", () => {
    expect(CAPTAIN_SMS_MONTHLY_LIMIT).toBe(450);
    expect(allowanceFrom(67, now)).toEqual({ used: 67, limit: 450, remaining: 383, resetsLabel: "Jan 1" });
    expect(allowanceFrom(500, now).remaining).toBe(0);
    expect(allowanceLine(allowanceFrom(67, now))).toBe("Texts this month: 67 of 450. Resets Jan 1.");
  });

  it("counts captain sends, never alerts to the captain or automatic replies", () => {
    expect(["skate_invite", "skate_blast", "skate_cancelled"].every(countsTowardAllowance)).toBe(true);
    expect(["join_received_captain", "payment_claim", "confirm_in", "password_reset"].some(countsTowardAllowance)).toBe(false);
  });

  it("uses the Eastern calendar month", () => {
    // 11:30 PM Nov 30 Eastern is already Dec 1 in UTC, but still November here.
    const lateNov = allowanceMonth(new Date("2026-12-01T04:30:00.000Z"));
    expect(lateNov.start.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(lateNov.resetsLabel).toBe("Dec 1");
    expect(allowanceMonth(now).start.toISOString()).toBe("2026-12-01T05:00:00.000Z");
  });

  it("blocks a batch that would go over, with the numbers", () => {
    expect(batchBlockedReason(20, allowanceFrom(430, now))).toBeNull();
    expect(batchBlockedReason(21, allowanceFrom(430, now))).toBe(
      "Nothing was sent. This needs 21 texts. You have 20 of 450 left this month. The limit resets Jan 1.",
    );
    expect(batchBlockedReason(1, allowanceFrom(450, now))).toMatch(/You have no texts left/);
  });
});
