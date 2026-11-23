import "server-only";

import { paidClaimReply, paidClaimText } from "@/shared/charges";
import { appUrl } from "@/lib/env";
import { notify } from "@/lib/notify";
import { getRepo, type Repo } from "@/lib/repo";
import { publicTwilioUrl, readTwilioForm, sendTwilioSms, twiml, validateTwilioRequest } from "@/lib/sms";
import { toE164 } from "@/shared/phone";
import { priceForRole } from "@/shared/roster";
import { ensureSmsCompliance, parseInboundBody, planInbound } from "@/shared/sms";
import { formatWhenShort } from "@/shared/time";
import type { SmsMessage } from "@/shared/types";

export async function handleInboundSms(request: Request): Promise<Response> {
  let params: Record<string, string>;
  try {
    params = await readTwilioForm(request);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const url = publicTwilioUrl(request);
  if (!validateTwilioRequest(url, params, request.headers.get("x-twilio-signature"))) {
    return new Response("Invalid signature", { status: 403 });
  }

  try {
    const from = toE164(params.From);
    const to = toE164(params.To);
    const body = params.Body ?? "";
    const sid = params.MessageSid || null;
    if (!from) return twiml("Open Skate couldn't read that number.");

    const repo = await getRepo();
    const logged = await repo.logSms({
      direction: "inbound",
      fromPhone: from,
      toPhone: to,
      body,
      twilioSid: sid,
      status: "received",
      skateId: null,
      rosterId: null,
      contactId: null,
      joinRequestId: null,
      error: null,
    });
    if (logged.duplicate) return twiml(null);

    const intent = parseInboundBody(body);
    if (intent.kind === "paid") {
      const claim = await repo.paidClaimByPhone(from);
      const reply = claim ? paidClaimReply(claim.captainName, claim.owedCents) : "Got it. Your captain still confirms when the payment shows up.";
      if (claim && claim.owedCents > 0) {
        const reviewUrl = `${await appUrl()}/app/balances`;
        await notify({
          template: "payment_claim",
          toEmail: claim.captainEmail,
          toPhone: claim.captainPhone,
          emailOptOut: claim.captainEmailOptOut,
          subject: `${claim.contactName} says they paid`,
          text: paidClaimText({ playerName: claim.contactName, owedCents: claim.owedCents, reviewUrl }),
          html: `<p>${paidClaimText({ playerName: claim.contactName, owedCents: claim.owedCents, reviewUrl })}</p>`,
          smsBody: paidClaimText({ playerName: claim.contactName, owedCents: claim.owedCents, reviewUrl }),
        });
      }
      const delivered = await recordReply(repo, from, to, reply, null);
      return delivered ? twiml(null) : twiml(reply);
    }
    const pending = intent.kind === "reply" || intent.kind === "unknown" ? await repo.latestPendingInvite(from) : null;
    const origin = await appUrl();
    const price = pending ? priceForRole(pending.skate, pending.roster.role) : 0;
    const plan = planInbound(
      intent,
      pending
        ? {
            whenShort: formatWhenShort(pending.skate.startsAt),
            rinkName: pending.rink.name,
            confirmUrl: `${origin}/confirm/${pending.roster.confirmToken}`,
            owesPaymentChoice: price > 0 && !pending.roster.paymentMethod,
          }
        : null,
    );

    if (plan.setOptOut !== null) await repo.setSmsOptOut(from, plan.setOptOut);
    if (plan.rosterStatus && pending) {
      try {
        await repo.applyInviteReply(pending.roster.id, plan.rosterStatus);
      } catch (error) {
        console.error(error);
        const reply = "Open Skate couldn't update that invite. Use the link in your last text.";
        await recordReply(repo, from, to, reply, pending);
        return twiml(reply);
      }
    }

    const deliveredByApi = await recordReply(repo, from, to, plan.reply, pending);
    return deliveredByApi ? twiml(null) : twiml(plan.reply);
  } catch (error) {
    console.error(error);
    return twiml("Open Skate hit a problem. Reply HELP, or use the link in your last text.");
  }
}

async function recordReply(
  repo: Repo,
  from: string,
  to: string | null,
  reply: string,
  pending: { skate: { id: string }; roster: { id: string; contactId: string | null } } | null,
): Promise<boolean> {
  let includeStop = true;
  try {
    includeStop = !(await repo.hasOutboundSms(from));
  } catch (error) {
    console.error(error);
  }
  const body = ensureSmsCompliance(reply, { includeStop });
  const sent = await sendTwilioSms(from, body);
  const entry: Omit<SmsMessage, "id" | "createdAt"> = {
    direction: "outbound",
    fromPhone: process.env.TWILIO_FROM_NUMBER ?? to,
    toPhone: from,
    body,
    twilioSid: sent.sid,
    status: sent.error ? "failed" : sent.mock ? "mock_sent" : "queued",
    skateId: pending?.skate.id ?? null,
    rosterId: pending?.roster.id ?? null,
    contactId: pending?.roster.contactId ?? null,
    joinRequestId: null,
    error: sent.error,
  };
  try {
    await repo.logSms(entry);
  } catch (error) {
    console.error(error);
  }
  return !sent.error && !sent.mock;
}

export async function handleSmsStatus(request: Request): Promise<Response> {
  let params: Record<string, string>;
  try {
    params = await readTwilioForm(request);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (!validateTwilioRequest(publicTwilioUrl(request), params, request.headers.get("x-twilio-signature"))) {
    return new Response("Invalid signature", { status: 403 });
  }
  const sid = params.MessageSid;
  const status = params.MessageStatus;
  if (sid && status) {
    const error = params.ErrorMessage || (params.ErrorCode ? `Twilio error ${params.ErrorCode}` : null);
    try {
      const repo = await getRepo();
      await repo.updateSmsStatus(sid, status, error || null);
    } catch (error) {
      console.error(error);
    }
  }
  return new Response(null, { status: 204 });
}
