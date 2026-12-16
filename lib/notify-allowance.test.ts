import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationLog } from "@/shared/types";

// The real notify/notifyAll path with Twilio, Resend and the database replaced.
let usedThisMonth = 0;
const logged: NotificationLog[] = [];
const texted: string[] = [];

vi.mock("@/lib/sms", () => ({
  sendTwilioSms: async (to: string) => {
    texted.push(to);
    return { sid: `SM${texted.length}`, error: null, mock: false };
  },
}));
vi.mock("resend", () => ({ Resend: class { emails = { send: async () => ({ data: { id: "em1" }, error: null }) }; } }));
vi.mock("@/lib/repo", () => ({
  getRepo: async () => ({
    countCaptainSms: async () => usedThisMonth,
    isSmsOptedOut: async () => false,
    hasOutboundSms: async () => true,
    logSms: async () => ({ message: {}, duplicate: false }),
    logNotification: async (entry: Omit<NotificationLog, "id" | "createdAt">) => {
      const row = { ...entry, id: String(logged.length), createdAt: new Date().toISOString() } as NotificationLog;
      logged.push(row);
      return row;
    },
  }),
}));

const msg = (n: number, template = "skate_invite", email: string | null = null) => ({
  template,
  toPhone: `401555${String(1000 + n)}`,
  toEmail: email,
  subject: "s",
  text: "t",
  html: "<p>t</p>",
  skateId: "sk1",
});

describe("notifyAll with the captain allowance", () => {
  beforeEach(() => {
    usedThisMonth = 0;
    logged.length = 0;
    texted.length = 0;
    vi.stubEnv("SMS_ENABLED", "true");
    vi.stubEnv("TWILIO_FROM_NUMBER", "+14015550000");
    vi.stubEnv("RESEND_API_KEY", "test");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("tags counted texts with the captain so they can be counted", async () => {
    const { notifyAll } = await import("@/lib/notify");
    await notifyAll([msg(1)], { captainId: "cap1" });
    expect(logged[0]).toMatchObject({ channel: "sms", status: "sent", metadata: { captainId: "cap1" } });
  });

  it("stops texting at 450; past it, email when possible, otherwise record it as not sent", async () => {
    usedThisMonth = 448;
    const { notifyAll } = await import("@/lib/notify");
    const logs = await notifyAll([msg(1, "skate_cancelled"), msg(2, "skate_cancelled"), msg(3, "skate_cancelled", "p3@example.com"), msg(4, "skate_cancelled")], { captainId: "cap1" });
    expect(texted).toHaveLength(2);
    expect(logs.map((l) => [l.channel, l.status])).toEqual([
      ["sms", "sent"],
      ["sms", "sent"],
      ["email", "sent"],
      ["sms", "skipped"],
    ]);
    expect(logs[3].error).toBe("Captain's monthly text limit reached");
  });

  it("never limits alerts to the captain", async () => {
    usedThisMonth = 450;
    const { notifyAll } = await import("@/lib/notify");
    await notifyAll([msg(1, "join_received_captain")], { captainId: "cap1" });
    expect(texted).toHaveLength(1);
    expect(logged[0].metadata ?? {}).not.toHaveProperty("captainId");
  });

  it("counts how many texts a batch needs", async () => {
    const { textsNeeded } = await import("@/lib/notify");
    expect(textsNeeded([msg(1), msg(2), { ...msg(3), toPhone: null }, msg(4, "payment_claim")])).toBe(2);
  });
});
