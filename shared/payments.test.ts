import { describe, expect, it } from "vitest";
import {
  displayVenmoNote,
  invitePaymentLines,
  parsePaymentMethod,
  paymentChoiceDetail,
  paymentSummary,
  resolvePaymentInstructions,
  venmoInstructions,
} from "./payments";

describe("payment choice", () => {
  it("accepts only cash or app", () => {
    expect(parsePaymentMethod("cash")).toBe("cash");
    expect(parsePaymentMethod("app")).toBe("app");
    expect(parsePaymentMethod("stripe")).toBeNull();
    expect(parsePaymentMethod("")).toBeNull();
  });

  it("uses the skate instructions before the captain profile", () => {
    expect(resolvePaymentInstructions("Venmo @skate", "Venmo @captain")).toBe("Venmo @skate");
    expect(resolvePaymentInstructions("  ", "Venmo @captain")).toBe("Venmo @captain");
    expect(resolvePaymentInstructions(null, "  ")).toBeNull();
    expect(resolvePaymentInstructions("PayPal.me/old", "Venmo @captain")).toBe("Venmo @captain");
    expect(venmoInstructions("Venmo @Dana\nPayPal.me/dana — put your name in the note.")).toBe("Venmo @Dana");
    expect(venmoInstructions("This skate: Venmo @ThayerThursday. Apple Cash 401-555-0100.")).toBe(
      "This skate: Venmo @ThayerThursday",
    );
    expect(venmoInstructions("PayPal.me/only")).toBeNull();
    expect(displayVenmoNote("Venmo @ThayerThursday")).toBe("@ThayerThursday");
    expect(displayVenmoNote("@DanaRicciHockey")).toBe("@DanaRicciHockey");
  });

  it("counts paid, cash due, and app due without treating waived as collected", () => {
    const summary = paymentSummary(
      [
        { status: "in", paymentStatus: "paid", paymentMethod: "app", amountCents: 1000 },
        { status: "in", paymentStatus: "unpaid", paymentMethod: "cash" },
        { status: "pending", paymentStatus: "unpaid", paymentMethod: "app" },
        { status: "in", paymentStatus: "waived", paymentMethod: "cash" },
        { status: "out", paymentStatus: "unpaid", paymentMethod: "cash" },
      ],
      2000,
    );
    expect(summary).toEqual({ paidCount: 1, seasonCount: 0, cashDue: 1, appDue: 1, collectedCents: 1000 });
  });

  it("tells app payers the instructions and cash payers to bring cash", () => {
    expect(paymentChoiceDetail("cash", "Venmo @x")).toContain("cash at the rink");
    expect(paymentChoiceDetail("app", "Venmo @x")).toContain("Venmo @x");
    expect(invitePaymentLines(null, "Venmo @x").join("\n")).toContain("Venmo the captain the night of");
    expect(paymentChoiceDetail("app", "Venmo @x")).toContain("night of the skate");
    expect(invitePaymentLines("cash", "Venmo @x").join("\n")).not.toContain("Venmo @x");
    expect(invitePaymentLines("app", "Venmo @x").join("\n")).toContain("Venmo @x");
  });
});
