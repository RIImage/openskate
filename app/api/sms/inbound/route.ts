import { handleInboundSms } from "@/lib/sms-inbound";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleInboundSms(request);
}
