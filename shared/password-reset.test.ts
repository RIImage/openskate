import { describe, expect, it } from "vitest";
import {
  RESET_CODE_MESSAGE,
  RESET_SENT_MESSAGE,
  adminSignInError,
  checkResetCode,
  confirmPasswordReset,
  hashResetCode,
  issueReset,
  requestPasswordReset,
  resetSendAllowed,
  resetSmsBody,
  type PasswordResetState,
  type ResetAccount,
} from "./password-reset";

const pepper = "test-pepper";
const now = new Date("2026-12-10T12:00:00.000Z");

const admin: ResetAccount = {
  id: "admin-1",
  role: "admin",
  email: "joseph.morel@openskate.demo",
  username: "joseph",
  phone: "+14015550199",
  active: true,
};

function memoryStore(initial: PasswordResetState | null = null) {
  let state = initial;
  const sent: string[] = [];
  return {
    sent,
    loadState: async () => state,
    saveState: async (_id: string, next: PasswordResetState | null) => {
      state = next;
    },
    send: async (_phone: string, body: string) => {
      sent.push(body);
      return { ok: true };
    },
    state: () => state,
  };
}

describe("adminSignInError", () => {
  it("separates a wrong password from a non-admin", () => {
    expect(adminSignInError(null)).toBe("Email or password is incorrect.");
    expect(adminSignInError({ role: "captain" })).toBe("That account is not an admin.");
    expect(adminSignInError({ role: "admin" })).toBeNull();
  });
});

describe("requestPasswordReset", () => {
  it("texts a code and stores only the hash", async () => {
    const store = memoryStore();
    await requestPasswordReset({
      identifier: " Joseph ",
      lookup: async () => admin,
      loadState: store.loadState,
      saveState: store.saveState,
      send: store.send,
      pepper,
      now,
      generateCode: () => "123456",
    });
    expect(store.sent).toEqual(["🏒 Open Skate: Your reset code is 123456. It expires in 10 minutes."]);
    expect(store.state()?.codeHash).toBe(hashResetCode("123456", pepper));
    expect(store.state()?.codeHash).not.toContain("123456");
    expect(resetSmsBody("123456")).not.toContain("password");
  });

  it("does not send or reveal missing, inactive, or phoneless accounts", async () => {
    const store = memoryStore();
    const lookup = async (key: string) => {
      if (key === "paused@example.com") return { ...admin, active: false };
      if (key === "nophone@example.com") return { ...admin, phone: null };
      return null;
    };
    for (const identifier of ["missing@example.com", "paused@example.com", "nophone@example.com"]) {
      await requestPasswordReset({
        identifier,
        lookup,
        loadState: store.loadState,
        saveState: store.saveState,
        send: store.send,
        pepper,
        now,
      });
    }
    expect(store.sent).toEqual([]);
    expect(store.state()).toBeNull();
    expect(RESET_SENT_MESSAGE).toBe("If that account has a phone on file, we texted a code.");
  });

  it("allows one text a minute and five an hour", async () => {
    const first = issueReset(null, "hash", now);
    expect(resetSendAllowed(first, new Date(now.getTime() + 30_000))).toBe(false);
    expect(resetSendAllowed(first, new Date(now.getTime() + 61_000))).toBe(true);
    let state: PasswordResetState | null = null;
    for (let index = 0; index < 5; index += 1) {
      const at = new Date(now.getTime() + index * 61_000);
      state = issueReset(state, "hash", at);
    }
    expect(resetSendAllowed(state, new Date(now.getTime() + 5 * 61_000))).toBe(false);
    expect(resetSendAllowed(state, new Date(now.getTime() + 60 * 60 * 1000 + 1000))).toBe(true);
  });

  it("does not keep a code when the text fails", async () => {
    const store = memoryStore();
    await requestPasswordReset({
      identifier: "joseph",
      lookup: async () => admin,
      loadState: store.loadState,
      saveState: store.saveState,
      send: async () => ({ ok: false }),
      pepper,
      now,
      generateCode: () => "123456",
    });
    expect(store.state()).toBeNull();
  });
});

describe("confirmPasswordReset", () => {
  it("rejects a short or mismatched password before checking the code", async () => {
    const store = memoryStore();
    const short = await confirmPasswordReset({
      identifier: "joseph",
      code: "123456",
      password: "short",
      confirm: "short",
      lookup: async () => admin,
      loadState: store.loadState,
      saveState: store.saveState,
      onAccept: async () => {},
      pepper,
      now,
    });
    expect(short).toEqual({ error: "Use at least 8 characters for the password." });
    const mismatch = await confirmPasswordReset({
      identifier: "joseph",
      code: "123456",
      password: "long-enough",
      confirm: "different",
      lookup: async () => admin,
      loadState: store.loadState,
      saveState: store.saveState,
      onAccept: async () => {},
      pepper,
      now,
    });
    expect(mismatch).toEqual({ error: "New password and confirmation do not match." });
  });

  it("locks the code after five wrong tries and accepts the right one", async () => {
    const state = issueReset(null, hashResetCode("123456", pepper), now);
    let saved: PasswordResetState | null = state;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const checked = checkResetCode(saved, "000000", pepper, now);
      expect(checked.ok).toBe(false);
      if (!checked.ok) saved = checked.next;
    }
    expect(saved?.attempts).toBe(4);
    const locked = checkResetCode(saved, "000000", pepper, now);
    expect(locked).toEqual({ ok: false, next: null });

    const accepted: string[] = [];
    const fresh = memoryStore(issueReset(null, hashResetCode("123456", pepper), now));
    const result = await confirmPasswordReset({
      identifier: "joseph",
      code: "123456",
      password: "new-password",
      confirm: "new-password",
      lookup: async () => admin,
      loadState: fresh.loadState,
      saveState: fresh.saveState,
      onAccept: async (_account, password) => {
        accepted.push(password);
      },
      pepper,
      now,
    });
    expect(result).toEqual({ ok: true, account: admin });
    expect(accepted).toEqual(["new-password"]);
    expect(fresh.state()).toBeNull();
  });

  it("uses the same message for a bad code and an unknown account", async () => {
    const store = memoryStore();
    const unknown = await confirmPasswordReset({
      identifier: "nobody",
      code: "123456",
      password: "new-password",
      confirm: "new-password",
      lookup: async () => null,
      loadState: store.loadState,
      saveState: store.saveState,
      onAccept: async () => {},
      pepper,
      now,
    });
    expect(unknown).toEqual({ error: RESET_CODE_MESSAGE });
    const expired = checkResetCode(
      { codeHash: hashResetCode("123456", pepper), expiresAt: new Date(now.getTime() - 1000).toISOString(), attempts: 0, sentAt: [] },
      "123456",
      pepper,
      now,
    );
    expect(expired.ok).toBe(false);
  });
});
