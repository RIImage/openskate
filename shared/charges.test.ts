import { describe, expect, it } from "vitest";
import {
  balanceInviteLine,
  chargeDecision,
  dueBreakdown,
  outstandingCents,
  paidClaimReply,
  paymentReminderText,
  remindedAgo,
  remindedWithin24h,
} from "./charges";
import { SMS_MAX, SMS_OPENER } from "./sms";

const future = "2026-12-01T01:00:00.000Z";
const past = "2026-10-01T01:00:00.000Z";
const now = new Date("2026-11-23T16:00:00.000Z");

describe("charge decision", () => {
  it("adds an unpaid charge when a priced player is in", () => {
    expect(
      chargeDecision({
        rosterStatus: "in",
        paymentStatus: "unpaid",
        paymentMethod: "cash",
        priceCents: 2000,
        skateStartsAt: future,
        now,
      }),
    ).toEqual({ action: "upsert", status: "unpaid", amountCents: 2000, method: "cash" });
  });

  it("settles a paid skate and waives a free one", () => {
    expect(
      chargeDecision({
        rosterStatus: "in",
        paymentStatus: "paid",
        paymentMethod: "app",
        priceCents: 2000,
        skateStartsAt: past,
        now,
      }).action,
    ).toBe("upsert");
    expect(
      chargeDecision({
        rosterStatus: "in",
        paymentStatus: "waived",
        paymentMethod: null,
        priceCents: 0,
        skateStartsAt: future,
        now,
      }),
    ).toMatchObject({ action: "upsert", status: "waived", amountCents: 0 });
  });

  it("voids an out before the skate and leaves a charge after it starts", () => {
    expect(
      chargeDecision({
        rosterStatus: "out",
        paymentStatus: "unpaid",
        paymentMethod: "cash",
        priceCents: 2000,
        skateStartsAt: future,
        now,
      }).action,
    ).toBe("void");
    expect(
      chargeDecision({
        rosterStatus: "out",
        paymentStatus: "unpaid",
        paymentMethod: "cash",
        priceCents: 2000,
        skateStartsAt: past,
        now,
      }).action,
    ).toBe("leave");
  });
});

describe("balances", () => {
  it("adds earlier unpaid to this skate without counting a settled skate", () => {
    expect(outstandingCents([2000, 1500, 0])).toBe(3500);
    expect(dueBreakdown({ priorUnpaidCents: 3000, thisSkateCents: 2000, thisSkateSettled: false })).toEqual({
      priorCents: 3000,
      thisCents: 2000,
      totalCents: 5000,
    });
    const settled = dueBreakdown({ priorUnpaidCents: 3000, thisSkateCents: 2000, thisSkateSettled: true });
    expect(settled.totalCents).toBe(3000);
    expect(balanceInviteLine(settled)).toContain("$30.00");
  });
});

describe("reminders", () => {
  it("warns inside 24 hours and phrases older reminders in days", () => {
    expect(remindedWithin24h("2026-11-23T10:00:00.000Z", now)).toBe(true);
    expect(remindedWithin24h("2026-11-20T16:00:00.000Z", now)).toBe(false);
    expect(remindedAgo("2026-11-21T16:00:00.000Z", now)).toBe("Reminded 2d ago");
    expect(remindedAgo(null)).toBeNull();
  });

  it("keeps a reminder under 320 characters and names the amount", () => {
    const text = paymentReminderText({
      owedCents: 5000,
      skates: [
        { label: "Thu Nov 5 Thayer", amountCents: 2000 },
        { label: "Sun Nov 1 West Warwick", amountCents: 3000 },
      ],
      instructions: "Venmo @DanaRicciHockey",
    });
    expect(text.startsWith(SMS_OPENER)).toBe(true);
    expect(text).toContain("$50.00");
    expect(text).toContain("Venmo @DanaRicciHockey");
    expect(text).toContain("cash");
    expect(text.length).toBeLessThanOrEqual(SMS_MAX);
    expect(paidClaimReply("Dana Ricci", 5000).startsWith(SMS_OPENER)).toBe(true);
    expect(paidClaimReply("Dana Ricci", 5000)).toContain("$50.00");
  });
});
