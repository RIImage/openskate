import { SUPPORT_EMAIL } from "./support";
import type { NotifyStatus, PlayerRole } from "./types";

/** Three dots, not "…": the single character is outside the cheap SMS alphabet. */
const ELLIPSIS = "...";

/** Characters we write ourselves that are outside the GSM-7 SMS alphabet, and their plain stand-ins. */
const GSM_SWAPS: Array<[RegExp, string]> = [
  [/[\u00b7\u2022]/g, "-"],
  [/\u2026/g, "..."],
  [/[\u2018\u2019\u201b\u2032]/g, "'"],
  [/[\u201c\u201d\u201f\u2033]/g, '"'],
  [/[\u2013\u2014\u2212]/g, "-"],
  [/\u00a0/g, " "],
];

/** Swap punctuation that would force a text into expensive Unicode. Leaves emoji people type alone. */
export function gsmSafe(body: string): string {
  return GSM_SWAPS.reduce((text, [pattern, plain]) => text.replace(pattern, plain), body);
}

// Basic GSM-7 alphabet plus the extension table (which counts double).
const GSM_BASIC = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXTENDED = "^{}\\[~]|€";

/** Two billed texts of plain GSM text (153 characters each once split). */
export const SMS_MAX = 306;

/** Collapse whitespace and keep the text under one SMS segment pair, preserving a link when present. */
export function fitSms(body: string, limit = SMS_MAX): string {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= limit) return text;
  const url = text.match(/https?:\/\/\S+/)?.[0];
  if (url && url.length < limit - 8) {
    const room = limit - url.length - 1;
    const head = text.replace(url, "").replace(/\s+/g, " ").trim();
    const clipped = head.length > room ? `${head.slice(0, Math.max(0, room - ELLIPSIS.length)).trimEnd()}${ELLIPSIS}` : head;
    return `${clipped} ${url}`.trim();
  }
  return `${text.slice(0, Math.max(0, limit - ELLIPSIS.length)).trimEnd()}${ELLIPSIS}`;
}

/**
 * Shorten a text but keep the listed pieces (confirm link, save-contact line, STOP).
 * Pieces are kept in the order given.
 */
export function fitSmsPreserving(body: string, preserve: string[], limit = SMS_MAX): string {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= limit) return text;
  const kept = preserve.filter((part) => part && text.includes(part));
  let head = text;
  for (const part of kept) head = head.replace(part, " ");
  head = head.replace(/\s+/g, " ").trim();
  const tail = kept.join(" ");
  const budget = Math.max(0, limit - (tail ? tail.length + 1 : 0));
  if (head.length > budget) head = `${head.slice(0, Math.max(0, budget - ELLIPSIS.length)).trimEnd()}${ELLIPSIS}`;
  return [head, tail].filter(Boolean).join(" ");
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

/**
 * Opener on every outbound text. Toll-free US SMS cannot set a sender name,
 * so the body has to say who it is. Change this in one place.
 */
/**
 * Plain-text brand. No emoji: one emoji switches a text to Unicode, which fits
 * 70 characters per billed text instead of 160 and roughly doubles the cost.
 */
export const SMS_OPENER = "Open Skate:";

/** Invite texts only. Players save the toll-free number as Open Skate. */
export const SMS_SAVE_CONTACT = "Save us: openskate.org/contact.vcf";

const BRAND_AT_START = /^(?:🏒\s*)?open skate\b/i;

/** True when the text already begins with the brand, with or without the hockey emoji. */
export function startsWithSmsBrand(body: string): boolean {
  return BRAND_AT_START.test(body.replace(/\s+/g, " ").trim());
}

/** Prefix the opener unless the text already starts with the brand. */
export function withSmsOpener(body: string): string {
  const text = body.replace(/\s+/g, " ").trim();
  if (!text) return SMS_OPENER;
  if (startsWithSmsBrand(text)) return text;
  return `${SMS_OPENER} ${text}`;
}

export const SMS_HELP = `${SMS_OPENER} Pickup hockey skate texts. Contact ${SUPPORT_EMAIL}. Reply STOP to opt out.`;

/** Brand every text, and put the opt-out line on the first text a number receives. */
export function ensureSmsCompliance(rawBody: string, options?: { includeStop?: boolean; keepLines?: boolean; limit?: number }): string {
  const body = gsmSafe(rawBody);
  if (options?.keepLines) {
    const tidy = tidyLines(body);
    const text = !tidy ? SMS_OPENER : startsWithSmsBrand(tidy) ? tidy : `${SMS_OPENER} ${tidy}`;
    const needStop = Boolean(options.includeStop) && !/reply stop to opt out/i.test(text);
    const tail = needStop ? `\n${SMS_STOP}` : "";
    const limit = options.limit ?? SMS_MAX;
    const room = limit - tail.length;
    const head = text.length > room ? `${text.slice(0, Math.max(0, room - ELLIPSIS.length)).trimEnd()}${ELLIPSIS}` : text;
    return `${head}${tail}`;
  }
  const text = withSmsOpener(body);
  const needStop = Boolean(options?.includeStop) && !/reply stop to opt out/i.test(text);
  const full = needStop ? `${text} ${SMS_STOP}` : text;
  const url = full.match(/https?:\/\/\S+/)?.[0] ?? "";
  const preserve = [url, full.includes(SMS_SAVE_CONTACT) ? SMS_SAVE_CONTACT : "", full.includes(SMS_STOP) ? SMS_STOP : ""].filter(Boolean);
  return fitSmsPreserving(full, preserve, options?.limit);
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
      reply: `${SMS_OPENER} You're opted out of Open Skate texts. Reply START to opt back in.`,
    };
  }
  if (intent.kind === "opt_in") {
    return {
      setOptOut: false,
      rosterStatus: null,
      claimPaid: false,
      reply: `${SMS_OPENER} You're opted back in to Open Skate texts.`,
    };
  }
  if (intent.kind === "help") {
    return { setOptOut: null, rosterStatus: null, claimPaid: false, reply: SMS_HELP };
  }
  if (intent.kind === "paid") {
    return {
      setOptOut: null,
      rosterStatus: null,
      claimPaid: true,
      reply: `${SMS_OPENER} Got it. Your captain still confirms when the payment shows up.`,
    };
  }
  if (intent.kind === "reply") {
    if (!invite) {
      return {
        setOptOut: null,
        rosterStatus: null,
        claimPaid: false,
        reply: fitSms(
          `${SMS_OPENER} Couldn't find an open invite for this number. Use the link in your last text. Reply HELP for options.`,
        ),
      };
    }
    return {
      setOptOut: null,
      rosterStatus: intent.status,
      claimPaid: false,
      reply: inviteReplySms({ status: intent.status, whenShort: invite.whenShort, rinkName: invite.rinkName }),
    };
  }
  const link = invite ? ` ${invite.confirmUrl}` : "";
  return {
    setOptOut: null,
    rosterStatus: null,
    claimPaid: false,
    reply: fitSms(`${SMS_OPENER} Couldn't match that. Use your link.${link} Reply HELP for options.`),
  };
}

/** Short branded reply after a text of IN or OUT actually updates the roster. */
export function inviteReplySms(input: { status: "in" | "out"; whenShort: string; rinkName: string }): string {
  const word = input.status === "in" ? "IN" : "OUT";
  const tail = input.status === "in" ? " See you there." : "";
  return fitSms(`${SMS_OPENER} You're ${word} for ${input.whenShort} at ${input.rinkName}.${tail}`);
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
  const text = `${SMS_OPENER} You're on the list for ${input.whenShort} at ${input.rinkName}.${team}${role}${pay} Confirm: ${input.confirmUrl} ${SMS_SAVE_CONTACT}`;
  return fitSmsPreserving(text, [input.confirmUrl, SMS_SAVE_CONTACT]);
}

/** Automatic notice when a captain or admin cancels a skate. */
export function cancellationSms(input: { whenShort: string; rinkName: string }): string {
  return fitSms(`${SMS_OPENER} ${input.whenShort} at ${input.rinkName} is cancelled.`);
}

/**
 * Captain-typed blast. Long enough for a pasted roster (Twilio joins long texts,
 * up to 1600 characters). Line breaks are kept so team lists read as lists.
 * Empty input sends nothing. Longer text is clipped.
 */
export const BLAST_MAX = 1000;

/** Tidy each line, keep at most one blank line in a row. */
export function tidyLines(body: string): string {
  return body
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t\f\v\u00a0]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function blastText(body: string): string | null {
  const text = tidyLines(gsmSafe(body));
  if (!text) return null;
  const branded = startsWithSmsBrand(text) ? text : `${SMS_OPENER} ${text}`;
  if (branded.length <= BLAST_MAX) return branded;
  return `${branded.slice(0, BLAST_MAX - ELLIPSIS.length).trimEnd()}${ELLIPSIS}`;
}

/**
 * Rough count of the texts a message is billed as. Plain GSM text fits 160
 * characters in one text and 153 per part; anything else (an emoji, say)
 * makes it Unicode: 70 in one, 67 per part.
 */
export function smsSegments(body: string): number {
  if (!body) return 0;
  let gsmUnits = 0;
  let unicode = false;
  for (const char of body) {
    if (GSM_BASIC.includes(char)) gsmUnits += 1;
    else if (GSM_EXTENDED.includes(char)) gsmUnits += 2;
    else {
      unicode = true;
      break;
    }
  }
  if (unicode) {
    const units = body.length;
    return units <= 70 ? 1 : Math.ceil(units / 67);
  }
  return gsmUnits <= 160 ? 1 : Math.ceil(gsmUnits / 153);
}

export function noticeSms(input: { detail: string; whenShort: string; rinkName: string; link?: string | null }): string {
  const link = input.link ? ` ${input.link}` : "";
  return fitSms(`${SMS_OPENER} ${input.detail} ${input.whenShort} at ${input.rinkName}.${link}`);
}

export function weeklySms(input: { groupName: string; lines: string[] }): string {
  return fitSms([`${SMS_OPENER} ${input.groupName} this week:`, ...input.lines, SMS_STOP].join(" "));
}

export function captainRequestSms(input: {
  role: PlayerRole;
  name: string;
  whenShort: string;
  title: string;
  reviewUrl: string;
}): string {
  const who = input.role === "goalie" ? "Goalie request" : "Skater request";
  return fitSms(`${SMS_OPENER} ${who}: ${input.name} for ${input.whenShort} (${input.title}). Review: ${input.reviewUrl}`);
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
  entry: { paymentStatus: "unpaid" | "pending" | "paid" | "refunded" | "waived" | "season"; paymentMethod: "cash" | "app" | null },
  priceCents: number,
  status: "in" | "out",
): { status: "in" | "out"; paymentStatus: typeof entry.paymentStatus; paymentMethod: "cash" | "app" | null } {
  if (status === "out") {
    return { status: "out", paymentStatus: entry.paymentStatus, paymentMethod: entry.paymentMethod };
  }
  if (priceCents <= 0) return { status: "in", paymentStatus: "waived", paymentMethod: null };
  return {
    status: "in",
    paymentStatus: entry.paymentStatus === "paid" || entry.paymentStatus === "season" ? entry.paymentStatus : "unpaid",
    paymentMethod: entry.paymentMethod,
  };
}
