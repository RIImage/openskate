import { afterEach, describe, expect, it } from "vitest";
import { appUrl, captainLink, captainShareUrl, normalizeOrigin, resolveAppOrigin } from "./app-url";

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

  it("prefers NEXT_PUBLIC_APP_URL and strips a trailing slash", () => {
    expect(
      resolveAppOrigin({
        configured: "https://open-skate.vercel.app/",
        vercelProduction: "preview.example",
        vercelUrl: "deploy.example",
        requestOrigin: "https://request.example",
        production: true,
      }),
    ).toBe("https://open-skate.vercel.app");
  });

  it("adds https to Vercel hosts and skips a production localhost value", () => {
    expect(
      resolveAppOrigin({
        configured: "http://127.0.0.1:43123",
        vercelProduction: "open-skate.vercel.app",
        vercelUrl: "open-skate-git-main.vercel.app",
        production: true,
      }),
    ).toBe("https://open-skate.vercel.app");
    expect(
      resolveAppOrigin({
        vercelUrl: "open-skate-git-main.vercel.app",
        production: true,
      }),
    ).toBe("https://open-skate-git-main.vercel.app");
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
    expect(normalizeOrigin("https://open-skate.vercel.app", true)).toBe("https://open-skate.vercel.app");
    expect(resolveAppOrigin({ configured: "http://localhost:3000", production: true })).toBeNull();
  });

  it("reads the runtime env and builds captain links", async () => {
    setEnv("NEXT_PUBLIC_APP_URL", "https://open-skate.vercel.app");
    setEnv("VERCEL_PROJECT_PRODUCTION_URL", undefined);
    setEnv("VERCEL_URL", undefined);
    setEnv("NODE_ENV", "production");
    expect(await captainShareUrl("testy")).toBe("https://open-skate.vercel.app/c/testy");
    expect(await captainLink("testy", "abc")).toBe("https://open-skate.vercel.app/c/testy?t=abc");
    expect(await appUrl()).toBe("https://open-skate.vercel.app");
  });

  it("falls back to the Vercel production host when NEXT_PUBLIC_APP_URL is a loopback", async () => {
    setEnv("NEXT_PUBLIC_APP_URL", "http://127.0.0.1:43123");
    setEnv("VERCEL_PROJECT_PRODUCTION_URL", "open-skate.vercel.app");
    setEnv("VERCEL_URL", "open-skate-abc.vercel.app");
    setEnv("VERCEL", "1");
    setEnv("NODE_ENV", "production");
    expect(await appUrl()).toBe("https://open-skate.vercel.app");
  });

  it("uses the local dev origin only outside production", async () => {
    setEnv("NEXT_PUBLIC_APP_URL", undefined);
    setEnv("VERCEL_PROJECT_PRODUCTION_URL", undefined);
    setEnv("VERCEL_URL", undefined);
    setEnv("VERCEL", undefined);
    setEnv("NODE_ENV", "development");
    expect(await appUrl()).toBe("http://127.0.0.1:43123");
  });
});
