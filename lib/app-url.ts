/**
 * Public origin for captain, confirm, email, and share links.
 *
 * Next inlines a direct `process.env.NEXT_PUBLIC_*` read at build time. If that
 * value is missing during the build, the compiled fallback is what production
 * serves even after the env var is set. Read through a computed key so the
 * runtime environment wins.
 *
 * Customer-facing links always use https://openskate.org when the only
 * configured hosts are *.vercel.app aliases. open-skate.vercel.app keeps
 * serving the app. Twilio signature checks stay on NEXT_PUBLIC_APP_URL.
 */

const LOCAL_DEV_ORIGIN = "http://127.0.0.1:43123";

/** Canonical site. Generated absolute URLs use this in production. */
export const CANONICAL_APP_ORIGIN = "https://openskate.org";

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

/** Deployment and project aliases. They keep working; they are not put in texts or emails. */
export function isVercelAlias(value: string | null | undefined): boolean {
  const origin = normalizeOrigin(value, false);
  if (!origin) return false;
  const host = new URL(origin).hostname.toLowerCase();
  return host === "vercel.app" || host.endsWith(".vercel.app");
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

function candidates(input: AppOriginInput): Array<string | null | undefined> {
  return [input.configured, input.vercelProduction, input.vercelUrl, input.requestOrigin];
}

/** First usable customer-facing origin. Skips *.vercel.app. Does not apply the local-dev default. */
export function resolveAppOrigin(input: AppOriginInput): string | null {
  for (const candidate of candidates(input)) {
    const origin = normalizeOrigin(candidate, input.production);
    if (!origin || isVercelAlias(origin)) continue;
    return origin;
  }
  return null;
}

/** First usable webhook origin, including the vercel.app alias Twilio is configured to call. */
export function resolveWebhookOrigin(input: AppOriginInput): string | null {
  for (const candidate of candidates(input)) {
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

function originInput(production: boolean): AppOriginInput {
  return {
    configured: readEnv("NEXT_PUBLIC_APP_URL"),
    vercelProduction: readEnv("VERCEL_PROJECT_PRODUCTION_URL"),
    vercelUrl: readEnv("VERCEL_URL"),
    production,
  };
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
  const fromEnv = resolveAppOrigin(originInput(production));
  if (fromEnv) return fromEnv;
  if (production) return CANONICAL_APP_ORIGIN;
  const fromRequest = resolveAppOrigin({ ...originInput(production), requestOrigin: await readRequestOrigin() });
  if (fromRequest) return fromRequest;
  return LOCAL_DEV_ORIGIN;
}

/** Origin Twilio signs. Stays on NEXT_PUBLIC_APP_URL when that is the vercel.app alias. */
export function webhookOrigin(): string | null {
  return resolveWebhookOrigin(originInput(inProduction()));
}

/** NEXT_PUBLIC_APP_URL only, for reconstructing the URL Twilio requested. */
export function configuredPublicOrigin(): string | null {
  return normalizeOrigin(readEnv("NEXT_PUBLIC_APP_URL"), inProduction());
}

export async function captainShareUrl(slug: string): Promise<string> {
  return `${await appUrl()}/c/${slug}`;
}

export async function captainLink(slug: string, token: string): Promise<string> {
  return `${await captainShareUrl(slug)}?t=${encodeURIComponent(token)}`;
}
