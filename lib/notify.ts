import "server-only";

import { Resend } from "resend";
import { emailFrom } from "@/lib/env";
import { getRepo } from "@/lib/repo";
import { sendTwilioSms } from "@/lib/sms";
import { maySendTemplate, shouldSendEmail } from "@/shared/notify-rules";
import { chooseChannel, ensureSmsCompliance, smsEnabled } from "@/shared/sms";
import { toE164 } from "@/shared/phone";
import { allowanceFrom, allowanceMonth, countsTowardAllowance, type Allowance } from "@/shared/sms-allowance";
import type { NotificationLog, NotifyChannel, SmsMessage } from "@/shared/types";

export type Outbound = {
  template: string;
  channel?: NotifyChannel;
  toEmail?: string | null;
  toPhone?: string | null;
  emailOptOut?: boolean;
  subject: string;
  text: string;
  html: string;
  /** Short plain text used when this message goes out as SMS. */
  smsBody?: string | null;
  /** Long captain blasts: keep line breaks and allow this many characters. */
  smsLong?: { limit: number } | null;
  skateId?: string | null;
  rosterId?: string | null;
  contactId?: string | null;
  joinRequestId?: string | null;
  groupId?: string | null;
  metadata?: Record<string, string> | null;
  /** Set by notifyAll for texts that count toward a captain's monthly allowance. Shared across one batch. */
  smsBudget?: { remaining: number } | null;
};

function base(message: Outbound, channel: NotifyChannel) {
  return {
    channel,
    template: message.template,
    subject: message.subject,
    skateId: message.skateId ?? null,
    rosterId: message.rosterId ?? null,
    contactId: message.contactId ?? null,
    groupId: message.groupId ?? null,
    metadata: message.metadata ?? null,
  };
}

function synthetic(message: Outbound, channel: NotifyChannel, status: NotificationLog["status"], error: string): NotificationLog {
  return {
    id: "unlogged",
    ...base(message, channel),
    recipient: message.toPhone || message.toEmail || "",
    status,
    provider: channel === "sms" ? "twilio" : "resend",
    providerId: null,
    error,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Texts when SMS is on and the person has a phone. Email is the fallback when there is no phone,
 * and also when SMS is switched off so a missing Twilio env does not drop mail.
 * Opted-out numbers are not emailed. Twilio errors are logged and never thrown.
 */
export async function notify(message: Outbound): Promise<NotificationLog> {
  let repo: Awaited<ReturnType<typeof getRepo>>;
  try {
    repo = await getRepo();
  } catch (error) {
    console.error(error);
    return synthetic(message, "email", "failed", error instanceof Error ? error.message : "Notify failed");
  }

  const log = async (entry: Omit<NotificationLog, "id" | "createdAt">) => {
    try {
      return await repo.logNotification(entry);
    } catch (error) {
      console.error(error);
      return synthetic(message, entry.channel, entry.status, entry.error ?? "Could not write the notification log");
    }
  };

  try {
    if (!maySendTemplate(message.template)) {
      const channel: NotifyChannel = message.toPhone ? "sms" : "email";
      return log({
        ...base(message, channel),
        recipient: (channel === "sms" ? message.toPhone : message.toEmail) ?? "",
        status: "skipped",
        provider: channel === "sms" ? "twilio" : "resend",
        providerId: null,
        error: "Not sent. Only an invite, a cancellation, a captain blast, or a notice to the captain goes out.",
      });
    }

    const phone = message.toPhone ? toE164(message.toPhone) : null;
    const smsOn = smsEnabled(process.env);
    let smsOptOut = false;
    if (smsOn && phone) {
      try {
        smsOptOut = await repo.isSmsOptedOut(phone);
      } catch (error) {
        const reason = error instanceof Error ? error.message : "Could not check SMS opt-out";
        return log({
          ...base(message, "sms"),
          recipient: phone,
          status: "failed",
          provider: "twilio",
          providerId: null,
          error: reason,
        });
      }
    }

    const decision = chooseChannel({
      phone,
      email: message.toEmail,
      smsEnabled: smsOn,
      smsOptOut,
      emailOptOut: Boolean(message.emailOptOut),
    });

    if (decision.channel === "skip") {
      const channel: NotifyChannel = smsOn && phone ? "sms" : "email";
      return log({
        ...base(message, channel),
        recipient: (channel === "sms" ? phone : message.toEmail) ?? "",
        status: decision.status,
        provider: channel === "sms" ? "twilio" : "resend",
        providerId: null,
        error: decision.reason,
      });
    }

    if (decision.channel === "sms" && phone) {
      if (message.smsBudget && message.smsBudget.remaining <= 0) {
        // Over the captain's monthly allowance: email instead when we can, otherwise record it as not sent.
        if (message.toEmail && !message.emailOptOut) return sendEmail(log, message);
        return log({
          ...base(message, "sms"),
          recipient: phone,
          status: "skipped",
          provider: "twilio",
          providerId: null,
          error: "Captain's monthly text limit reached",
        });
      }
      const sent = await sendSms(repo, log, message, phone);
      if (message.smsBudget && (sent.status === "sent" || sent.status === "mock_sent")) message.smsBudget.remaining -= 1;
      return sent;
    }

    return sendEmail(log, message);
  } catch (error) {
    console.error(error);
    return log({
      ...base(message, "sms"),
      recipient: message.toPhone || message.toEmail || "",
      status: "failed",
      provider: "twilio",
      providerId: null,
      error: error instanceof Error ? error.message : "Notify failed",
    });
  }
}

async function sendSms(
  repo: Awaited<ReturnType<typeof getRepo>>,
  log: (entry: Omit<NotificationLog, "id" | "createdAt">) => Promise<NotificationLog>,
  message: Outbound,
  phone: string,
): Promise<NotificationLog> {
  let includeStop = true;
  try {
    includeStop = !(await repo.hasOutboundSms(phone));
  } catch (error) {
    console.error(error);
  }
  const body = ensureSmsCompliance(message.smsBody || message.text || message.subject, {
    includeStop,
    keepLines: Boolean(message.smsLong),
    limit: message.smsLong?.limit,
  });
  const result = await sendTwilioSms(phone, body);
  const status = result.error ? "failed" : result.mock ? "mock_sent" : "sent";
  const sms: Omit<SmsMessage, "id" | "createdAt"> = {
    direction: "outbound",
    fromPhone: process.env.TWILIO_FROM_NUMBER ?? null,
    toPhone: phone,
    body,
    twilioSid: result.sid,
    status: result.error ? "failed" : result.mock ? "mock_sent" : "queued",
    skateId: message.skateId ?? null,
    rosterId: message.rosterId ?? null,
    contactId: message.contactId ?? null,
    joinRequestId: message.joinRequestId ?? null,
    error: result.error,
  };
  try {
    await repo.logSms(sms);
  } catch (error) {
    console.error(error);
  }
  return log({
    ...base(message, "sms"),
    recipient: phone,
    status,
    provider: "twilio",
    providerId: result.sid,
    error: result.error,
  });
}

async function sendEmail(
  log: (entry: Omit<NotificationLog, "id" | "createdAt">) => Promise<NotificationLog>,
  message: Outbound,
): Promise<NotificationLog> {
  const decision = shouldSendEmail({
    email: message.toEmail,
    emailOptOut: Boolean(message.emailOptOut),
  });
  if (!decision.send) {
    return log({
      ...base(message, "email"),
      recipient: message.toEmail ?? "",
      status: decision.status,
      provider: "resend",
      providerId: null,
      error: decision.reason ?? null,
    });
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    return log({
      ...base(message, "email"),
      recipient: message.toEmail ?? "",
      status: "mock_sent",
      provider: "resend",
      providerId: `mock_${crypto.randomUUID()}`,
      error: null,
    });
  }

  try {
    const resend = new Resend(key);
    const unsubscribeUrl = message.metadata?.unsubscribeUrl;
    const result = await resend.emails.send({
      from: emailFrom(),
      to: message.toEmail ?? "",
      subject: message.subject,
      html: message.html,
      text: message.text,
      headers: unsubscribeUrl ? { "List-Unsubscribe": `<${unsubscribeUrl}>` } : undefined,
    });
    if (result.error) {
      return log({
        ...base(message, "email"),
        recipient: message.toEmail ?? "",
        status: "failed",
        provider: "resend",
        providerId: null,
        error: result.error.message,
      });
    }
    return log({
      ...base(message, "email"),
      recipient: message.toEmail ?? "",
      status: "sent",
      provider: "resend",
      providerId: result.data?.id ?? null,
      error: null,
    });
  } catch (error) {
    return log({
      ...base(message, "email"),
      recipient: message.toEmail ?? "",
      status: "failed",
      provider: "resend",
      providerId: null,
      error: error instanceof Error ? error.message : "Email failed",
    });
  }
}

/**
 * Send a batch. With `captainId`, texts that count toward that captain's monthly allowance are
 * tagged with the captain and stop at the allowance (see shared/sms-allowance.ts).
 */
export async function notifyAll(messages: Outbound[], options: { captainId?: string | null } = {}): Promise<NotificationLog[]> {
  let budget: { remaining: number } | null = null;
  if (options.captainId && messages.some((message) => countsTowardAllowance(message.template))) {
    budget = { remaining: (await captainAllowance(options.captainId)).remaining };
  }
  const logs: NotificationLog[] = [];
  for (const message of messages) {
    const capped = Boolean(options.captainId) && countsTowardAllowance(message.template);
    logs.push(
      await notify(
        capped
          ? { ...message, smsBudget: budget, metadata: { ...(message.metadata ?? {}), captainId: options.captainId! } }
          : message,
      ),
    );
  }
  return logs;
}

/** This captain's texts used this month. Counting fails open to "nothing used" only if the log can't be read. */
export async function captainAllowance(captainId: string, now = new Date()): Promise<Allowance> {
  let used = 0;
  try {
    const repo = await getRepo();
    used = await repo.countCaptainSms(captainId, allowanceMonth(now).start.toISOString());
  } catch (error) {
    console.error(error);
  }
  return allowanceFrom(used, now);
}

/** How many texts a batch would send (people with a phone, while SMS is on). */
export function textsNeeded(messages: Outbound[]): number {
  if (!smsEnabled(process.env)) return 0;
  return messages.filter((message) => countsTowardAllowance(message.template) && message.toPhone && toE164(message.toPhone)).length;
}
