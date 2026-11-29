import "server-only";

import { loadDb, updateDb } from "@/lib/demo-db";
import { isDemoMode } from "@/lib/env";
import { newId } from "@/lib/ids";
import { getRepo, RepoError } from "@/lib/repo";
import { createSupabaseAdmin, createSupabaseServer } from "@/lib/supabase";
import {
  CHAT_RATE_WINDOW_MS,
  chatDisplayName,
  chatRateAllows,
  isChatRateLimitError,
  isChatToken,
  isChatUuid,
  isMissingChatTable,
  normalizeChatBody,
  type ChatAuthorKind,
  type ChatMessageView,
  type StoredChatMessage,
} from "@/shared/chat";

export type ChatRead =
  | { status: "ok"; messages: ChatMessageView[] }
  | { status: "hidden" }
  | { status: "denied" };

export type ChatWrite = { ok: true; message?: ChatMessageView } | { ok: false; error: string };

type Actor = {
  kind: ChatAuthorKind;
  profileId: string | null;
  rosterId: string | null;
  fullName: string;
};

const SLOW_DOWN = "Slow down a little and try again in a minute.";
const UNAVAILABLE = "Chat isn't available right now.";
const CANNOT_POST = "You can't post in this chat.";
const CANNOT_DELETE = "You can't delete that message.";

function fallbackFor(kind: ChatAuthorKind): string {
  if (kind === "admin") return "Admin";
  if (kind === "captain") return "Captain";
  return "Skater";
}

function renderStoredName(stored: string, kind: ChatAuthorKind): string {
  const fallback = fallbackFor(kind);
  const name = stored.trim();
  const digits = name.replace(/\D/g, "");
  const phoneLike = digits.length >= 7 && /^[+().\-\s\d]+$/.test(name);
  if (!name || /^anonymous$/i.test(name) || name.includes("@") || phoneLike) return fallback;
  return name;
}

function toView(row: StoredChatMessage): ChatMessageView {
  return {
    id: row.id,
    authorKind: row.authorKind,
    authorName: renderStoredName(row.authorName, row.authorKind),
    body: row.body,
    createdAt: row.createdAt,
  };
}

function logChatProblem(action: string, error: { code?: string; message?: string } | null | undefined): "hidden" | "error" {
  if (isMissingChatTable(error)) return "hidden";
  console.error(`skate chat ${action} failed`, error?.code ?? "", error?.message ?? "");
  return "error";
}

async function resolveActor(skateId: string, token: string | null): Promise<Actor | "denied"> {
  const repo = await getRepo();
  if (token) {
    const bundle = await repo.getConfirmBundle(token);
    if (!bundle || bundle.entry.skateId !== skateId) return "denied";
    return {
      kind: "player",
      profileId: null,
      rosterId: bundle.entry.id,
      fullName: bundle.entry.fullName,
    };
  }
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) return "denied";
  const skate = await repo.getSkate(skateId);
  if (!skate || (profile.role !== "admin" && skate.captainId !== profile.id)) return "denied";
  return {
    kind: profile.role,
    profileId: profile.id,
    rosterId: null,
    fullName: profile.fullName,
  };
}

function sameAuthor(row: StoredChatMessage, actor: Actor): boolean {
  if (actor.kind === "player") return row.authorRosterId === actor.rosterId;
  return row.authorProfileId === actor.profileId;
}

function demoRows(): StoredChatMessage[] {
  const db = loadDb();
  if (!Array.isArray(db.skateMessages)) db.skateMessages = [];
  return db.skateMessages;
}

function demoRead(skateId: string): ChatRead {
  const messages = demoRows()
    .filter((row) => row.skateId === skateId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-200)
    .map(toView);
  return { status: "ok", messages };
}

function demoPost(skateId: string, actor: Actor, body: string): ChatWrite {
  return updateDb((db) => {
    if (!Array.isArray(db.skateMessages)) db.skateMessages = [];
    const cutoff = Date.now() - CHAT_RATE_WINDOW_MS;
    const recent = db.skateMessages.filter(
      (row) => row.skateId === skateId && sameAuthor(row, actor) && new Date(row.createdAt).getTime() > cutoff,
    ).length;
    if (!chatRateAllows(recent)) return { ok: false, error: SLOW_DOWN };
    const stored: StoredChatMessage = {
      id: newId(),
      skateId,
      authorKind: actor.kind,
      authorProfileId: actor.profileId,
      authorRosterId: actor.rosterId,
      authorName: chatDisplayName(actor.fullName, fallbackFor(actor.kind)),
      body,
      createdAt: new Date().toISOString(),
    };
    db.skateMessages.push(stored);
    return { ok: true, message: toView(stored) };
  });
}

function demoDelete(skateId: string, messageId: string): boolean {
  return updateDb((db) => {
    if (!Array.isArray(db.skateMessages)) db.skateMessages = [];
    const index = db.skateMessages.findIndex((row) => row.id === messageId && row.skateId === skateId);
    if (index < 0) return false;
    db.skateMessages.splice(index, 1);
    return true;
  });
}

type ChatDbRow = {
  id: string;
  author_kind: string;
  author_name: string;
  body: string;
  created_at: string;
};

function fromDb(row: ChatDbRow): ChatMessageView | null {
  if (row.author_kind !== "captain" && row.author_kind !== "admin" && row.author_kind !== "player") return null;
  return toView({
    id: String(row.id),
    skateId: "",
    authorKind: row.author_kind,
    authorProfileId: null,
    authorRosterId: null,
    authorName: String(row.author_name ?? ""),
    body: String(row.body ?? ""),
    createdAt: String(row.created_at),
  });
}

async function supabaseRead(skateId: string, actor: Actor): Promise<ChatRead> {
  if (actor.kind === "player") {
    const admin = createSupabaseAdmin();
    if (!admin) return { status: "hidden" };
    const { data, error } = await admin
      .from("skate_messages")
      .select("id, author_kind, author_name, body, created_at")
      .eq("skate_id", skateId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      logChatProblem("read", error);
      return { status: "hidden" };
    }
    const messages = ((data ?? []) as ChatDbRow[]).map(fromDb).filter((row): row is ChatMessageView => Boolean(row)).reverse();
    return { status: "ok", messages };
  }

  const supabase = await createSupabaseServer();
  const { data, error } = await supabase
    .from("skate_messages")
    .select("id, author_kind, author_name, body, created_at")
    .eq("skate_id", skateId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    logChatProblem("read", error);
    return { status: "hidden" };
  }
  const messages = ((data ?? []) as ChatDbRow[]).map(fromDb).filter((row): row is ChatMessageView => Boolean(row)).reverse();
  return { status: "ok", messages };
}

async function recentCount(skateId: string, actor: Actor): Promise<number | "hidden" | "error"> {
  const admin = createSupabaseAdmin();
  if (!admin) return "hidden";
  const since = new Date(Date.now() - CHAT_RATE_WINDOW_MS).toISOString();
  let query = admin
    .from("skate_messages")
    .select("id", { count: "exact", head: true })
    .eq("skate_id", skateId)
    .gt("created_at", since);
  query = actor.kind === "player" ? query.eq("author_roster_id", actor.rosterId) : query.eq("author_profile_id", actor.profileId);
  const { count, error } = await query;
  if (error) return logChatProblem("rate", error) === "hidden" ? "hidden" : "error";
  return count ?? 0;
}

export async function readSkateChat(input: { skateId: string; token: string | null }): Promise<ChatRead> {
  if (!isChatUuid(input.skateId)) return { status: "denied" };
  if (input.token && !isChatToken(input.token)) return { status: "denied" };
  try {
    const actor = await resolveActor(input.skateId, input.token);
    if (actor === "denied") return { status: "denied" };
    if (isDemoMode()) return demoRead(input.skateId);
    return await supabaseRead(input.skateId, actor);
  } catch (error) {
    if (error instanceof RepoError) return { status: "hidden" };
    console.error("skate chat read failed", error instanceof Error ? error.message : "unknown");
    return { status: "hidden" };
  }
}

export async function postSkateChat(input: { skateId: string; token: string | null; body: string }): Promise<ChatWrite> {
  if (!isChatUuid(input.skateId)) return { ok: false, error: CANNOT_POST };
  if (input.token && !isChatToken(input.token)) return { ok: false, error: CANNOT_POST };
  const parsed = normalizeChatBody(input.body);
  if (!parsed.ok) return parsed;
  try {
    const actor = await resolveActor(input.skateId, input.token);
    if (actor === "denied") return { ok: false, error: CANNOT_POST };
    if (actor.kind === "player" && !actor.rosterId) return { ok: false, error: CANNOT_POST };
    if (actor.kind !== "player" && !actor.profileId) return { ok: false, error: CANNOT_POST };
    const authorName = chatDisplayName(actor.fullName, fallbackFor(actor.kind));
    if (isDemoMode()) return demoPost(input.skateId, actor, parsed.body);

    const recent = await recentCount(input.skateId, actor);
    if (recent === "hidden") return { ok: false, error: UNAVAILABLE };
    if (recent === "error") return { ok: false, error: "Something went wrong. Try again." };
    if (!chatRateAllows(recent)) return { ok: false, error: SLOW_DOWN };

    const admin = createSupabaseAdmin();
    if (!admin) return { ok: false, error: UNAVAILABLE };
    const inserted = await admin
      .from("skate_messages")
      .insert({
        skate_id: input.skateId,
        author_kind: actor.kind,
        author_profile_id: actor.profileId,
        author_roster_id: actor.rosterId,
        author_name: authorName,
        body: parsed.body,
      })
      .select("id, author_kind, author_name, body, created_at")
      .single();
    if (inserted.error) {
      if (isMissingChatTable(inserted.error)) return { ok: false, error: UNAVAILABLE };
      if (isChatRateLimitError(inserted.error)) return { ok: false, error: SLOW_DOWN };
      console.error("skate chat post failed", inserted.error.code, inserted.error.message);
      return { ok: false, error: "Something went wrong. Try again." };
    }
    const message = fromDb(inserted.data as ChatDbRow);
    if (!message) return { ok: false, error: "Something went wrong. Try again." };
    return { ok: true, message };
  } catch (error) {
    if (error instanceof RepoError) return { ok: false, error: error.message };
    console.error("skate chat post failed", error instanceof Error ? error.message : "unknown");
    return { ok: false, error: "Something went wrong. Try again." };
  }
}

export async function deleteSkateChat(input: { skateId: string; messageId: string }): Promise<ChatWrite> {
  if (!isChatUuid(input.skateId) || !isChatUuid(input.messageId)) return { ok: false, error: CANNOT_DELETE };
  try {
    const actor = await resolveActor(input.skateId, null);
    if (actor === "denied" || actor.kind === "player") return { ok: false, error: CANNOT_DELETE };
    if (isDemoMode()) return demoDelete(input.skateId, input.messageId) ? { ok: true } : { ok: false, error: "That message is already gone." };

    const supabase = await createSupabaseServer();
    const { data, error } = await supabase
      .from("skate_messages")
      .delete()
      .eq("id", input.messageId)
      .eq("skate_id", input.skateId)
      .select("id");
    if (error) {
      if (isMissingChatTable(error)) return { ok: false, error: UNAVAILABLE };
      console.error("skate chat delete failed", error.code, error.message);
      return { ok: false, error: "Something went wrong. Try again." };
    }
    if (!data || data.length === 0) return { ok: false, error: "That message is already gone." };
    return { ok: true };
  } catch (error) {
    if (error instanceof RepoError) return { ok: false, error: error.message };
    console.error("skate chat delete failed", error instanceof Error ? error.message : "unknown");
    return { ok: false, error: "Something went wrong. Try again." };
  }
}
