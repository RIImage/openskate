import twilio from "twilio";
import { describe, expect, it } from "vitest";
import {
  BLAST_MAX,
  SMS_CAPTAIN_ADD_CONSENT,
  blastText,
  cancellationSms,
  SMS_HELP,
  SMS_MAX,
  SMS_OPENER,
  SMS_SAVE_CONTACT,
  SMS_SPOT_CONSENT,
  captainRequestSms,
  chooseChannel,
  ensureSmsCompliance,
  gsmSafe,
  fitSms,
  inviteReplySms,
  inviteSms,
  parseInboundBody,
  planInbound,
  smsEnabled,
  smsSegments,
  SMS_STOP,
  smsIndicator,
  twilioWebhookUrl,
} from "./sms";
import { whosInPlainText } from "./roster";

const invite = {
  whenShort: "Thu, Nov 5, 8:00 PM",
  rinkName: "Thayer Arena",
  confirmUrl: "https://open-skate.vercel.app/confirm/cfm_matt",
  owesPaymentChoice: false,
};

describe("smsEnabled", () => {
  it("turns on when Twilio env is present and the flag is unset", () => {
    expect(
      smsEnabled({
        TWILIO_ACCOUNT_SID: "AC123",
        TWILIO_AUTH_TOKEN: "token",
        TWILIO_FROM_NUMBER: "+14015995221",
      }),
    ).toBe(true);
    expect(smsEnabled({})).toBe(false);
    expect(smsEnabled({ TWILIO_ACCOUNT_SID: "AC123" })).toBe(false);
  });

  it("lets an explicit flag win", () => {
    const twilioEnv = {
      TWILIO_ACCOUNT_SID: "AC123",
      TWILIO_AUTH_TOKEN: "token",
      TWILIO_FROM_NUMBER: "+14015995221",
    };
    expect(smsEnabled({ ...twilioEnv, SMS_ENABLED: "false" })).toBe(false);
    expect(smsEnabled({ SMS_ENABLED: "true" })).toBe(true);
    expect(smsEnabled({ SMS_ENABLED: "0" })).toBe(false);
  });
});

describe("chooseChannel", () => {
  it("texts a phone when SMS is on, and does not email an opt-out", () => {
    expect(
      chooseChannel({ phone: "+14015551234", email: "a@b.co", smsEnabled: true, smsOptOut: false, emailOptOut: false }).channel,
    ).toBe("sms");
    const opted = chooseChannel({
      phone: "+14015551234",
      email: "a@b.co",
      smsEnabled: true,
      smsOptOut: true,
      emailOptOut: false,
    });
    expect(opted.channel).toBe("skip");
    if (opted.channel === "skip") expect(opted.status).toBe("opted_out");
  });

  it("emails only when there is no phone, and keeps email when SMS is off", () => {
    expect(
      chooseChannel({ phone: null, email: "a@b.co", smsEnabled: true, smsOptOut: false, emailOptOut: false }).channel,
    ).toBe("email");
    expect(
      chooseChannel({ phone: "+14015551234", email: "a@b.co", smsEnabled: false, smsOptOut: false, emailOptOut: false }).channel,
    ).toBe("email");
    const missing = chooseChannel({ phone: null, email: null, smsEnabled: true, smsOptOut: false, emailOptOut: false });
    expect(missing.channel).toBe("skip");
  });
});

describe("inbound replies", () => {
  it("reads IN, OUT, YES, NO, 1, and 2", () => {
    expect(parseInboundBody(" in ")).toEqual({ kind: "reply", status: "in" });
    expect(parseInboundBody("YES")).toEqual({ kind: "reply", status: "in" });
    expect(parseInboundBody("1")).toEqual({ kind: "reply", status: "in" });
    expect(parseInboundBody("Out")).toEqual({ kind: "reply", status: "out" });
    expect(parseInboundBody("no")).toEqual({ kind: "reply", status: "out" });
    expect(parseInboundBody("2")).toEqual({ kind: "reply", status: "out" });
    expect(parseInboundBody("IN please")).toEqual({ kind: "reply", status: "in" });
  });

  it("handles STOP, START, and HELP before treating the text as an invite reply", () => {
    expect(parseInboundBody("STOP")).toEqual({ kind: "opt_out" });
    expect(parseInboundBody("unsubscribe")).toEqual({ kind: "opt_out" });
    expect(parseInboundBody("Start")).toEqual({ kind: "opt_in" });
    expect(parseInboundBody("HELP")).toEqual({ kind: "help" });
    expect(parseInboundBody("maybe thursday")).toEqual({ kind: "unknown" });
  });

  it("marks an IN or OUT text and confirms it in the brand voice", () => {
    const inn = planInbound({ kind: "reply", status: "in" }, invite);
    expect(inn.rosterStatus).toBe("in");
    expect(inn.reply).toBe(inviteReplySms({ status: "in", whenShort: invite.whenShort, rinkName: invite.rinkName }));
    expect(inn.reply.startsWith(SMS_OPENER)).toBe(true);
    expect(inn.reply).toContain("You're IN");
    expect(inn.reply).toContain("See you there.");
    expect(inn.reply).not.toContain(invite.confirmUrl);
    expect(inn.reply.length).toBeLessThanOrEqual(SMS_MAX);

    const out = planInbound({ kind: "reply", status: "out" }, invite);
    expect(out.rosterStatus).toBe("out");
    expect(out.reply).toContain("You're OUT");
    expect(out.reply).toContain(invite.rinkName);

    const missing = planInbound({ kind: "reply", status: "in" }, null);
    expect(missing.rosterStatus).toBeNull();
    expect(missing.reply).toContain("link");

    const ambiguous = planInbound({ kind: "unknown" }, invite);
    expect(ambiguous.rosterStatus).toBeNull();
    expect(ambiguous.reply).toContain(invite.confirmUrl);
    expect(ambiguous.reply.toLowerCase()).toContain("link");
    expect(ambiguous.reply).not.toContain("Reply IN or OUT");

    const stopped = planInbound({ kind: "opt_out" }, invite);
    expect(stopped.setOptOut).toBe(true);
    expect(stopped.reply.startsWith(SMS_OPENER)).toBe(true);
    expect(stopped.reply.toLowerCase()).toContain("opted out");
    expect(stopped.reply).toContain("Reply START");

    const started = planInbound({ kind: "opt_in" }, null);
    expect(started.setOptOut).toBe(false);

    const help = planInbound({ kind: "help" }, null);
    expect(help.reply).toBe(SMS_HELP);
    expect(help.reply.length).toBeLessThanOrEqual(SMS_MAX);
  });

  it("still marks IN when the player has not picked cash or Venmo yet", () => {
    const reply = planInbound({ kind: "reply", status: "in" }, { ...invite, owesPaymentChoice: true });
    expect(reply.rosterStatus).toBe("in");
    expect(reply.reply).toContain("You're IN");
    expect(reply.reply).not.toContain(invite.confirmUrl);
  });
});

describe("outbound texts", () => {
  it("keeps the confirm link and stays under 320 characters", () => {
    const body = inviteSms({
      whenShort: "Thu, Nov 5, 8:00 PM",
      rinkName: "Thayer Arena",
      teamLabel: "White",
      roleLine: "You're in net. Goalies skate free.",
      paymentLine: "Payment: App. ".padEnd(400, "Venmo instructions "),
      confirmUrl: "https://open-skate.vercel.app/confirm/cfm_matt",
    });
    expect(body.length).toBeLessThanOrEqual(SMS_MAX);
    expect(body).toContain("https://open-skate.vercel.app/confirm/cfm_matt");
    expect(body).toContain(SMS_SAVE_CONTACT);
    expect(body).toContain("Thayer Arena");
    expect(body.startsWith(SMS_OPENER)).toBe(true);
    expect(body).not.toContain("Reply IN or OUT");
    expect(
      inviteSms({
        whenShort: "Thu, Nov 5, 8:00 PM",
        rinkName: "Levy Rink",
        teamLabel: "White",
        roleLine: null,
        paymentLine: null,
        confirmUrl: "https://openskate.org/confirm/example",
      }),
    ).toBe(
      `${SMS_OPENER} You're on the list for Thu, Nov 5, 8:00 PM at Levy Rink. Team White. Confirm: https://openskate.org/confirm/example ${SMS_SAVE_CONTACT}`,
    );
  });

  it("distinguishes a goalie request from a skater request", () => {
    const goalie = captainRequestSms({
      role: "goalie",
      name: "Alex Costa",
      whenShort: "Thu, Nov 5, 8:00 PM",
      title: "Thursday B",
      reviewUrl: "https://open-skate.vercel.app/app/requests",
    });
    const skater = captainRequestSms({
      role: "skater",
      name: "Alex Costa",
      whenShort: "Thu, Nov 5, 8:00 PM",
      title: "Thursday B",
      reviewUrl: "https://open-skate.vercel.app/app/requests",
    });
    expect(goalie.startsWith(`${SMS_OPENER} Goalie request:`)).toBe(true);
    expect(skater.startsWith(`${SMS_OPENER} Skater request:`)).toBe(true);
    expect(goalie).toContain("Open Skate");
    expect(goalie.length).toBeLessThanOrEqual(SMS_MAX);
    expect(fitSms("short")).toBe("short");
  });

  it("names the rink in a cancellation text", () => {
    const text = cancellationSms({ whenShort: "Thu, Nov 5, 8:00 PM", rinkName: "Thayer Arena" });
    expect(text).toBe(`${SMS_OPENER} Thu, Nov 5, 8:00 PM at Thayer Arena is cancelled.`);
    expect(text.length).toBeLessThanOrEqual(SMS_MAX);
  });

  it("keeps a captain blast and drops an empty one", () => {
    expect(blastText("  Thursday skate is cancelled.  ")).toBe(`${SMS_OPENER} Thursday skate is cancelled.`);
    expect(blastText(`${SMS_OPENER} Ice moved to 9.`)).toBe(`${SMS_OPENER} Ice moved to 9.`);
    expect(blastText("Open Skate: Ice moved to 9.")).toBe("Open Skate: Ice moved to 9.");
    expect(blastText("  open skate: already branded")).toBe("open skate: already branded");
    expect(blastText("   ")).toBeNull();
    const long = "Cancelled. ".repeat(120);
    const clipped = blastText(long);
    expect(clipped).not.toBeNull();
    expect(clipped!.length).toBeLessThanOrEqual(BLAST_MAX);
    expect(clipped!.endsWith("...")).toBe(true);
  });
});

describe("long blasts", () => {
  const roster = "Thu Skate\nThayer Arena\n\nWhite · White\n- Ana Ruiz\n- Ben Cole (goalie)\n\n\n\nDark\n- Cal Diaz";

  it("fits a pasted roster and keeps its line breaks", () => {
    const text = blastText(roster)!;
    expect(text.startsWith(`${SMS_OPENER} Thu Skate\nThayer Arena\n\nWhite`)).toBe(true);
    expect(text).toContain("- Ana Ruiz\n- Ben Cole (goalie)\n\nDark");
    expect(text).not.toContain("\n\n\n");
    expect(BLAST_MAX).toBeGreaterThanOrEqual(1000);
  });

  it("sends a long blast with lines intact and the opt-out line last", () => {
    const body = blastText(roster)!;
    const sent = ensureSmsCompliance(body, { includeStop: true, keepLines: true, limit: BLAST_MAX + 40 });
    expect(sent).toBe(`${body}\n${SMS_STOP}`);
    const huge = ensureSmsCompliance(`${SMS_OPENER} ${"x".repeat(2000)}`, { includeStop: true, keepLines: true, limit: 500 });
    expect(huge.length).toBeLessThanOrEqual(500);
    expect(huge.endsWith(SMS_STOP)).toBe(true);
  });

  it("still squeezes normal texts onto one line", () => {
    expect(ensureSmsCompliance("a\n\nb")).toBe(`${SMS_OPENER} a b`);
  });

  it("estimates billed texts for plain and Unicode text", () => {
    expect(smsSegments("")).toBe(0);
    expect(smsSegments("x".repeat(160))).toBe(1);
    expect(smsSegments("x".repeat(161))).toBe(2);
    expect(smsSegments("x".repeat(306))).toBe(2);
    expect(smsSegments("x".repeat(307))).toBe(3);
    expect(smsSegments("[".repeat(80))).toBe(1);
    expect(smsSegments("[".repeat(81))).toBe(2);
    expect(smsSegments(`🏒${"x".repeat(68)}`)).toBe(1);
    expect(smsSegments(`🏒${"x".repeat(69)}`)).toBe(2);
  });

  it("keeps every text we write in the cheap alphabet", () => {
    expect(SMS_OPENER).toBe("Open Skate:");
    expect(gsmSafe("White · White … it’s “on” – go")).toBe(`White - White ... it's "on" - go`);
    const roster = whosInPlainText({
      title: "Thu Skate",
      whenLabel: "Thursday, December 17 at 8:30 PM ET",
      rinkName: "Thayer Arena",
      teams: [{ id: "t1", label: "White · White" }],
      players: [{ fullName: "Ana Ruiz", role: "skater", teamId: "t1" }],
    });
    const sent = ensureSmsCompliance(blastText(roster)!, { includeStop: true, keepLines: true, limit: BLAST_MAX + 40 });
    expect(smsSegments(sent)).toBe(1);
    expect(smsSegments(ensureSmsCompliance("x".repeat(400)))).toBe(2);
    expect(ensureSmsCompliance("x".repeat(400)).endsWith("...")).toBe(true);
  });

  it("still recognizes texts branded with the old emoji opener", () => {
    expect(blastText("🏒 Open Skate: Ice moved to 9.")).toBe("🏒 Open Skate: Ice moved to 9.");
  });
});

describe("sms consent copy", () => {
  it("keeps the spot-request and captain-add lines stable", () => {
    expect(SMS_SPOT_CONSENT).toBe(
      "By entering your mobile number you agree to receive texts from Open Skate about this skate (invites, confirmations, payment reminders). Msg & data rates may apply. Msg frequency varies. Reply STOP to opt out, HELP for help.",
    );
    expect(SMS_CAPTAIN_ADD_CONSENT).toBe("Only add numbers of players who agreed to get texts from you about skates.");
  });
});

describe("sms compliance", () => {
  it("brands every text and adds STOP only on the first one", () => {
    expect(ensureSmsCompliance("Goalie request: Alex.")).toBe(`${SMS_OPENER} Goalie request: Alex.`);
    expect(ensureSmsCompliance(`${SMS_OPENER} you're on.`, { includeStop: true })).toBe(
      `${SMS_OPENER} you're on. Reply STOP to opt out.`,
    );
    expect(ensureSmsCompliance("Open Skate: you're on. Reply STOP to opt out.", { includeStop: true })).toBe(
      "Open Skate: you're on. Reply STOP to opt out.",
    );
    expect(ensureSmsCompliance(`${SMS_OPENER} you're on. Reply STOP to opt out.`, { includeStop: true })).toBe(
      `${SMS_OPENER} you're on. Reply STOP to opt out.`,
    );
    const long = ensureSmsCompliance(`${"Payment details ".repeat(40)} https://open-skate.vercel.app/confirm/tok`, {
      includeStop: true,
    });
    expect(long.startsWith(SMS_OPENER)).toBe(true);
    expect(long).toContain("https://open-skate.vercel.app/confirm/tok");
    expect(long).toContain("Reply STOP to opt out.");
    expect(long.length).toBeLessThanOrEqual(SMS_MAX);
    const inviteWithStop = ensureSmsCompliance(
      `You're on the list. Confirm: https://openskate.org/confirm/example ${SMS_SAVE_CONTACT}`,
      { includeStop: true },
    );
    expect(inviteWithStop).toContain("https://openskate.org/confirm/example");
    expect(inviteWithStop).toContain(SMS_SAVE_CONTACT);
    expect(inviteWithStop.endsWith("Reply STOP to opt out.")).toBe(true);
    expect(SMS_HELP).toBe(
      `${SMS_OPENER} Pickup hockey skate texts. Contact rhodeislandimage@gmail.com. Reply STOP to opt out.`,
    );
  });
});

describe("roster indicator", () => {
  it("maps Twilio statuses and lets opt-out win", () => {
    expect(smsIndicator({ optedOut: false, status: "delivered" })).toBe("delivered");
    expect(smsIndicator({ optedOut: false, status: "sent" })).toBe("sent");
    expect(smsIndicator({ optedOut: false, status: "undelivered" })).toBe("failed");
    expect(smsIndicator({ optedOut: true, status: "delivered" })).toBe("opted_out");
    expect(smsIndicator({ optedOut: false, status: null })).toBeNull();
  });
});

describe("Twilio signature", () => {
  it("validates the official signature for the public webhook URL", () => {
    const token = "test-auth-token";
    const url = twilioWebhookUrl({
      configuredOrigin: "https://open-skate.vercel.app/",
      requestUrl: "http://internal.local/api/sms/inbound",
      forwardedProto: "http",
      forwardedHost: "internal.local",
    });
    expect(url).toBe("https://open-skate.vercel.app/api/sms/inbound");
    const params = { From: "+14015551234", To: "+14015995221", Body: "IN", MessageSid: "SM123" };
    const signature = twilio.getExpectedTwilioSignature(token, url, params);
    expect(twilio.validateRequest(token, signature, url, params)).toBe(true);
    expect(twilio.validateRequest(token, "not-a-signature", url, params)).toBe(false);
  });

  it("uses the forwarded host when the app URL is still local", () => {
    expect(
      twilioWebhookUrl({
        configuredOrigin: "http://127.0.0.1:43123",
        requestUrl: "http://127.0.0.1:43123/api/sms/status?x=1",
        forwardedProto: "https",
        forwardedHost: "example.ngrok.io",
      }),
    ).toBe("https://example.ngrok.io/api/sms/status?x=1");
  });
});
