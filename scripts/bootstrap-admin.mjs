import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
const name = process.env.ADMIN_BOOTSTRAP_NAME?.trim() || "Open Skate Admin";

if (!url || !key || !email || !password) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_BOOTSTRAP_EMAIL, and ADMIN_BOOTSTRAP_PASSWORD.");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: listed, error: listError } = await admin.auth.admin.listUsers({ perPage: 200 });
if (listError) {
  console.error(listError.message);
  process.exit(1);
}

let user = listed.users.find((row) => row.email?.toLowerCase() === email);
if (!user) {
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "admin" },
    user_metadata: { full_name: name },
  });
  if (created.error || !created.data.user) {
    console.error(created.error?.message ?? "Could not create the admin user.");
    process.exit(1);
  }
  user = created.data.user;
}

const existing = await admin.from("profiles").select("id").eq("id", user.id).maybeSingle();
if (existing.error) {
  console.error(existing.error.message);
  process.exit(1);
}

if (!existing.data) {
  const inserted = await admin.from("profiles").insert({
    id: user.id,
    role: "admin",
    full_name: name,
    email,
    username: "joseph",
    active: true,
    unsubscribe_token: randomBytes(18).toString("base64url"),
  });
  if (inserted.error) {
    console.error(inserted.error.message);
    process.exit(1);
  }
} else {
  const updated = await admin.from("profiles").update({ role: "admin", active: true, full_name: name, email }).eq("id", user.id);
  if (updated.error) {
    console.error(updated.error.message);
    process.exit(1);
  }
}

console.log(`Admin ready: ${email}`);
console.log("Sign in at /admin. Then create captains there.");
