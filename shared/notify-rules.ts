import { toE164 } from "./phone";
import type { Contact, NotifyStatus } from "./types";

/**
 * What may actually leave the app. A first invite and a captain blast go to players.
 * Join-request and payment-claim notices go to the captain. Everything else is dropped
 * before Twilio or Resend, including the email fallback.
 */
const SENDABLE_TEMPLATES = new Set([
  "skate_invite",
  "skate_blast",
  "join_received_captain",
  "payment_claim",
]);

export function maySendTemplate(template: string): boolean {
  return SENDABLE_TEMPLATES.has(template);
}

export function shouldSendEmail(input: {
  email: string | null | undefined;
  emailOptOut: boolean;
}): { send: boolean; status: NotifyStatus; reason?: string } {
  if (!input.email) return { send: false, status: "skipped", reason: "No email address" };
  if (input.emailOptOut) return { send: false, status: "opted_out", reason: "Unsubscribed" };
  return { send: true, status: "sent" };
}

export function weeklyReminderRecipients(
  contacts: Contact[],
  groupReminderEnabled: boolean,
): Contact[] {
  if (!groupReminderEnabled) return [];
  return contacts.filter((contact) => {
    if (!contact.isRegular) return false;
    if (contact.phone) return true;
    return Boolean(contact.email) && !contact.emailOptOut;
  });
}

/** A player already invited for this skate is skipped until the captain chooses resend. */
export function shouldSendSkateInvite(input: { resend: boolean; alreadyTexted: boolean }): boolean {
  if (input.resend) return true;
  return !input.alreadyTexted;
}

/** True when this person already got a successful invite for the same skate, by text or email. */
export function inviteAlreadySent(
  logs: Array<{ rosterId: string | null; contactId: string | null; recipient: string }>,
  target: { rosterId: string; contactId: string | null; phone: string | null; email: string | null },
): boolean {
  const phone = toE164(target.phone);
  const email = target.email?.trim().toLowerCase() || null;
  return logs.some((log) => {
    if (log.rosterId && log.rosterId === target.rosterId) return true;
    if (target.contactId && log.contactId && log.contactId === target.contactId) return true;
    const recipient = log.recipient.trim().toLowerCase();
    if (phone && recipient === phone) return true;
    if (email && recipient === email) return true;
    return false;
  });
}

export function summarizeDeliveries(
  logs: Array<{ status: NotifyStatus }>,
): string {
  const sent = logs.filter((log) => log.status === "sent" || log.status === "mock_sent").length;
  const opted = logs.filter((log) => log.status === "opted_out").length;
  const failed = logs.filter((log) => log.status === "failed").length;
  const skipped = logs.filter((log) => log.status === "skipped").length;
  const parts = [`Sent ${sent}`];
  if (opted) parts.push(`${opted} opted out`);
  if (skipped) parts.push(`${skipped} skipped`);
  if (failed) parts.push(`${failed} failed`);
  return parts.join(" · ");
}
