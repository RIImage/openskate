/**
 * Public origin for captain, confirm, and email links.
 *
 * Next inlines a direct `process.env.NEXT_PUBLIC_*` read at build time. If that
 * value is missing during the build, the compiled fallback is what production
 * serves even after the env var is set. Read through a computed key so the
 * runtime environment wins, then Vercel’s hosts, then the request host.
 */

const LOCAL_DEV_ORIGIN = "http://127.0.0.1:43123";

export type AppOriginInput = {
  configured?: string | null;
  vercelProduction?: string | null;
  vercelUrl?: string | null;
  requestOrigin?: string | null;
  production: boolean;
};

function isLoopback(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

export function normalizeOrigin(value: string | null | undefined, production: boolean): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (production && isLoopback(url.hostname)) return null;
  return url.origin;
}

/** First usable origin. Does not apply the local-dev default. */
export function resolveAppOrigin(input: AppOriginInput): string | null {
  const candidates = [input.configured, input.vercelProduction, input.vercelUrl, input.requestOrigin];
  for (const candidate of candidates) {
    const origin = normalizeOrigin(candidate, input.production);
    if (origin) return origin;
  }
  return null;
}

function readEnv(name: string): string | undefined {
  const env = process.env as Record<string, string | undefined>;
  const value = env[name];
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function inProduction(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
}

async function readRequestOrigin(): Promise<string | null> {
  try {
    const { headers } = await import("next/headers");
    const incoming = await headers();
    const host = (incoming.get("x-forwarded-host") ?? incoming.get("host") ?? "").split(",")[0]?.trim();
    if (!host) return null;
    const forwarded = (incoming.get("x-forwarded-proto") ?? "").split(",")[0]?.trim();
    const proto = forwarded || (inProduction() ? "https" : "http");
    return `${proto}://${host}`;
  } catch {
    return null;
  }
}

export async function appUrl(): Promise<string> {
  const production = inProduction();
  const input = {
    configured: readEnv("NEXT_PUBLIC_APP_URL"),
    vercelProduction: readEnv("VERCEL_PROJECT_PRODUCTION_URL"),
    vercelUrl: readEnv("VERCEL_URL"),
    production,
  };
  const fromEnv = resolveAppOrigin(input);
  if (fromEnv) return fromEnv;
  const fromRequest = resolveAppOrigin({ ...input, requestOrigin: await readRequestOrigin() });
  if (fromRequest) return fromRequest;
  if (!production) return LOCAL_DEV_ORIGIN;
  throw new Error("App URL is not configured. Set NEXT_PUBLIC_APP_URL to the public https origin.");
}

export async function captainShareUrl(slug: string): Promise<string> {
  return `${await appUrl()}/c/${slug}`;
}

export async function captainLink(slug: string, token: string): Promise<string> {
  return `${await captainShareUrl(slug)}?t=${encodeURIComponent(token)}`;
}
