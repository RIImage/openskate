import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildPulse, fillDays } from "@/shared/pulse";

// Production before the Rink Pulse migration: list_open_skates has no `kind` column,
// and rink_sessions / rink_sources do not exist. The homepage must still render.
const now = new Date("2026-12-16T15:00:00.000Z");
const missing = { message: 'relation "public.rink_sessions" does not exist', code: "42P01" };
let tablesExist = false;

const preMigrationSkate = {
  id: "s1",
  title: "Thursday B at Thayer",
  starts_at: "2026-12-17T23:00:00.000Z",
  ends_at: "2026-12-18T00:30:00.000Z",
  price_cents: 2000,
  total_spots: 20,
  spots_remaining: 5,
  goalie_spots: 2,
  goalie_spots_remaining: 2,
  goalie_price_cents: 0,
  goalie_price_mode: "free",
  skill_level: "B",
  notes: null,
  open_to_public: true,
  open_goalies_to_public: true,
  rink_id: "r1",
  rink_name: "Thayer Arena",
  rink_address: "675 Sandy Ln",
  rink_city: "Warwick",
  rink_region: "RI",
  lat: 41.7,
  lng: -71.4,
  captain_id: "c1",
  captain_name: "Dana Ricci",
  distance_miles: 3,
};

function query(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  for (const name of ["select", "eq", "gt", "lt", "order", "limit"]) chain[name] = () => chain;
  chain.then = (resolve: (value: unknown) => unknown) => resolve(result);
  return chain;
}

const fakeClient = {
  rpc: async () => ({ data: [preMigrationSkate], error: null }),
  from: (table: string) => {
    if (!tablesExist) return query({ data: null, error: { ...missing, message: `relation "public.${table}" does not exist` } });
    return query({ data: [], error: null });
  },
};

vi.mock("@/lib/supabase", () => ({
  createSupabaseServer: async () => fakeClient,
  createSupabaseAdmin: () => fakeClient,
}));

describe("listPulse without the Rink Pulse tables", () => {
  beforeEach(() => {
    tablesExist = false;
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("returns captain posts as pickups and flags sessions unavailable", async () => {
    const { createSupabaseRepo } = await import("@/lib/repo-supabase");
    const repo = await createSupabaseRepo();
    const data = await repo.listPulse({ region: "RI", from: now, days: 7 });
    expect(data.sessionsAvailable).toBe(false);
    expect(data.sessions).toEqual([]);
    expect(data.skates).toHaveLength(1);
    expect(data.skates[0].kind).toBe("pickup");

    const pulse = buildPulse({ skates: data.skates, sessions: data.sessions, checkedAt: {}, notes: {}, now, type: "all", rinkId: null, region: "RI" });
    const days = fillDays(pulse.days, now);
    expect(days).toHaveLength(7);
    expect(pulse.total).toBe(1);
    expect(days.find((day) => day.items.length)?.items[0].type).toBe("pickup");
  });

  it("reads sessions once the tables exist", async () => {
    tablesExist = true;
    const { createSupabaseRepo } = await import("@/lib/repo-supabase");
    const repo = await createSupabaseRepo();
    const data = await repo.listPulse({ region: "RI", from: now, days: 7 });
    expect(data.sessionsAvailable).toBe(true);
  });
});

describe("ice for rent without the ice table", () => {
  it("shows an empty list instead of an error page", async () => {
    tablesExist = false;
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { createSupabaseRepo } = await import("@/lib/repo-supabase");
    const repo = await createSupabaseRepo();
    expect(await repo.listIceSlots({ from: now, days: 21 })).toEqual({ slots: [], available: false });
  });
});
