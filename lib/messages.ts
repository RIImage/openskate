import "server-only";

import { balanceInviteLine } from "@/shared/charges";
import { appUrl } from "@/lib/env";
import { getRepo } from "@/lib/repo";
import type { Outbound } from "@/lib/notify";
import type { Repo } from "@/lib/repo-types";
import { invitePaymentLines, resolvePaymentInstructions } from "@/shared/payments";
import { assignmentLabel, priceForRole, roleSpotLine } from "@/shared/roster";
import type { SkateTeam } from "@/shared/types";
import { BLAST_MAX, blastText, cancellationSms, inviteSms } from "@/shared/sms";
import { renderSkateInvite, renderStatusEmail } from "@/shared/templates";
import { formatWhen, formatWhenShort } from "@/shared/time";
import type { Rink, RosterEntry, Skate } from "@/shared/types";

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
    input.roster.paymentStatus === "season"
      ? ["You're paid for the season."]
      : input.roster.role === "goalie" && priceForRole(input.skate, "goalie") === 0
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

export async function cancelMessage(input: {
  name: string;
  email: string | null;
  phone: string | null;
  emailOptOut: boolean;
  unsubscribeToken: string;
  roster: RosterEntry;
  skate: Skate;
  rink: Rink;
  contactId?: string | null;
}): Promise<Outbound> {
  const { confirmUrl, unsubscribeUrl } = await urls(input.roster.confirmToken, input.unsubscribeToken);
  const whenShort = formatWhenShort(input.skate.startsAt);
  const detail = `${whenShort} at ${input.rink.name} is cancelled.`;
  const rendered = renderStatusEmail(
    {
      playerName: input.name,
      skateTitle: input.skate.title,
      whenLabel: formatWhen(input.skate.startsAt),
      rinkName: input.rink.name,
      rinkAddress: rinkLine(input.rink),
      detail,
      actionLabel: "Open your link",
      actionUrl: confirmUrl,
      unsubscribeUrl,
    },
    `Cancelled — ${input.rink.name}`,
  );
  return {
    template: "skate_cancelled",
    toEmail: input.email,
    toPhone: input.phone,
    emailOptOut: input.emailOptOut,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    smsBody: cancellationSms({ whenShort, rinkName: input.rink.name }),
    skateId: input.skate.id,
    rosterId: input.roster.id,
    contactId: input.contactId ?? input.roster.contactId,
    metadata: { unsubscribeUrl },
  };
}

export async function blastMessage(input: {
  name: string;
  email: string | null;
  phone: string | null;
  emailOptOut: boolean;
  unsubscribeToken: string;
  roster: RosterEntry;
  skate: Skate;
  rink: Rink;
  contactId?: string | null;
  body: string;
}): Promise<Outbound> {
  const text = blastText(input.body);
  if (!text) throw new Error("Write a message to text the roster.");
  const { confirmUrl, unsubscribeUrl } = await urls(input.roster.confirmToken, input.unsubscribeToken);
  const rendered = renderStatusEmail(
    {
      playerName: input.name,
      skateTitle: input.skate.title,
      whenLabel: formatWhen(input.skate.startsAt),
      rinkName: input.rink.name,
      rinkAddress: rinkLine(input.rink),
      detail: text,
      actionLabel: "Open your confirm link",
      actionUrl: confirmUrl,
      unsubscribeUrl,
    },
    `Message — ${input.rink.name}`,
  );
  return {
    template: "skate_blast",
    toEmail: input.email,
    toPhone: input.phone,
    emailOptOut: input.emailOptOut,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    smsBody: text,
    smsLong: { limit: BLAST_MAX + 40 },
    skateId: input.skate.id,
    rosterId: input.roster.id,
    contactId: input.contactId ?? input.roster.contactId,
    metadata: { unsubscribeUrl },
  };
}
