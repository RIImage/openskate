import type { NotifyStatus, PlayerRole } from "./types";

export const SMS_MAX = 320;

/** Collapse whitespace and keep the text under one SMS segment pair, preserving a link when present. */
export function fitSms(body: string, limit = SMS_MAX): string {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= limit) return text;
  const url = text.match(/https?:\/\/\S+/)?.[0];
  if (url && url.length < limit - 8) {
    const room = limit - url.length - 1;
    const head = text.replace(url, "").replace(/\s+/g, " ").trim();
    const clipped = head.length > room ? `${head.slice(0, Math.max(0, room - 1)).trimEnd()}…` : head;
    return `${clipped} ${url}`.trim();
  }
  return `${text.slice(0, Math.max(0, limit - 1)).trimEnd()}…`;
}

export function smsEnabled(env: {
  SMS_ENABLED?: string;
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_FROM_NUMBER?: string;
  [key: string]: string | undefined;
}): boolean {
  const flag = env.SMS_ENABLED?.trim().toLowerCase();
  if (flag === "0" || flag === "false" || flag === "off" || flag === "no") return false;
  if (flag === "1" || flag === "true" || flag === "on" || flag === "yes") return true;
  return Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER);
}

export function twilioReady(env: {
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_FROM_NUMBER?: string;
}): boolean {
  return Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER);
}

/**
 * SMS when it is on and the person has a phone.
 * Email only when there is no phone (or SMS is switched off, so existing mail still goes out).
 * An SMS opt-out never falls through to email.
 */
export function chooseChannel(input: {
  phone: string | null | undefined;
  email: string | null | undefined;
  smsEnabled: boolean;
  smsOptOut: boolean;
  emailOptOut: boolean;
}): { channel: "sms" | "email" } | { channel: "skip"; status: NotifyStatus; reason: string } {
  const phone = input.phone?.trim() || null;
  const email = input.email?.trim() || null;
  if (input.smsEnabled && phone) {
    if (input.smsOptOut) return { channel: "skip", status: "opted_out", reason: "Opted out of texts" };
    return { channel: "sms" };
  }
  if (!phone) {
    if (!email) return { channel: "skip", status: "skipped", reason: "No phone or email" };
    if (input.emailOptOut) return { channel: "skip", status: "opted_out", reason: "Unsubscribed" };
    return { channel: "email" };
  }
  if (email && !input.emailOptOut) return { channel: "email" };
  if (email && input.emailOptOut) return { channel: "skip", status: "opted_out", reason: "Unsubscribed" };
  return { channel: "skip", status: "skipped", reason: "SMS is off and there is no email" };
}

export type InboundIntent =
  | { kind: "opt_out" }
  | { kind: "opt_in" }
  | { kind: "help" }
  | { kind: "reply"; status: "in" | "out" }
  | { kind: "paid" }
  | { kind: "unknown" };

const OPT_OUT = new Set(["stop", "stopall", "unsubscribe", "cancel", "end", "quit"]);
const OPT_IN = new Set(["start", "unstop"]);
const HELP = new Set(["help", "info"]);
const IN_WORDS = new Set(["in", "yes", "1"]);
const OUT_WORDS = new Set(["out", "no", "2"]);
const PAID_WORDS = new Set(["paid"]);

/** First word of a text, case-insensitive. YES/NO and 1/2 count as in/out. START is opt-in, not yes. */
export function parseInboundBody(body: string): InboundIntent {
  const token = body.trim().toLowerCase().replace(/[.!,]+$/g, "").split(/\s+/)[0] ?? "";
  if (!token) return { kind: "unknown" };
  if (OPT_OUT.has(token)) return { kind: "opt_out" };
  if (OPT_IN.has(token)) return { kind: "opt_in" };
  if (HELP.has(token)) return { kind: "help" };
  if (IN_WORDS.has(token)) return { kind: "reply", status: "in" };
  if (OUT_WORDS.has(token)) return { kind: "reply", status: "out" };
  if (PAID_WORDS.has(token)) return { kind: "paid" };
  return { kind: "unknown" };
}

/** Exact line under the mobile field on a public spot request. */
export const SMS_SPOT_CONSENT =
  "By entering your mobile number you agree to receive texts from Open Skate about this skate (invites, confirmations, payment reminders). Msg & data rates may apply. Msg frequency varies. Reply STOP to opt out, HELP for help.";

/** Exact line on the captain contact form, next to the player's mobile number. */
export const SMS_CAPTAIN_ADD_CONSENT = "Only add numbers of players who agreed to get texts from you about skates.";

export const SMS_STOP = "Reply STOP to opt out.";

export const SMS_HELP =
  "Open Skate: pickup hockey skate texts. Contact rhodeislandimage@gmail.com. Reply STOP to opt out.";

/** Brand every text, and put the opt-out line on the first text a number receives. */
export function ensureSmsCompliance(body: string, options?: { includeStop?: boolean }): string {
  let text = body.replace(/\s+/g, " ").trim();
  if (!/open skate/i.test(text)) text = `Open Skate: ${text}`;
  const needStop = Boolean(options?.includeStop) && !/reply stop to opt out/i.test(text);
  if (!needStop) return fitSms(text);
  const withStop = `${text} ${SMS_STOP}`;
  if (withStop.length <= SMS_MAX) return withStop;
  const url = text.match(/https?:\/\/\S+/)?.[0];
  const reserved = SMS_STOP.length + 1 + (url ? url.length + 1 : 0);
  const budget = Math.max(0, SMS_MAX - reserved);
  let head = (url ? text.replace(url, "") : text).replace(/\s+/g, " ").trim();
  if (head.length > budget) head = `${head.slice(0, Math.max(0, budget - 1)).trimEnd()}…`;
  return [head, url, SMS_STOP].filter(Boolean).join(" ");
}

export function planInbound(
  intent: InboundIntent,
  invite: { whenShort: string; rinkName: string; confirmUrl: string; owesPaymentChoice: boolean } | null,
): { setOptOut: boolean | null; rosterStatus: "in" | "out" | null; claimPaid: boolean; reply: string } {
  if (intent.kind === "opt_out") {
    return {
      setOptOut: true,
      rosterStatus: null,
      claimPaid: false,
      reply: "You're opted out of Open Skate texts. Reply START to opt back in.",
    };
  }
  if (intent.kind === "opt_in") {
    return { setOptOut: false, rosterStatus: null, claimPaid: false, reply: "You're opted back in to Open Skate texts." };
  }
  if (intent.kind === "help") {
    return { setOptOut: null, rosterStatus: null, claimPaid: false, reply: SMS_HELP };
  }
  if (intent.kind === "paid") {
    return {
      setOptOut: null,
      rosterStatus: null,
      claimPaid: true,
      reply: "Got it. Your captain still confirms when the payment shows up.",
    };
  }
  if (intent.kind === "reply") {
    if (!invite) {
      return {
        setOptOut: null,
        rosterStatus: null,
        claimPaid: false,
        reply: "Open Skate couldn't find an open invite for this number. Use the link in your last text. Reply HELP for options.",
      };
    }
    return {
      setOptOut: null,
      rosterStatus: null,
      claimPaid: false,
      reply: fitSms(`Confirm in or out on your link: ${invite.confirmUrl}`),
    };
  }
  const link = invite ? ` ${invite.confirmUrl}` : "";
  return {
    setOptOut: null,
    rosterStatus: null,
    claimPaid: false,
    reply: fitSms(`Open Skate couldn't match that. Use your link.${link} Reply HELP for options.`),
  };
}

export function inviteSms(input: {
  whenShort: string;
  rinkName: string;
  teamLabel: string | null;
  roleLine: string | null;
  paymentLine: string | null;
  confirmUrl: string;
}): string {
  const team = input.teamLabel ? ` Team ${input.teamLabel}.` : "";
  const role = input.roleLine ? ` ${input.roleLine}` : "";
  const pay = input.paymentLine ? ` ${input.paymentLine}` : "";
  return fitSms(
    `Open Skate: you're on for ${input.whenShort} at ${input.rinkName}.${team}${role}${pay} Confirm: ${input.confirmUrl}`,
  );
}

/** Automatic notice when a captain or admin cancels a skate. */
export function cancellationSms(input: { whenShort: string; rinkName: string }): string {
  return fitSms(`Open Skate: ${input.whenShort} at ${input.rinkName} is cancelled.`);
}

/** Captain-typed blast. Empty input sends nothing. Longer text is clipped to one message. */
export const BLAST_MAX = 240;

export function blastText(body: string): string | null {
  const text = body.replace(/\s+/g, " ").trim();
  if (!text) return null;
  if (text.length <= BLAST_MAX) return text;
  return `${text.slice(0, BLAST_MAX - 1).trimEnd()}…`;
}

export function noticeSms(input: { detail: string; whenShort: string; rinkName: string; link?: string | null }): string {
  const link = input.link ? ` ${input.link}` : "";
  return fitSms(`Open Skate: ${input.detail} ${input.whenShort} at ${input.rinkName}.${link}`);
}

export function weeklySms(input: { groupName: string; lines: string[] }): string {
  return fitSms([`Open Skate: ${input.groupName} this week:`, ...input.lines, SMS_STOP].join(" "));
}

export function captainRequestSms(input: {
  role: PlayerRole;
  name: string;
  whenShort: string;
  title: string;
  reviewUrl: string;
}): string {
  const who = input.role === "goalie" ? "Goalie request" : "Skater request";
  return fitSms(`Open Skate: ${who}: ${input.name} for ${input.whenShort} (${input.title}). Review: ${input.reviewUrl}`);
}

export type SmsIndicator = "sent" | "delivered" | "failed" | "opted_out";

export function smsIndicator(input: { optedOut: boolean; status: string | null | undefined }): SmsIndicator | null {
  if (input.optedOut) return "opted_out";
  const status = input.status?.toLowerCase() ?? "";
  if (!status) return null;
  if (status === "delivered") return "delivered";
  if (status === "failed" || status === "undelivered") return "failed";
  if (status === "sent" || status === "queued" || status === "sending" || status === "accepted" || status === "mock_sent") {
    return "sent";
  }
  return null;
}

export function smsIndicatorLabel(status: SmsIndicator): string {
  if (status === "opted_out") return "opted out";
  if (status === "failed") return "text failed";
  if (status === "delivered") return "delivered";
  return "text sent";
}

/** Public URL Twilio signed. Production uses NEXT_PUBLIC_APP_URL so the proxy host does not break the check. */
export function twilioWebhookUrl(input: {
  configuredOrigin: string | null | undefined;
  requestUrl: string;
  forwardedProto: string | null;
  forwardedHost: string | null;
}): string {
  const request = new URL(input.requestUrl);
  const configured = input.configuredOrigin?.trim().replace(/\/$/, "") ?? "";
  const local = !configured || /localhost|127\.0\.0\.1/i.test(configured);
  if (!local) return `${configured}${request.pathname}${request.search}`;
  const proto = (input.forwardedProto ?? request.protocol.replace(":", "")).split(",")[0]!.trim();
  const host = (input.forwardedHost ?? request.host).split(",")[0]!.trim();
  return `${proto}://${host}${request.pathname}${request.search}`;
}

export function inviteReplyPatch(
  entry: { paymentStatus: "unpaid" | "pending" | "paid" | "refunded" | "waived"; paymentMethod: "cash" | "app" | null },
  priceCents: number,
  status: "in" | "out",
): { status: "in" | "out"; paymentStatus: typeof entry.paymentStatus; paymentMethod: "cash" | "app" | null } {
  if (status === "out") {
    return { status: "out", paymentStatus: entry.paymentStatus, paymentMethod: entry.paymentMethod };
  }
  if (priceCents <= 0) return { status: "in", paymentStatus: "waived", paymentMethod: null };
  return {
    status: "in",
    paymentStatus: entry.paymentStatus === "paid" ? "paid" : "unpaid",
    paymentMethod: entry.paymentMethod,
  };
}
