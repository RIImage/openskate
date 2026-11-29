import { APP_TIME_ZONE } from "./time";

export const CHAT_BODY_MAX = 1000;
export const CHAT_RATE_MAX = 8;
export const CHAT_RATE_WINDOW_MS = 60_000;

export type ChatAuthorKind = "captain" | "admin" | "player";

/** What the browser renders. Names are already shortened and stored at post time. */
export type ChatMessageView = {
  id: string;
  authorKind: ChatAuthorKind;
  authorName: string;
  body: string;
  createdAt: string;
};

/** Demo-store row. Profile and roster ids stay on the server. */
export type StoredChatMessage = ChatMessageView & {
  skateId: string;
  authorProfileId: string | null;
  authorRosterId: string | null;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[+().\-\s\d]{7,}$/;
const SUFFIX = /^(jr|sr|ii|iii|iv|v)\.?$/i;
const ANONYMOUS = /^anonymous$/i;
const SINGLE_LETTER = /^\p{L}$/u;

function isPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && PHONE.test(value);
}

function cleanToken(value: string): string {
  return value.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'.-]+$/gu, "");
}

function letters(value: string): string {
  return [...value].filter((char) => /\p{L}/u.test(char)).join("");
}

/**
 * First name plus last initial, decided on the server from the roster or profile name.
 * "Mike Richardson" → "Mike R." "Joe Morel" → "Joe M." A single name stays as-is.
 * An empty name, a phone, or an email becomes `emptyFallback` ("Skater" for players).
 * A lone initial is kept: "M" → "Skater M."
 */
export function chatDisplayName(fullName: string | null | undefined, emptyFallback = "Skater"): string {
  const fallback = emptyFallback.trim() || "Skater";
  const raw = (fullName ?? "").trim().replace(/\s+/g, " ");
  if (!raw || ANONYMOUS.test(raw) || EMAIL.test(raw) || isPhone(raw)) return fallback;

  let parts = raw
    .split(" ")
    .map(cleanToken)
    .filter((part) => part.length > 0 && !EMAIL.test(part) && !isPhone(part) && !ANONYMOUS.test(part));

  while (parts.length > 1 && SUFFIX.test(parts[parts.length - 1] ?? "")) {
    parts = parts.slice(0, -1);
  }

  const first = parts[0];
  if (!first) return fallback;
  if (parts.length === 1) {
    const firstLetters = letters(first);
    if (SINGLE_LETTER.test(firstLetters)) return `${fallback} ${firstLetters.toLocaleUpperCase("en-US")}.`;
    return first;
  }

  const lastLetters = letters(parts[parts.length - 1] ?? "");
  const initial = lastLetters[0];
  if (!initial) return first;
  return `${first} ${initial.toLocaleUpperCase("en-US")}.`;
}

export function chatAuthorTag(kind: ChatAuthorKind): "Captain" | "Admin" | null {
  if (kind === "captain") return "Captain";
  if (kind === "admin") return "Admin";
  return null;
}

export function chatRateAllows(recentCount: number): boolean {
  return recentCount < CHAT_RATE_MAX;
}

export function normalizeChatBody(raw: string): { ok: true; body: string } | { ok: false; error: string } {
  const body = raw.replace(/\u0000/g, "").replace(/\r\n/g, "\n").trim();
  if (!body) return { ok: false, error: "Write a message first." };
  if (body.length > CHAT_BODY_MAX) return { ok: false, error: "Keep it under 1000 characters." };
  return { ok: true, body };
}

export function formatChatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  return `${label} ET`;
}

/** PostgREST / Postgres errors that mean the chat table is not there yet. */
export function isMissingChatTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  if (code === "42P01" || code === "PGRST205" || code === "PGRST204") return true;
  const message = (error.message ?? "").toLowerCase();
  return (
    message.includes("skate_messages") &&
    (message.includes("does not exist") || message.includes("schema cache") || message.includes("could not find"))
  );
}

export function isChatRateLimitError(error: { message?: string } | null | undefined): boolean {
  return (error?.message ?? "").toLowerCase().includes("chat rate limit");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isChatUuid(value: string): boolean {
  return UUID.test(value);
}

/** Roster confirm tokens are url-safe. Reject anything that could be a header or query trick. */
export function isChatToken(value: string): boolean {
  return value.length >= 8 && value.length <= 200 && /^[A-Za-z0-9_-]+$/.test(value);
}
