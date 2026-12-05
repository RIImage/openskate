import type { Contact, NotifyStatus } from "./types";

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

/** A player already texted for this skate is skipped until the captain chooses resend. */
export function shouldSendSkateInvite(input: { resend: boolean; alreadyTexted: boolean }): boolean {
  if (input.resend) return true;
  return !input.alreadyTexted;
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
