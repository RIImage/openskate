import "server-only";

import twilio from "twilio";
import { configuredPublicOrigin, webhookOrigin } from "@/lib/env";
import { gsmSafe, twilioReady, twilioWebhookUrl } from "@/shared/sms";

export function validateTwilioRequest(url: string, params: Record<string, string>, signature: string | null): boolean {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token || !signature) return false;
  try {
    return twilio.validateRequest(token, signature, url, params);
  } catch {
    return false;
  }
}

export function publicTwilioUrl(request: Request): string {
  return twilioWebhookUrl({
    configuredOrigin: configuredPublicOrigin(),
    requestUrl: request.url,
    forwardedProto: request.headers.get("x-forwarded-proto"),
    forwardedHost: request.headers.get("x-forwarded-host") ?? request.headers.get("host"),
  });
}

export async function readTwilioForm(request: Request): Promise<Record<string, string>> {
  const form = await request.formData();
  const params: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") params[key] = value;
  }
  return params;
}

export function twiml(message: string | null): Response {
  const inner = message ? `<Message>${escapeXml(gsmSafe(message))}</Message>` : "";
  const xml = `<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`;
  return new Response(xml, { status: 200, headers: { "Content-Type": "text/xml" } });
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
    return map[char] ?? char;
  });
}

/** Send one SMS. Never throws. Missing credentials return a mock id so local dev can log the attempt. */
export async function sendTwilioSms(to: string, rawBody: string): Promise<{ sid: string | null; error: string | null; mock: boolean }> {
  const body = gsmSafe(rawBody);
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!twilioReady({ TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM_NUMBER: from }) || !sid || !token || !from) {
    return { sid: `mock_${crypto.randomUUID()}`, error: null, mock: true };
  }
  try {
    const callbackOrigin = webhookOrigin();
    const statusCallback = callbackOrigin ? `${callbackOrigin}/api/sms/status` : undefined;
    const client = twilio(sid, token);
    const message = await client.messages.create({
      from,
      to,
      body,
      ...(statusCallback ? { statusCallback } : {}),
    });
    return { sid: message.sid ?? null, error: null, mock: false };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "SMS failed";
    return { sid: null, error: detail, mock: false };
  }
}
