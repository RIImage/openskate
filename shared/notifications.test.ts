import { describe, expect, it } from "vitest";
import { inviteAlreadySent, maySendTemplate, shouldSendSkateInvite, summarizeDeliveries, weeklyReminderRecipients, shouldSendEmail } from "./notify-rules";
import { renderSkateInvite, renderWeeklyReminder } from "./templates";
import type { Contact } from "./types";

const contact = (overrides: Partial<Contact>): Contact => ({
  id: "c1",
  captainId: "cap",
  groupId: "g1",
  fullName: "Matt Pelletier",
  email: "matt.pelletier@example.com",
  phone: "+14015550101",
  isRegular: true,
  isGoalie: false,
  emailOptOut: false,
  unsubscribeToken: "tok",
  createdAt: "2026-10-01T00:00:00.000Z",
  ...overrides,
});

describe("email rules", () => {
  it("skips a missing address and an opt-out", () => {
    expect(shouldSendEmail({ email: null, emailOptOut: false }).status).toBe("skipped");
    expect(shouldSendEmail({ email: "a@b.co", emailOptOut: true }).status).toBe("opted_out");
    expect(shouldSendEmail({ email: "a@b.co", emailOptOut: false }).send).toBe(true);
  });

  it("only reminds regulars when the group switch is on", () => {
    const contacts = [
      contact({}),
      contact({ id: "c2", isRegular: false, email: "skip@example.com" }),
      contact({ id: "c3", emailOptOut: true, email: "out@example.com", phone: "+14015550103" }),
      contact({ id: "c4", email: null, phone: null }),
      contact({ id: "c5", email: null, phone: "+14015550105", isRegular: true }),
    ];
    expect(weeklyReminderRecipients(contacts, true).map((row) => row.id)).toEqual(["c1", "c3", "c5"]);
    expect(weeklyReminderRecipients(contacts, false)).toEqual([]);
  });

  it("skips a player already texted for that skate unless the captain resends", () => {
    expect(shouldSendSkateInvite({ resend: false, alreadyTexted: true })).toBe(false);
    expect(shouldSendSkateInvite({ resend: false, alreadyTexted: false })).toBe(true);
    expect(shouldSendSkateInvite({ resend: true, alreadyTexted: true })).toBe(true);
  });

  it("sends only a first invite, a captain blast, and notices to the captain", () => {
    for (const template of ["skate_invite", "skate_blast", "join_received_captain", "payment_claim"]) {
      expect(maySendTemplate(template)).toBe(true);
    }
    for (const template of [
      "team_update",
      "weekly_reminder",
      "join_approved",
      "join_declined",
      "join_received",
      "payment_reminder",
      "payment_receipt",
    ]) {
      expect(maySendTemplate(template)).toBe(false);
    }
  });

  it("treats a prior text or email invite for the same person as already sent", () => {
    const logs = [
      { rosterId: "roster-old", contactId: "c1", recipient: "+14015550101" },
      { rosterId: "roster-email", contactId: null, recipient: "erin@example.com" },
    ];
    expect(
      inviteAlreadySent(logs, { rosterId: "roster-new", contactId: "c1", phone: "(401) 555-0101", email: null }),
    ).toBe(true);
    expect(
      inviteAlreadySent(logs, { rosterId: "roster-other", contactId: null, phone: null, email: "Erin@example.com" }),
    ).toBe(true);
    expect(
      inviteAlreadySent(logs, { rosterId: "roster-fresh", contactId: "c9", phone: "+14015550999", email: "new@example.com" }),
    ).toBe(false);
  });

  it("summarizes a send", () => {
    expect(
      summarizeDeliveries([
        { status: "mock_sent" },
        { status: "opted_out" },
        { status: "skipped" },
      ]),
    ).toBe("Sent 1 · 1 opted out · 1 skipped");
  });
});

describe("skate invite email", () => {
  const rendered = renderSkateInvite({
    playerName: "Matt Pelletier",
    skateTitle: "Thursday B at Thayer",
    whenLabel: "Thursday, Nov 5, 8:00 PM ET",
    whenShort: "Thu, Nov 5, 8:00 PM",
    rinkName: "Thayer Arena",
    rinkAddress: "975 Sandy Lane, Warwick, RI",
    teamLabel: "White",
    isTeamCaptain: false,
    roleLine: "You're in net. Goalies skate free.",
    inNet: true,
    paymentLines: ["Payment: Cash — pay at the rink."],
    confirmUrl: "https://open.skate/confirm/cfm_matt",
    unsubscribeUrl: "https://open.skate/unsubscribe/unsub_matt",
  });

  it("includes the skate, rink, team, and confirm link", () => {
    expect(rendered.subject).toContain("Thayer Arena");
    for (const part of [
      "Thursday, Nov 5, 8:00 PM ET",
      "Thayer Arena",
      "975 Sandy Lane, Warwick, RI",
      "White",
      "Payment: Cash — pay at the rink.",
      "https://open.skate/confirm/cfm_matt",
      "https://open.skate/unsubscribe/unsub_matt",
    ]) {
      expect(rendered.text).toContain(part);
      expect(rendered.html).toContain(part);
    }
    expect(rendered.subject.endsWith(": we need you in net")).toBe(true);
    expect(rendered.text).toContain("You're in net. Goalies skate free.");
    expect(rendered.html).toContain("You&#39;re in net. Goalies skate free.");
    expect(rendered.text).toContain("Team: White");
    expect(rendered.html).not.toContain("Jersey");
  });
});

describe("weekly reminder email", () => {
  it("lists each skate and its confirm link", () => {
    const rendered = renderWeeklyReminder({
      playerName: "Erin Souza",
      groupName: "Tuesday Regulars",
      skates: [
        {
          title: "Tuesday regulars",
          whenLabel: "Tuesday, Nov 3, 8:30 PM ET",
          rinkName: "Cranston Veterans Memorial Rink",
          rinkAddress: "900 Phenix Avenue, Cranston, RI",
          confirmUrl: "https://open.skate/confirm/cfm_erin",
        },
      ],
      unsubscribeUrl: "https://open.skate/unsubscribe/unsub_erin",
    });
    expect(rendered.text).toContain("Tuesday Regulars");
    expect(rendered.html).toContain("https://open.skate/confirm/cfm_erin");
    expect(rendered.html).toContain("900 Phenix Avenue, Cranston, RI");
  });
});
