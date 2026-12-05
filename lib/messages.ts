import "server-only";

import { balanceInviteLine } from "@/shared/charges";
import { appUrl } from "@/lib/env";
import { getRepo } from "@/lib/repo";
import type { Outbound } from "@/lib/notify";
import type { Repo } from "@/lib/repo-types";
import { invitePaymentLines, paymentMethodLabel, resolvePaymentInstructions } from "@/shared/payments";
import { assignmentLabel, priceForRole, roleSpotLine } from "@/shared/roster";
import type { SkateTeam } from "@/shared/types";
import { inviteSms, noticeSms, weeklySms } from "@/shared/sms";
import { renderSkateInvite, renderStatusEmail, renderWeeklyReminder, type WeeklyEmail } from "@/shared/templates";
import { formatUsd } from "@/shared/format";
import { formatWhen, formatWhenShort } from "@/shared/time";
import type { Contact, Rink, RosterEntry, Skate } from "@/shared/types";

export function rinkLine(rink: Pick<Rink, "address" | "city" | "region">): string {
  return `${rink.address}, ${rink.city}, ${rink.region}`;
}

export async function rosterTarget(repo: Repo, roster: RosterEntry) {
  const contact = roster.contactId ? await repo.getContact(roster.contactId) : null;
  const guest = roster.guestSkaterId ? await repo.getGuest(roster.guestSkaterId) : null;
  return {
    email: roster.email || contact?.email || guest?.email || null,
    phone: roster.phone || contact?.phone || guest?.phone || null,
    emailOptOut: Boolean(roster.emailOptOut || contact?.emailOptOut || guest?.emailOptOut),
    unsubscribeToken: contact?.unsubscribeToken || guest?.unsubscribeToken || roster.unsubscribeToken,
    name: roster.fullName,
    contactId: roster.contactId,
  };
}

async function urls(confirmToken: string | null, unsubscribeToken: string) {
  const origin = await appUrl();
  return {
    confirmUrl: confirmToken ? `${origin}/confirm/${confirmToken}` : null,
    unsubscribeUrl: `${origin}/unsubscribe/${unsubscribeToken}`,
  };
}

export async function inviteMessage(input: {
  name: string;
  email: string | null;
  phone: string | null;
  emailOptOut: boolean;
  unsubscribeToken: string;
  roster: RosterEntry;
  skate: Skate;
  rink: Rink;
  profileInstructions?: string | null;
  contactId?: string | null;
  teams: SkateTeam[];
}): Promise<Outbound> {
  const { confirmUrl, unsubscribeUrl } = await urls(input.roster.confirmToken, input.unsubscribeToken);
  const instructions = resolvePaymentInstructions(input.skate.paymentInstructions, input.profileInstructions);
  const paymentLines =
    input.roster.role === "goalie" && priceForRole(input.skate, "goalie") === 0
      ? []
      : invitePaymentLines(input.roster.paymentMethod, instructions);
  let balanceLine: string | null = null;
  try {
    const due = await (await getRepo()).dueForRoster(input.roster.id);
    balanceLine = balanceInviteLine(due);
  } catch (error) {
    console.error(error);
  }
  if (balanceLine) paymentLines.push(balanceLine);
  const roleLine =
    input.roster.role === "goalie"
      ? priceForRole(input.skate, "goalie") <= 0
        ? "You're in net. Goalies skate free."
        : "You're in net."
      : roleSpotLine(input.roster.role, priceForRole(input.skate, input.roster.role));
  const teamLabel = assignmentLabel(input.teams.find((team) => team.id === input.roster.teamId));
  const rendered = renderSkateInvite({
    playerName: input.name,
    skateTitle: input.skate.title,
    whenLabel: formatWhen(input.skate.startsAt),
    whenShort: formatWhenShort(input.skate.startsAt),
    rinkName: input.rink.name,
    rinkAddress: rinkLine(input.rink),
    teamLabel,
    isTeamCaptain: input.roster.isTeamCaptain,
    roleLine,
    inNet: input.roster.role === "goalie",
    paymentLines,
    confirmUrl: confirmUrl ?? "",
    unsubscribeUrl,
  });
  return {
    template: "skate_invite",
    toEmail: input.email,
    toPhone: input.phone,
    emailOptOut: input.emailOptOut,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    smsBody: inviteSms({
      whenShort: formatWhenShort(input.skate.startsAt),
      rinkName: input.rink.name,
      teamLabel,
      roleLine,
      paymentLine: [paymentLines[0], balanceLine].filter(Boolean).join(" ") || null,
      confirmUrl: confirmUrl ?? "",
    }),
    skateId: input.skate.id,
    rosterId: input.roster.id,
    contactId: input.contactId ?? input.roster.contactId,
    metadata: { unsubscribeUrl },
  };
}

export async function teamUpdateMessage(input: {
  name: string;
  email: string | null;
  phone: string | null;
  emailOptOut: boolean;
  unsubscribeToken: string;
  roster: RosterEntry;
  skate: Skate;
  rink: Rink;
  profileInstructions?: string | null;
  detail?: string;
  teams: SkateTeam[];
}): Promise<Outbound> {
  const { confirmUrl, unsubscribeUrl } = await urls(input.roster.confirmToken, input.unsubscribeToken);
  const team = assignmentLabel(input.teams.find((row) => row.id === input.roster.teamId)) ?? "not assigned";
  const captain = input.roster.isTeamCaptain ? " You're the team captain." : "";
  const instructions = resolvePaymentInstructions(input.skate.paymentInstructions, input.profileInstructions);
  const pay =
    input.roster.paymentMethod === "app"
      ? ` Payment: Venmo. ${instructions ?? "The captain hasn't posted a Venmo handle yet."}`
      : input.roster.paymentMethod
        ? ` Payment: ${paymentMethodLabel(input.roster.paymentMethod)}.`
        : "";
  const rendered = renderStatusEmail(
    {
      playerName: input.name,
      skateTitle: input.skate.title,
      whenLabel: formatWhen(input.skate.startsAt),
      rinkName: input.rink.name,
      rinkAddress: rinkLine(input.rink),
      detail: input.detail ?? `Your assignment changed. Team: ${team}.${captain}${pay}`,
      actionLabel: "Open your confirm link",
      actionUrl: confirmUrl,
      unsubscribeUrl,
    },
    `Team update — ${input.rink.name}`,
  );
  const detail = input.detail ?? `Your assignment changed. Team: ${team}.${captain}${pay}`;
  return {
    template: "team_update",
    toEmail: input.email,
    toPhone: input.phone,
    emailOptOut: input.emailOptOut,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    smsBody: noticeSms({
      detail,
      whenShort: formatWhenShort(input.skate.startsAt),
      rinkName: input.rink.name,
      link: confirmUrl,
    }),
    skateId: input.skate.id,
    rosterId: input.roster.id,
    contactId: input.roster.contactId,
    metadata: { unsubscribeUrl },
  };
}

export async function statusMessage(input: {
  template: string;
  subject: string;
  detail: string;
  name: string;
  email: string | null;
  phone?: string | null;
  emailOptOut: boolean;
  unsubscribeToken: string;
  skate: Skate;
  rink: Rink;
  actionLabel?: string | null;
  actionUrl?: string | null;
  rosterId?: string | null;
  contactId?: string | null;
}): Promise<Outbound> {
  const unsubscribeUrl = `${await appUrl()}/unsubscribe/${input.unsubscribeToken}`;
  const rendered = renderStatusEmail(
    {
      playerName: input.name,
      skateTitle: input.skate.title,
      whenLabel: formatWhen(input.skate.startsAt),
      rinkName: input.rink.name,
      rinkAddress: rinkLine(input.rink),
      detail: input.detail,
      actionLabel: input.actionLabel ?? null,
      actionUrl: input.actionUrl ?? null,
      unsubscribeUrl,
    },
    input.subject,
  );
  return {
    template: input.template,
    toEmail: input.email,
    toPhone: input.phone ?? null,
    emailOptOut: input.emailOptOut,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    smsBody: noticeSms({
      detail: input.detail,
      whenShort: formatWhenShort(input.skate.startsAt),
      rinkName: input.rink.name,
      link: input.actionUrl,
    }),
    skateId: input.skate.id,
    rosterId: input.rosterId ?? null,
    contactId: input.contactId ?? null,
    metadata: { unsubscribeUrl },
  };
}

export async function weeklyMessage(input: {
  contact: Contact;
  groupName: string;
  groupId: string;
  skates: WeeklyEmail["skates"];
  weekKey: string;
}): Promise<Outbound> {
  const unsubscribeUrl = `${await appUrl()}/unsubscribe/${input.contact.unsubscribeToken}`;
  const rendered = renderWeeklyReminder({
    playerName: input.contact.fullName,
    groupName: input.groupName,
    skates: input.skates,
    unsubscribeUrl,
  });
  return {
    template: "weekly_reminder",
    toEmail: input.contact.email,
    toPhone: input.contact.phone,
    emailOptOut: input.contact.emailOptOut,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    smsBody: weeklySms({
      groupName: input.groupName,
      lines: input.skates.map((skate) =>
        skate.confirmUrl ? `${skate.whenLabel} ${skate.rinkName} ${skate.confirmUrl}` : `${skate.whenLabel} ${skate.rinkName}`,
      ),
    }),
    contactId: input.contact.id,
    groupId: input.groupId,
    metadata: { unsubscribeUrl, weekKey: input.weekKey },
  };
}

export function receiptDetail(amountCents: number, title: string): string {
  return `Payment received: ${formatUsd(amountCents)} for ${title}. You're in.`;
}
