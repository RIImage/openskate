import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const captainId = "8c1a0b2e-7d44-4e1a-9c31-6f0a2b9d4e11";
const email = "dana.ricci@openskate.demo";
const password = process.env.SAMPLE_CAPTAIN_PASSWORD || "demo-captain";

const { data: existingUser } = await admin.auth.admin.getUserById(captainId);
let userId = existingUser?.user?.id;
if (!userId) {
  const created = await admin.auth.admin.createUser({
    id: captainId,
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "captain" },
    user_metadata: { full_name: "Dana Ricci", username: "ricci" },
  });
  if (created.error || !created.data.user) {
    console.error(created.error?.message ?? "Could not create the sample captain.");
    process.exit(1);
  }
  userId = created.data.user.id;
}

const token = randomBytes(9).toString("hex");
await admin.from("profiles").upsert(
  {
    id: userId,
    role: "captain",
    full_name: "Dana Ricci",
    email,
    username: "ricci",
    invite_token: "7f3c9a2e4b81d6c0a5e8",
    active: true,
    phone: "+14015550100",
    unsubscribe_token: "unsub_dana_ricci",
  },
  { onConflict: "id" },
);

const rinks = [
  ["11111111-1111-4111-8111-111111111111", "Thayer Arena", "975 Sandy Lane", "Warwick", "RI", 41.7234, -71.4231],
  ["22222222-2222-4222-8222-222222222222", "West Warwick Civic Center", "100 Factory Street", "West Warwick", "RI", 41.6968, -71.5215],
  ["33333333-3333-4333-8333-333333333333", "Cranston Veterans Memorial Rink", "900 Phenix Avenue", "Cranston", "RI", 41.7698, -71.4702],
  ["44444444-4444-4444-8444-444444444444", "Schneider Arena", "331 Huxley Avenue", "Providence", "RI", 41.8434, -71.4378],
];
for (const [id, name, address, city, region, lat, lng] of rinks) {
  const { error } = await admin.from("rinks").upsert({ id, name, address, city, region, lat, lng }, { onConflict: "id" });
  if (error) console.error(error.message);
}

const groupId = "a11a0001-0000-4000-8000-000000000001";
await admin.from("groups").upsert(
  { id: groupId, captain_id: userId, name: "Tuesday Regulars", weekly_reminder_enabled: true },
  { onConflict: "id" },
);

const starts = nextWeekday(4, 20);
const { error: skateError } = await admin.from("skates").upsert(
  {
    id: "b1000001-0000-4000-8000-000000000001",
    captain_id: userId,
    group_id: groupId,
    rink_id: "11111111-1111-4111-8111-111111111111",
    title: "Thursday B at Thayer",
    starts_at: starts,
    ends_at: new Date(new Date(starts).getTime() + 90 * 60 * 1000).toISOString(),
    price_cents: 2000,
    total_spots: 14,
    goalie_spots: 2,
    goalie_price_cents: 0,
    goalie_price_mode: "free",
    open_goalies_to_public: true,
    skill_level: "B",
    notes: "Sample skate. Bring a light and a dark jersey.",
    open_to_public: true,
    status: "scheduled",
  },
  { onConflict: "id" },
);
if (skateError) console.error(skateError.message);

const contactId = "c1000001-0000-4000-8000-000000000001";
await admin.from("contacts").upsert(
  {
    id: contactId,
    captain_id: userId,
    group_id: groupId,
    full_name: "Matt Pelletier",
    email: "matt.pelletier@example.com",
    phone: "+14015550101",
    is_regular: true,
    unsubscribe_token: "unsub_matt_sample",
  },
  { onConflict: "id" },
);
await admin.from("skate_roster").upsert(
  {
    id: "d1000001-0000-4000-8000-000000000001",
    skate_id: "b1000001-0000-4000-8000-000000000001",
    contact_id: contactId,
    full_name: "Matt Pelletier",
    email: "matt.pelletier@example.com",
    phone: "+14015550101",
    status: "in",
    team: "light",
    jersey_color: "White",
    is_team_captain: true,
    payment_method: "cash",
    payment_status: "unpaid",
    confirm_token: "cfm_sample_matt",
    unsubscribe_token: `unsub_roster_${token}`,
  },
  { onConflict: "id" },
);

console.log("Sample captain Dana Ricci is ready.");
console.log("Link: /c/ricci?t=7f3c9a2e4b81d6c0a5e8");
console.log(`Password: ${password}`);

function nextWeekday(weekday, hour) {
  const now = new Date();
  for (let i = 1; i <= 14; i += 1) {
    const probe = new Date(now.getTime() + i * 24 * 60 * 60 * 1000);
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(probe);
    const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(map.weekday);
    if (day !== weekday) continue;
    return new Date(Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day), hour + 4, 0, 0)).toISOString();
  }
  return new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
}
