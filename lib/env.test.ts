import { afterEach, describe, expect, it } from "vitest";
import {
  CANONICAL_APP_ORIGIN,
  appUrl,
  captainLink,
  captainShareUrl,
  normalizeOrigin,
  resolveAppOrigin,
  resolveWebhookOrigin,
  webhookOrigin,
} from "./app-url";

const env = process.env as Record<string, string | undefined>;

function setEnv(name: string, value: string | undefined) {
  if (value === undefined) delete env[name];
  else env[name] = value;
}

describe("public app origin", () => {
  const previous = {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    VERCEL_URL: process.env.VERCEL_URL,
    VERCEL: process.env.VERCEL,
    NODE_ENV: process.env.NODE_ENV,
  };

  afterEach(() => {
    for (const [key, value] of Object.entries(previous)) setEnv(key, value);
  });

  it("prefers a custom NEXT_PUBLIC_APP_URL and strips a trailing slash", () => {
    expect(
      resolveAppOrigin({
        configured: "https://openskate.org/",
        vercelProduction: "open-skate.vercel.app",
        vercelUrl: "deploy.example",
        requestOrigin: "https://request.example",
        production: true,
      }),
    ).toBe("https://openskate.org");
  });

  it("skips vercel.app aliases and uses the canonical site", () => {
    expect(
      resolveAppOrigin({
        configured: "https://open-skate.vercel.app/",
        vercelProduction: "open-skate.vercel.app",
        vercelUrl: "open-skate-git-main.vercel.app",
        production: true,
      }),
    ).toBeNull();
    expect(
      resolveWebhookOrigin({
        configured: "https://open-skate.vercel.app/",
        vercelProduction: "open-skate.vercel.app",
        production: true,
      }),
    ).toBe("https://open-skate.vercel.app");
  });

  it("adds https to a custom host and skips a production localhost value", () => {
    expect(
      resolveAppOrigin({
        configured: "http://127.0.0.1:43123",
        vercelProduction: "openskate.org",
        vercelUrl: "open-skate-git-main.vercel.app",
        production: true,
      }),
    ).toBe("https://openskate.org");
  });

  it("uses the request host before the local-dev default", () => {
    expect(
      resolveAppOrigin({
        requestOrigin: "http://192.168.1.20:43123",
        production: false,
      }),
    ).toBe("http://192.168.1.20:43123");
  });

  it("rejects loopback hosts in production", () => {
    expect(normalizeOrigin("http://localhost:43123", true)).toBeNull();
    expect(normalizeOrigin("https://openskate.org", true)).toBe("https://openskate.org");
    expect(resolveAppOrigin({ configured: "http://localhost:3000", production: true })).toBeNull();
  });

  it("builds captain and confirm links on openskate.org when the env is the Vercel alias", async () => {
    setEnv("NEXT_PUBLIC_APP_URL", "https://open-skate.vercel.app");
    setEnv("VERCEL_PROJECT_PRODUCTION_URL", "open-skate.vercel.app");
    setEnv("VERCEL_URL", "open-skate-abc.vercel.app");
    setEnv("VERCEL", "1");
    setEnv("NODE_ENV", "production");
    expect(await appUrl()).toBe(CANONICAL_APP_ORIGIN);
    expect(await captainShareUrl("testy")).toBe("https://openskate.org/c/testy");
    expect(await captainLink("testy", "abc")).toBe("https://openskate.org/c/testy?t=abc");
    expect(`${await appUrl()}/confirm/cfm_matt`).toBe("https://openskate.org/confirm/cfm_matt");
    expect(webhookOrigin()).toBe("https://open-skate.vercel.app");
  });

  it("falls back to openskate.org in production when NEXT_PUBLIC_APP_URL is a loopback", async () => {
    setEnv("NEXT_PUBLIC_APP_URL", "http://127.0.0.1:43123");
    setEnv("VERCEL_PROJECT_PRODUCTION_URL", "open-skate.vercel.app");
    setEnv("VERCEL_URL", "open-skate-abc.vercel.app");
    setEnv("VERCEL", "1");
    setEnv("NODE_ENV", "production");
    expect(await appUrl()).toBe("https://openskate.org");
    expect(webhookOrigin()).toBe("https://open-skate.vercel.app");
  });

  it("uses the local dev origin only outside production", async () => {
    setEnv("NEXT_PUBLIC_APP_URL", undefined);
    setEnv("VERCEL_PROJECT_PRODUCTION_URL", undefined);
    setEnv("VERCEL_URL", undefined);
    setEnv("VERCEL", undefined);
    setEnv("NODE_ENV", "development");
    expect(await appUrl()).toBe("http://127.0.0.1:43123");
    expect(webhookOrigin()).toBeNull();
  });
});
