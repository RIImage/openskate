import "server-only";

import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

const SESSION = "os_session";
const FLASH = "os_flash";

export type FlashPayload =
  | { kind: "captain_created"; name: string; email: string; password: string; link: string }
  | { kind: "password_reset"; name: string; password: string };

type SessionPayload = { uid: string; exp: number };

function secret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  return "open-skate-dev-session-secret";
}

function sign(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

function readSigned<T>(token: string | undefined): T | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = createHmac("sha256", secret()).update(body).digest("base64url");
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

function cookieBase() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
  };
}

export async function setDemoSession(userId: string): Promise<void> {
  const jar = await cookies();
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 30;
  jar.set(SESSION, sign({ uid: userId, exp } satisfies SessionPayload), {
    ...cookieBase(),
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function readDemoSession(): Promise<string | null> {
  const jar = await cookies();
  const payload = readSigned<SessionPayload>(jar.get(SESSION)?.value);
  if (!payload || payload.exp < Date.now()) return null;
  return payload.uid;
}

export async function clearDemoSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION);
}

export async function setFlash(payload: FlashPayload): Promise<void> {
  const jar = await cookies();
  jar.set(FLASH, sign(payload), { ...cookieBase(), maxAge: 60 * 15 });
}

export async function readFlash(): Promise<FlashPayload | null> {
  const jar = await cookies();
  return readSigned<FlashPayload>(jar.get(FLASH)?.value);
}

export async function clearFlash(): Promise<void> {
  const jar = await cookies();
  jar.delete(FLASH);
}
