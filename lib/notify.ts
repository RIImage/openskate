import "server-only";

import { Resend } from "resend";
import { emailFrom } from "@/lib/env";
import { getRepo } from "@/lib/repo";
import { shouldSendEmail, smsChannelStatus } from "@/shared/notify-rules";
import type { NotificationLog, NotifyChannel } from "@/shared/types";

export type Outbound = {
  template: string;
  channel?: NotifyChannel;
  toEmail?: string | null;
  toPhone?: string | null;
  emailOptOut?: boolean;
  subject: string;
  text: string;
  html: string;
  skateId?: string | null;
  rosterId?: string | null;
  contactId?: string | null;
  groupId?: string | null;
  metadata?: Record<string, string> | null;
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

/**
 * Channel-agnostic send. v1 delivers email through Resend.
 * SMS stays behind SMS_ENABLED and has no provider installed.
 * Push is a no-op hook for a future Expo app.
 */
export async function notify(message: Outbound): Promise<NotificationLog> {
  const repo = await getRepo();
  const channel = message.channel ?? "email";

  if (channel === "sms") {
    const mode = smsChannelStatus(process.env.SMS_ENABLED);
    return repo.logNotification({
      ...base(message, "sms"),
      recipient: message.toPhone ?? "",
      status: "skipped",
      provider: null,
      providerId: null,
      error: mode === "disabled" ? "SMS_ENABLED is not true" : "No SMS provider is installed in v1",
    });
  }

  if (channel === "push") {
    return repo.logNotification({
      ...base(message, "push"),
      recipient: message.toEmail ?? "",
      status: "skipped",
      provider: "expo",
      providerId: null,
      error: "Expo push is not wired in v1",
    });
  }

  const decision = shouldSendEmail({
    email: message.toEmail,
    emailOptOut: Boolean(message.emailOptOut),
  });
  if (!decision.send) {
    return repo.logNotification({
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
    return repo.logNotification({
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
      return repo.logNotification({
        ...base(message, "email"),
        recipient: message.toEmail ?? "",
        status: "failed",
        provider: "resend",
        providerId: null,
        error: result.error.message,
      });
    }
    return repo.logNotification({
      ...base(message, "email"),
      recipient: message.toEmail ?? "",
      status: "sent",
      provider: "resend",
      providerId: result.data?.id ?? null,
      error: null,
    });
  } catch (error) {
    return repo.logNotification({
      ...base(message, "email"),
      recipient: message.toEmail ?? "",
      status: "failed",
      provider: "resend",
      providerId: null,
      error: error instanceof Error ? error.message : "Email failed",
    });
  }
}

export async function notifyAll(messages: Outbound[]): Promise<NotificationLog[]> {
  const logs: NotificationLog[] = [];
  for (const message of messages) logs.push(await notify(message));
  return logs;
}
