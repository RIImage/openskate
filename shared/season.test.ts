import { describe, expect, it } from "vitest";
import { chargeDecision } from "./charges";
import { paymentSettled, paymentStatusLabel, paymentSummary } from "./payments";
import { inviteReplyPatch } from "./sms";

describe("paid for season", () => {
  it("settles the skate with no charge, before and after it starts", () => {
    const base = { rosterStatus: "in" as const, paymentStatus: "season", paymentMethod: null, priceCents: 2000 };
    expect(chargeDecision({ ...base, skateStartsAt: "2030-01-01T00:00:00Z" })).toEqual({ action: "upsert", status: "waived", amountCents: 0, method: null });
    expect(chargeDecision({ ...base, skateStartsAt: "2020-01-01T00:00:00Z" })).toMatchObject({ amountCents: 0 });
  });

  it("is never reset to unpaid when the player texts IN", () => {
    expect(inviteReplyPatch({ paymentStatus: "season", paymentMethod: null }, 2000, "in").paymentStatus).toBe("season");
    expect(inviteReplyPatch({ paymentStatus: "pending", paymentMethod: "cash" }, 2000, "in").paymentStatus).toBe("unpaid");
  });

  it("counts as settled, not as money collected this skate", () => {
    expect(paymentSettled("season")).toBe(true);
    expect(paymentSettled("unpaid")).toBe(false);
    expect(paymentStatusLabel("season")).toBe("paid for season");
    const summary = paymentSummary(
      [
        { status: "in", paymentStatus: "season", paymentMethod: "cash" },
        { status: "in", paymentStatus: "paid", paymentMethod: "cash" },
        { status: "in", paymentStatus: "unpaid", paymentMethod: "cash" },
      ],
      2000,
    );
    expect(summary).toMatchObject({ paidCount: 1, seasonCount: 1, cashDue: 1, collectedCents: 2000 });
  });
});
