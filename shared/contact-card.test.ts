import { describe, expect, it } from "vitest";
import {
  CONTACT_CARD_CONTENT_TYPE,
  CONTACT_CARD_FALLBACK_TEL,
  contactCardBody,
  contactCardResponse,
  contactCardTel,
} from "./contact-card";

function unfold(card: string): string[] {
  return card.replace(/\r\n[ \t]/g, "").trim().split("\r\n");
}

describe("contact card", () => {
  it("builds a vCard 3.0 for the toll-free number and embeds the logo", () => {
    const lines = unfold(contactCardBody("+18555507185"));
    expect(lines[0]).toBe("BEGIN:VCARD");
    expect(lines).toContain("VERSION:3.0");
    expect(lines).toContain("FN:Open Skate");
    expect(lines).toContain("ORG:Open Skate");
    expect(lines).toContain("TEL;TYPE=CELL:+18555507185");
    expect(lines).toContain("URL:https://openskate.org");
    expect(lines.at(-1)).toBe("END:VCARD");
    const photo = lines.find((line) => line.startsWith("PHOTO;"));
    expect(photo?.startsWith("PHOTO;ENCODING=b;TYPE=PNG:")).toBe(true);
    const bytes = Buffer.from(photo!.slice("PHOTO;ENCODING=b;TYPE=PNG:".length), "base64");
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(bytes.length).toBeLessThan(8_000);
  });

  it("uses TWILIO_FROM_NUMBER when set and the toll-free fallback otherwise", () => {
    expect(contactCardTel("+15551234567")).toBe("+15551234567");
    expect(contactCardTel("  +15551234567  ")).toBe("+15551234567");
    expect(contactCardTel("")).toBe(CONTACT_CARD_FALLBACK_TEL);
    expect(contactCardTel(null)).toBe(CONTACT_CARD_FALLBACK_TEL);
    expect(contactCardTel(undefined)).toBe("+18555507185");
    expect(unfold(contactCardBody("   ")).some((line) => line === "TEL;TYPE=CELL:+18555507185")).toBe(true);
  });

  it("serves the card as a vCard download", async () => {
    const response = contactCardResponse("+18555507185");
    expect(response.headers.get("Content-Type")).toBe(CONTACT_CARD_CONTENT_TYPE);
    expect(response.headers.get("Content-Type")).toBe("text/vcard");
    expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="contact.vcf"');
    const body = await response.text();
    expect(body).toContain("FN:Open Skate");
    expect(body).toContain("TEL;TYPE=CELL:+18555507185");
  });
});
