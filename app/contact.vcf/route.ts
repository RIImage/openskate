import { contactCardResponse } from "@/shared/contact-card";

export const dynamic = "force-dynamic";

export function GET() {
  return contactCardResponse(process.env.TWILIO_FROM_NUMBER);
}
