import { handleSmsStatus } from "@/lib/sms-inbound";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleSmsStatus(request);
}
