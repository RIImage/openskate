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
  return contacts.filter((contact) => contact.isRegular && Boolean(contact.email) && !contact.emailOptOut);
}

export function summarizeDeliveries(
  logs: Array<{ status: NotifyStatus }>,
): string {
  const sent = logs.filter((log) => log.status === "sent" || log.status === "mock_sent").length;
  const opted = logs.filter((log) => log.status === "opted_out").length;
  const failed = logs.filter((log) => log.status === "failed").length;
  const skipped = logs.filter((log) => log.status === "skipped").length;
  const parts = [`Emailed ${sent}`];
  if (opted) parts.push(`${opted} opted out`);
  if (skipped) parts.push(`${skipped} skipped (no email)`);
  if (failed) parts.push(`${failed} failed`);
  return parts.join(" · ");
}

/** v1 does not send SMS. The flag stays off unless a future provider is wired. */
export function smsChannelStatus(flag: string | undefined): "disabled" | "unconfigured" {
  if (flag === "true") return "unconfigured";
  return "disabled";
}
