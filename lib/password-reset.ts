import "server-only";

import { hashPassword } from "@/lib/password";
import { loadDb, updateDb, type DemoPasswordReset } from "@/lib/demo-db";
import { isDemoMode } from "@/lib/env";
import { sendTwilioSms } from "@/lib/sms";
import { setDemoSession } from "@/lib/session";
import { createSupabaseAdmin, createSupabaseServer } from "@/lib/supabase";
import {
  confirmPasswordReset,
  readResetState,
  requestPasswordReset,
  type PasswordResetState,
  type ResetAccount,
} from "@/shared/password-reset";

function pepper(): string {
  return process.env.SESSION_SECRET || "open-skate-dev-session-secret";
}

function demoAccount(identifier: string): ResetAccount | null {
  const profile = loadDb().profiles.find(
    (row) => row.email.toLowerCase() === identifier || row.username?.toLowerCase() === identifier,
  );
  if (!profile) return null;
  return {
    id: profile.id,
    role: profile.role,
    email: profile.email,
    username: profile.username,
    phone: profile.phone,
    active: profile.active,
  };
}

function demoState(userId: string): PasswordResetState | null {
  const row = loadDb().passwordResets.find((item) => item.userId === userId);
  return row ? { codeHash: row.codeHash, expiresAt: row.expiresAt, attempts: row.attempts, sentAt: row.sentAt } : null;
}

function saveDemoState(userId: string, state: PasswordResetState | null): void {
  updateDb((db) => {
    db.passwordResets = db.passwordResets.filter((item) => item.userId !== userId);
    if (!state) return;
    const next: DemoPasswordReset = { userId, ...state };
    db.passwordResets.push(next);
  });
}

async function supabaseAccount(identifier: string): Promise<ResetAccount | null> {
  const admin = createSupabaseAdmin();
  if (!admin) return null;
  const query = admin.from("profiles").select("id, role, email, username, phone, active");
  const result = identifier.includes("@")
    ? await query.ilike("email", identifier).maybeSingle()
    : await query.eq("username", identifier).maybeSingle();
  if (result.error || !result.data) return null;
  const row = result.data as {
    id: string;
    role: "admin" | "captain";
    email: string;
    username: string | null;
    phone: string | null;
    active: boolean;
  };
  return {
    id: row.id,
    role: row.role,
    email: row.email,
    username: row.username,
    phone: row.phone,
    active: Boolean(row.active),
  };
}

async function supabaseState(userId: string): Promise<PasswordResetState | null> {
  const admin = createSupabaseAdmin();
  if (!admin) return null;
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user) return null;
  return readResetState(data.user.app_metadata?.password_reset);
}

async function saveSupabaseState(userId: string, state: PasswordResetState | null): Promise<void> {
  const admin = createSupabaseAdmin();
  if (!admin) return;
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user) return;
  const appMetadata = { ...(data.user.app_metadata ?? {}), password_reset: state };
  await admin.auth.admin.updateUserById(userId, { app_metadata: appMetadata });
}

async function sendCode(phone: string, body: string): Promise<{ ok: boolean }> {
  const result = await sendTwilioSms(phone, body);
  return { ok: !result.error };
}

export async function deliverPasswordReset(identifier: string): Promise<void> {
  const demo = isDemoMode();
  await requestPasswordReset({
    identifier,
    lookup: async (key) => (demo ? demoAccount(key) : supabaseAccount(key)),
    loadState: async (userId) => (demo ? demoState(userId) : supabaseState(userId)),
    saveState: async (userId, state) => {
      if (demo) saveDemoState(userId, state);
      else await saveSupabaseState(userId, state);
    },
    send: sendCode,
    pepper: pepper(),
  });
}

export async function acceptPasswordReset(input: {
  identifier: string;
  code: string;
  password: string;
  confirm: string;
}): Promise<{ error: string } | { ok: true; account: ResetAccount }> {
  const demo = isDemoMode();
  try {
    return await confirmPasswordReset({
      ...input,
      lookup: async (key) => (demo ? demoAccount(key) : supabaseAccount(key)),
      loadState: async (userId) => (demo ? demoState(userId) : supabaseState(userId)),
      saveState: async (userId, state) => {
        if (demo) saveDemoState(userId, state);
        else await saveSupabaseState(userId, state);
      },
      pepper: pepper(),
      onAccept: async (account, password) => {
        if (demo) {
          updateDb((db) => {
            const cred = db.credentials.find((row) => row.userId === account.id);
            if (!cred) throw new Error("Could not update the password.");
            cred.passwordHash = hashPassword(password);
          });
          await setDemoSession(account.id);
          return;
        }
        const admin = createSupabaseAdmin();
        if (!admin) throw new Error("Could not update the password.");
        const existing = await admin.auth.admin.getUserById(account.id);
        if (existing.error || !existing.data.user) throw new Error("Could not update the password.");
        const appMetadata = { ...(existing.data.user.app_metadata ?? {}) };
        delete appMetadata.password_reset;
        const updated = await admin.auth.admin.updateUserById(account.id, { password, app_metadata: appMetadata });
        if (updated.error) throw new Error("Could not update the password.");
        const supabase = await createSupabaseServer();
        const signedIn = await supabase.auth.signInWithPassword({ email: account.email, password });
        if (signedIn.error) throw new Error("Could not update the password.");
      },
    });
  } catch {
    return { error: "Could not update the password. Try the code again." };
  }
}
