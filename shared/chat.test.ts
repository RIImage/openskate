import { describe, expect, it } from "vitest";
import {
  CHAT_BODY_MAX,
  chatAuthorTag,
  chatDisplayName,
  chatRateAllows,
  formatChatTime,
  isChatToken,
  isChatUuid,
  isMissingChatTable,
  normalizeChatBody,
} from "./chat";

describe("chatDisplayName", () => {
  it("uses the first name and last initial", () => {
    expect(chatDisplayName("Mike Richardson")).toBe("Mike R.");
    expect(chatDisplayName("Joe Morel")).toBe("Joe M.");
    expect(chatDisplayName("Joseph Morel", "Admin")).toBe("Joseph M.");
    expect(chatDisplayName("Dana Ricci", "Captain")).toBe("Dana R.");
    expect(chatDisplayName("  Taylor   Quinn ")).toBe("Taylor Q.");
    expect(chatDisplayName("Mary Ann Smith")).toBe("Mary S.");
    expect(chatDisplayName("José Muñoz")).toBe("José M.");
  });

  it("keeps a single first name and drops a trailing suffix", () => {
    expect(chatDisplayName("Madonna")).toBe("Madonna");
    expect(chatDisplayName("Dana", "Captain")).toBe("Dana");
    expect(chatDisplayName("Joe Morel Jr")).toBe("Joe M.");
    expect(chatDisplayName("Joe Morel Jr.")).toBe("Joe M.");
    expect(chatDisplayName("Mike R")).toBe("Mike R.");
  });

  it("never shows a blank, Anonymous, a phone, or an email", () => {
    expect(chatDisplayName("")).toBe("Skater");
    expect(chatDisplayName("   ")).toBe("Skater");
    expect(chatDisplayName(null)).toBe("Skater");
    expect(chatDisplayName("Anonymous")).toBe("Skater");
    expect(chatDisplayName("anonymous")).toBe("Skater");
    expect(chatDisplayName("(401) 555-1212")).toBe("Skater");
    expect(chatDisplayName("4015551212")).toBe("Skater");
    expect(chatDisplayName("mike@example.com")).toBe("Skater");
    expect(chatDisplayName("", "Admin")).toBe("Admin");
    expect(chatDisplayName("joseph.morel@openskate.demo", "Admin")).toBe("Admin");
  });

  it("keeps a lone initial on the fallback", () => {
    expect(chatDisplayName("M")).toBe("Skater M.");
    expect(chatDisplayName("M.")).toBe("Skater M.");
    expect(chatDisplayName("J", "Captain")).toBe("Captain J.");
  });

  it("is stable when applied to its own output", () => {
    for (const name of ["Mike Richardson", "Joe Morel", "Madonna", "", "M", "(401) 555-1212", "Joe Morel Jr"]) {
      const once = chatDisplayName(name);
      expect(chatDisplayName(once)).toBe(once);
      expect(once.toLowerCase().includes("anonymous")).toBe(false);
      expect(once.includes("@")).toBe(false);
    }
  });
});

describe("chat message rules", () => {
  it("tags captain and admin only", () => {
    expect(chatAuthorTag("captain")).toBe("Captain");
    expect(chatAuthorTag("admin")).toBe("Admin");
    expect(chatAuthorTag("player")).toBeNull();
  });

  it("trims the body and enforces 1000 characters", () => {
    expect(normalizeChatBody("  hello  ")).toEqual({ ok: true, body: "hello" });
    expect(normalizeChatBody("   ")).toEqual({ ok: false, error: "Write a message first." });
    expect(normalizeChatBody("x".repeat(CHAT_BODY_MAX + 1)).ok).toBe(false);
    expect(normalizeChatBody("x".repeat(CHAT_BODY_MAX))).toEqual({ ok: true, body: "x".repeat(CHAT_BODY_MAX) });
  });

  it("allows fewer than 8 recent messages", () => {
    expect(chatRateAllows(0)).toBe(true);
    expect(chatRateAllows(7)).toBe(true);
    expect(chatRateAllows(8)).toBe(false);
  });

  it("formats timestamps in Eastern time", () => {
    expect(formatChatTime("2026-01-16T01:42:00.000Z")).toBe("Jan 15, 8:42 PM ET");
  });

  it("recognizes a missing chat table and rejects junk ids", () => {
    expect(isMissingChatTable({ code: "PGRST205", message: "Could not find the table public.skate_messages in the schema cache" })).toBe(true);
    expect(isMissingChatTable({ code: "42P01", message: 'relation "skate_messages" does not exist' })).toBe(true);
    expect(isMissingChatTable({ code: "42501", message: "permission denied for table skate_messages" })).toBe(false);
    expect(isChatUuid("b1000002-0000-4000-8000-000000000002")).toBe(true);
    expect(isChatUuid("not-a-skate")).toBe(false);
    expect(isChatToken("cfm_taylor_sunday")).toBe(true);
    expect(isChatToken("cfm_d1000002-0000-4000-8000-000000000001")).toBe(true);
    expect(isChatToken("short")).toBe(false);
    expect(isChatToken("has space token")).toBe(false);
  });
});
