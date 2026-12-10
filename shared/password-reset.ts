import { createHmac, randomInt, timingSafeEqual } from "crypto";
import { SMS_OPENER } from "./sms";

export const RESET_CODE_TTL_MS = 10 * 60 * 1000;
export const RESET_MAX_ATTEMPTS = 5;
export const RESET_MIN_GAP_MS = 60 * 1000;
export const RESET_MAX_PER_HOUR = 5;
export const RESET_SENT_MESSAGE = "If that account has a phone on file, we texted a code.";
export const RESET_CODE_MESSAGE = "That code is not right, or it expired.";

export type PasswordResetState = {
  codeHash: string;
  expiresAt: string;
  attempts: number;
  sentAt: string[];
};

export type ResetAccount = {
  id: string;
  role: "admin" | "captain";
  email: string;
  username: string | null;
  phone: string | null;
  active: boolean;
};

export function resetSmsBody(code: string): string {
  return `${SMS_OPENER} Your reset code is ${code}. It expires in 10 minutes.`;
}

export function generateResetCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashResetCode(code: string, pepper: string): string {
  return createHmac("sha256", pepper).update(code).digest("hex");
}

export function adminSignInError(profile: { role: string } | null): string | null {
  if (!profile) return "Email or password is incorrect.";
  if (profile.role !== "admin") return "That account is not an admin.";
  return null;
}

export function readResetState(value: unknown): PasswordResetState | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<PasswordResetState>;
  if (typeof row.codeHash !== "string" || typeof row.expiresAt !== "string" || typeof row.attempts !== "number") return null;
  const sentAt = Array.isArray(row.sentAt) ? row.sentAt.filter((item): item is string => typeof item === "string") : [];
  return { codeHash: row.codeHash, expiresAt: row.expiresAt, attempts: row.attempts, sentAt };
}

function recentSends(state: PasswordResetState | null, now: Date): number[] {
  if (!state) return [];
  return state.sentAt
    .map((stamp) => new Date(stamp).getTime())
    .filter((time) => Number.isFinite(time) && now.getTime() - time < 60 * 60 * 1000);
}

export function resetSendAllowed(state: PasswordResetState | null, now: Date): boolean {
  const recent = recentSends(state, now);
  if (recent.length >= RESET_MAX_PER_HOUR) return false;
  const last = recent.reduce((latest, time) => Math.max(latest, time), 0);
  if (last && now.getTime() - last < RESET_MIN_GAP_MS) return false;
  return true;
}

export function issueReset(previous: PasswordResetState | null, codeHash: string, now: Date): PasswordResetState {
  const sentAt = recentSends(previous, now).map((time) => new Date(time).toISOString());
  sentAt.push(now.toISOString());
  return {
    codeHash,
    expiresAt: new Date(now.getTime() + RESET_CODE_TTL_MS).toISOString(),
    attempts: 0,
    sentAt,
  };
}

export type ResetCheck =
  | { ok: true }
  | { ok: false; next: PasswordResetState | null };

export function checkResetCode(state: PasswordResetState | null, code: string, pepper: string, now: Date): ResetCheck {
  if (!state) return { ok: false, next: null };
  if (new Date(state.expiresAt).getTime() <= now.getTime()) return { ok: false, next: null };
  if (state.attempts >= RESET_MAX_ATTEMPTS) return { ok: false, next: null };
  const normalized = code.trim();
  const presented = /^\d{6}$/.test(normalized) ? hashResetCode(normalized, pepper) : "";
  const actual = Buffer.from(presented, "hex");
  const expected = Buffer.from(state.codeHash, "hex");
  const match = actual.length === expected.length && actual.length > 0 && timingSafeEqual(actual, expected);
  if (!match) {
    const attempts = state.attempts + 1;
    if (attempts >= RESET_MAX_ATTEMPTS) return { ok: false, next: null };
    return { ok: false, next: { ...state, attempts } };
  }
  return { ok: true };
}

export async function requestPasswordReset(input: {
  identifier: string;
  lookup: (identifier: string) => Promise<ResetAccount | null>;
  loadState: (userId: string) => Promise<PasswordResetState | null>;
  saveState: (userId: string, state: PasswordResetState | null) => Promise<void>;
  send: (phone: string, body: string) => Promise<{ ok: boolean }>;
  pepper: string;
  now?: Date;
  generateCode?: () => string;
}): Promise<void> {
  const key = input.identifier.trim().toLowerCase();
  if (!key || key.length > 200 || /[%_]/.test(key)) return;
  const account = await input.lookup(key);
  if (!account?.active || !account.phone?.trim()) return;
  const now = input.now ?? new Date();
  const current = await input.loadState(account.id);
  if (!resetSendAllowed(current, now)) return;
  const code = (input.generateCode ?? generateResetCode)();
  const next = issueReset(current, hashResetCode(code, input.pepper), now);
  await input.saveState(account.id, next);
  const sent = await input.send(account.phone.trim(), resetSmsBody(code));
  if (!sent.ok) await input.saveState(account.id, current);
}

export async function confirmPasswordReset(input: {
  identifier: string;
  code: string;
  password: string;
  confirm: string;
  lookup: (identifier: string) => Promise<ResetAccount | null>;
  loadState: (userId: string) => Promise<PasswordResetState | null>;
  saveState: (userId: string, state: PasswordResetState | null) => Promise<void>;
  onAccept: (account: ResetAccount, password: string) => Promise<void>;
  pepper: string;
  now?: Date;
}): Promise<{ error: string } | { ok: true; account: ResetAccount }> {
  if (input.password.length < 8) return { error: "Use at least 8 characters for the password." };
  if (input.password !== input.confirm) return { error: "New password and confirmation do not match." };
  const key = input.identifier.trim().toLowerCase();
  const account = key ? await input.lookup(key) : null;
  if (!account?.active) return { error: RESET_CODE_MESSAGE };
  const now = input.now ?? new Date();
  const current = await input.loadState(account.id);
  const checked = checkResetCode(current, input.code, input.pepper, now);
  if (!checked.ok) {
    await input.saveState(account.id, checked.next);
    return { error: RESET_CODE_MESSAGE };
  }
  await input.onAccept(account, input.password);
  await input.saveState(account.id, null);
  return { ok: true, account };
}
