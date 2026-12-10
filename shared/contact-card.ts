import { CONTACT_CARD_PHOTO_PNG_BASE64 } from "./contact-card-photo";

/** Toll-free Twilio number used when TWILIO_FROM_NUMBER is unset. */
export const CONTACT_CARD_FALLBACK_TEL = "+18555507185";

export const CONTACT_CARD_CONTENT_TYPE = "text/vcard";

export function contactCardTel(raw?: string | null): string {
  const tel = raw?.trim();
  return tel || CONTACT_CARD_FALLBACK_TEL;
}

/** Fold a vCard 3.0 line at 75 octets. Continuations start with a space. */
function fold(line: string): string {
  if (line.length <= 75) return line;
  const parts = [line.slice(0, 75)];
  let rest = line.slice(75);
  while (rest.length > 0) {
    parts.push(` ${rest.slice(0, 74)}`);
    rest = rest.slice(74);
  }
  return parts.join("\r\n");
}

/** vCard 3.0 for the toll-free texting number, so phones can show the name Open Skate. */
export function contactCardBody(tel?: string | null): string {
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:Open Skate;;;;",
    "FN:Open Skate",
    "ORG:Open Skate",
    `TEL;TYPE=CELL:${contactCardTel(tel)}`,
    "URL:https://openskate.org",
    `PHOTO;ENCODING=b;TYPE=PNG:${CONTACT_CARD_PHOTO_PNG_BASE64}`,
    "END:VCARD",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

export function contactCardResponse(tel?: string | null): Response {
  return new Response(contactCardBody(tel), {
    status: 200,
    headers: {
      "Content-Type": CONTACT_CARD_CONTENT_TYPE,
      "Content-Disposition": 'attachment; filename="contact.vcf"',
      "Cache-Control": "no-store",
    },
  });
}
