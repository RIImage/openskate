import twilio from "twilio";
import { describe, expect, it } from "vitest";
import {
  BLAST_MAX,
  SMS_CAPTAIN_ADD_CONSENT,
  blastText,
  cancellationSms,
  SMS_HELP,
  SMS_MAX,
  SMS_SPOT_CONSENT,
  captainRequestSms,
  chooseChannel,
  ensureSmsCompliance,
  fitSms,
  inviteSms,
  parseInboundBody,
  planInbound,
  smsEnabled,
  smsIndicator,
  twilioWebhookUrl,
} from "./sms";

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

  it("points an IN or OUT text at the confirm link and does not change status", () => {
    const inn = planInbound({ kind: "reply", status: "in" }, invite);
    expect(inn.rosterStatus).toBeNull();
    expect(inn.reply).toContain(invite.confirmUrl);
    expect(inn.reply.toLowerCase()).not.toContain("you're in");
    expect(inn.reply.length).toBeLessThanOrEqual(SMS_MAX);

    const out = planInbound({ kind: "reply", status: "out" }, invite);
    expect(out.rosterStatus).toBeNull();
    expect(out.reply).toContain(invite.confirmUrl);

    const ambiguous = planInbound({ kind: "unknown" }, invite);
    expect(ambiguous.rosterStatus).toBeNull();
    expect(ambiguous.reply).toContain(invite.confirmUrl);
    expect(ambiguous.reply.toLowerCase()).toContain("link");
    expect(ambiguous.reply).not.toContain("Reply IN or OUT");

    const stopped = planInbound({ kind: "opt_out" }, invite);
    expect(stopped.setOptOut).toBe(true);
    expect(stopped.reply.toLowerCase()).toContain("opted out");

    const started = planInbound({ kind: "opt_in" }, null);
    expect(started.setOptOut).toBe(false);

    const help = planInbound({ kind: "help" }, null);
    expect(help.reply).toBe(SMS_HELP);
    expect(help.reply.length).toBeLessThanOrEqual(SMS_MAX);
  });

  it("keeps the confirm link when an old IN text still arrives", () => {
    const reply = planInbound({ kind: "reply", status: "in" }, { ...invite, owesPaymentChoice: true });
    expect(reply.rosterStatus).toBeNull();
    expect(reply.reply).toContain(invite.confirmUrl);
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
    expect(body).toContain("Thayer Arena");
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
    ).toBe("Open Skate: you're on for Thu, Nov 5, 8:00 PM at Levy Rink. Team White. Confirm: https://openskate.org/confirm/example");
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
    expect(goalie.startsWith("Open Skate: Goalie request:")).toBe(true);
    expect(skater.startsWith("Open Skate: Skater request:")).toBe(true);
    expect(goalie).toContain("Open Skate");
    expect(goalie.length).toBeLessThanOrEqual(SMS_MAX);
    expect(fitSms("short")).toBe("short");
  });

  it("names the rink in a cancellation text", () => {
    const text = cancellationSms({ whenShort: "Thu, Nov 5, 8:00 PM", rinkName: "Thayer Arena" });
    expect(text).toBe("Open Skate: Thu, Nov 5, 8:00 PM at Thayer Arena is cancelled.");
    expect(text.length).toBeLessThanOrEqual(SMS_MAX);
  });

  it("keeps a captain blast and drops an empty one", () => {
    expect(blastText("  Thursday skate is cancelled.  ")).toBe("Thursday skate is cancelled.");
    expect(blastText("   ")).toBeNull();
    const long = "Cancelled. ".repeat(40);
    const clipped = blastText(long);
    expect(clipped).not.toBeNull();
    expect(clipped!.length).toBeLessThanOrEqual(BLAST_MAX);
    expect(clipped!.endsWith("…")).toBe(true);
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
    expect(ensureSmsCompliance("Goalie request: Alex.")).toBe("Open Skate: Goalie request: Alex.");
    expect(ensureSmsCompliance("Open Skate: you're on.", { includeStop: true })).toBe(
      "Open Skate: you're on. Reply STOP to opt out.",
    );
    expect(ensureSmsCompliance("Open Skate: you're on. Reply STOP to opt out.", { includeStop: true })).toBe(
      "Open Skate: you're on. Reply STOP to opt out.",
    );
    const long = ensureSmsCompliance(`${"Payment details ".repeat(40)} https://open-skate.vercel.app/confirm/tok`, {
      includeStop: true,
    });
    expect(long).toContain("Open Skate");
    expect(long).toContain("https://open-skate.vercel.app/confirm/tok");
    expect(long).toContain("Reply STOP to opt out.");
    expect(long.length).toBeLessThanOrEqual(SMS_MAX);
    expect(SMS_HELP).toBe(
      "Open Skate: pickup hockey skate texts. Contact rhodeislandimage@gmail.com. Reply STOP to opt out.",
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
