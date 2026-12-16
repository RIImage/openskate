// Rink Pulse demo-mode browser check.
// Run: NODE_PATH=$(npm root -g) node scripts/e2e/pulse.mjs
// Starts `next dev` in DEMO_MODE on a fresh local demo database (data/demo-db.json is reset),
// with every SMS and email credential removed, so nothing can reach a real person or production.
// Prints "PULSE-E2E PASS" when every check holds; exits 1 otherwise.
// SHOTS_DIR=<dir> saves screenshots there.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const port = Number(process.env.E2E_PORT ?? 43123);
const base = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;
const shots = process.env.SHOTS_DIR ?? null;
const TYPES = ["pickup", "sub", "open_hockey", "stick_puck", "public_skate"];

const failures = [];
function check(ok, label, extra = "") {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures.push(label);
}

async function up() {
  try {
    const res = await fetch(base, { redirect: "manual" });
    return res.status < 500;
  } catch {
    return false;
  }
}

let server = null;
async function startServer() {
  if (process.env.E2E_BASE_URL) return;
  if (await up()) throw new Error(`Something is already listening on ${base}. Stop it, or set E2E_BASE_URL.`);
  fs.rmSync(path.join(root, "data", "demo-db.json"), { force: true });
  const env = { ...process.env, DEMO_MODE: "1", NEXT_TELEMETRY_DISABLED: "1" };
  for (const key of Object.keys(env)) {
    if (/^(TWILIO|RESEND|SUPABASE|NEXT_PUBLIC_SUPABASE|STRIPE|CRON_SECRET)/.test(key)) delete env[key];
  }
  server = spawn("npx", ["next", "dev", "-p", String(port)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
  let log = "";
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 120; i++) {
    if (await up()) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Dev server did not start:\n${log.slice(-2000)}`);
}

function stopServer() {
  if (server?.pid) {
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {
      /* already gone */
    }
  }
}

async function shot(page, name) {
  if (!shots) return;
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true });
}

async function pulseItems(page) {
  return page.$$eval("[data-pulse-item]", (els) => els.map((el) => el.getAttribute("data-pulse-item")));
}

async function main() {
  await startServer();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/New_York", deviceScaleFactor: 2 });
  const consoleErrors = [];
  context.on("page", () => {});
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(`${page.url()}: ${msg.text()}`);
  });
  page.on("pageerror", (err) => consoleErrors.push(`${page.url()}: ${err.message}`));

  // 1. Homepage: title, day headers in order.
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  const heading = await page.textContent("h1");
  check(/Rhode Island Rink Pulse/.test(heading ?? ""), "homepage is the Rink Pulse", heading?.trim());
  const days = await page.$$eval("section[data-day]", (els) =>
    els.map((el) => ({ key: el.getAttribute("data-day"), label: el.querySelector("h2")?.textContent?.trim() })),
  );
  const keys = days.map((d) => d.key);
  const sorted = [...keys].sort();
  check(days.length === 7, "7 day sections", String(days.length));
  check(JSON.stringify(keys) === JSON.stringify(sorted) && new Set(keys).size === keys.length, "day headers in order", keys.join(" < "));
  check(days[0]?.label === "Today" && days[1]?.label === "Tomorrow", "Today then Tomorrow", days.slice(0, 3).map((d) => d.label).join(", "));

  // Items inside each day are soonest first.
  const timesOrdered = await page.$$eval("section[data-day]", (sections) =>
    sections.every((s) => {
      const times = [...s.querySelectorAll("[data-starts]")].map((el) => el.getAttribute("data-starts"));
      return times.every((t, i) => i === 0 || times[i - 1] <= t);
    }),
  );
  check(timesOrdered, "items within each day are soonest first");

  // 2. All five types present.
  const types = new Set(await pulseItems(page));
  for (const type of TYPES) check(types.has(type), `type present: ${type}`);
  const sessionSource = await page.locator('[data-pulse-item="stick_puck"]').first().textContent();
  check(/From cranstonri\.gov|From .*\..*checked/i.test(sessionSource ?? "") && /Confirm with rink/.test(sessionSource ?? ""), "session card shows source + Confirm with rink", sessionSource?.replace(/\s+/g, " ").slice(0, 120));
  await shot(page, "01-home-all");

  // 3. Filters (plain links and a GET form, no client JS required).
  await page.getByRole("link", { name: "Stick & puck" }).click();
  await page.waitForURL(/type=stick_puck/);
  const stickTypes = await pulseItems(page);
  check(stickTypes.length > 0 && stickTypes.every((t) => t === "stick_puck"), "Stick & puck chip filters", `${stickTypes.length} items`);
  await shot(page, "02-filter-stick-puck");
  await page.goto(`${base}/?type=public_skate`, { waitUntil: "networkidle" });
  const rinkValue = await page.$eval("select#rink", (sel) => [...sel.options].find((o) => /Adelard/.test(o.textContent ?? ""))?.value ?? "");
  await page.selectOption("select#rink", rinkValue);
  await page.getByRole("button", { name: "Show" }).click();
  await page.waitForURL(/rink=/);
  const rinkUrl = new URL(page.url());
  const rinkCards = await page.$$eval("[data-pulse-item]", (els) => els.map((el) => [el.getAttribute("data-pulse-item"), el.textContent ?? ""]));
  check(
    rinkUrl.searchParams.get("type") === "public_skate" && rinkCards.length > 0 && rinkCards.every(([t, txt]) => t === "public_skate" && /Adelard/.test(txt)),
    "rink filter keeps type and narrows to one rink",
    `${rinkCards.length} items at ${rinkUrl.search}`,
  );
  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const noJsPage = await noJs.newPage();
  await noJsPage.goto(`${base}/?type=sub`);
  const noJsTypes = await pulseItems(noJsPage);
  check(noJsTypes.length > 0 && noJsTypes.every((t) => t === "sub"), "?type=sub filters with JavaScript off", `${noJsTypes.length} items`);
  await noJs.close();

  // 4. A player offers to sub on a league sub post.
  await page.goto(`${base}/?type=sub`, { waitUntil: "networkidle" });
  await page.locator('[data-pulse-item="sub"] a').first().click();
  await page.waitForURL(/\/skates\//);
  check(/Offer to sub/.test((await page.textContent("#request h2")) ?? ""), "sub page asks to Offer to sub");
  await page.fill("#fullName", "Pat Example");
  await page.fill("#phone", "(401) 555-0142");
  const pay = page.locator('input[name="paymentMethod"][value="cash"]');
  if (await pay.count()) await pay.check();
  await shot(page, "03-sub-offer");
  await page.locator("#request button[type=submit]").click();
  await page.waitForURL(/\/request\//, { timeout: 20000 });
  check(/\/request\//.test(page.url()), "sub request submitted", page.url().replace(base, ""));
  await shot(page, "04-sub-request-sent");

  // 5. Captain posts a sub need, sees it on the Pulse, then marks it filled.
  const captain = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/New_York", deviceScaleFactor: 2 });
  const cap = await captain.newPage();
  cap.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(`${cap.url()}: ${msg.text()}`);
  });
  cap.on("pageerror", (err) => consoleErrors.push(`${cap.url()}: ${err.message}`));
  await cap.goto(`${base}/c/ricci`, { waitUntil: "networkidle" });
  await cap.fill("#identifier", "dana.ricci@openskate.demo");
  await cap.fill("#password", "demo-captain");
  await cap.getByRole("button", { name: "Sign in" }).click();
  await cap.waitForURL(/\/app/);
  await cap.goto(`${base}/app`, { waitUntil: "networkidle" });
  const allowance = (await cap.textContent('[data-testid="text-allowance"]').catch(() => "")) ?? "";
  check(/Texts this month: \d+ of 450\. Resets [A-Z][a-z]{2} 1\./.test(allowance), "captain sees monthly text allowance (450)", allowance.trim());
  await cap.goto(`${base}/app/subs/new`, { waitUntil: "networkidle" });
  const team = `E2E Wolves ${Date.now() % 10000}`;
  const when = new Date(Date.now() + 2 * 86400000);
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(when);
  await cap.fill("#team", team);
  const cranston = await cap.$eval("select#rinkId", (sel) => [...sel.options].find((o) => /Cranston/.test(o.textContent ?? ""))?.value ?? sel.options[0].value);
  await cap.selectOption("select#rinkId", cranston);
  await cap.fill("#startsAt", `${ymd}T21:15`);
  await cap.selectOption("select#role", "goalie");
  await cap.fill("#spots", "1");
  await cap.fill("#price", "15");
  await shot(cap, "05-captain-sub-form");
  await cap.getByRole("button", { name: "Post sub need" }).click();
  await cap.waitForURL(/\/app\/skates\//, { timeout: 20000 });
  const banner = cap.getByTestId("sub-banner");
  check(await banner.isVisible(), "captain lands on the sub post with its banner");
  await shot(cap, "06-captain-sub-posted");

  await page.goto(`${base}/?type=sub`, { waitUntil: "networkidle" });
  const listed = await page.locator('[data-pulse-item="sub"]', { hasText: team }).count();
  check(listed === 1, "new sub post shows on the Pulse", team);

  await banner.getByRole("button", { name: "Mark filled" }).click();
  await cap.waitForLoadState("networkidle");
  await cap.getByTestId("sub-banner").getByRole("button", { name: "Reopen" }).waitFor({ timeout: 15000 });
  check(true, "captain marked the sub filled");
  await page.goto(`${base}/?type=sub`, { waitUntil: "networkidle" });
  const after = await page.locator('[data-pulse-item="sub"]', { hasText: team }).count();
  check(after === 0, "filled sub leaves the Pulse");
  await shot(page, "07-home-after-filled");

  // 6. Old browse page still works.
  await page.goto(`${base}/skates`, { waitUntil: "networkidle" });
  check((await page.locator("body").textContent())?.includes("Open") ?? false, "/skates still renders");

  // 7. Ice for rent: a rink posts, it waits for review, the admin approves, then marks it booked.
  for (const u of ["/", "/ice"]) {
    await page.goto(`${base}${u}`, { waitUntil: "networkidle" });
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    check(w[0] <= w[1], `${u} fits a phone screen (no sideways scroll)`, `${w[0]} vs ${w[1]}`);
  }
  await page.goto(`${base}/ice`, { waitUntil: "networkidle" });
  const demoSlots = await page.locator("[data-ice-slot]").count();
  check(demoSlots === 2, "ice for rent lists open slots only (pending one hidden)", `${demoSlots} slots`);
  await shot(page, "09-ice-list");
  await page.goto(`${base}/ice/post`, { waitUntil: "networkidle" });
  const iceRink = await page.$eval("select#rinkId", (sel) => [...sel.options].find((o) => /Smithfield/.test(o.textContent ?? ""))?.value ?? sel.options[0].value);
  await page.selectOption("select#rinkId", iceRink);
  await page.fill("#startsAt", `${ymd}T22:30`);
  await page.fill("#minutes", "50");
  await page.fill("#price", "$300");
  await page.fill("#contactName", "E2E rink desk");
  await page.fill("#contact", "401-555-0199");
  await page.getByRole("button", { name: "Post open ice" }).click();
  await page.waitForURL(/\/ice\?notice=/, { timeout: 20000 });
  check((await page.locator("[data-ice-slot]").count()) === demoSlots, "a new post is not public until approved");
  const adminCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/New_York", deviceScaleFactor: 2 });
  const adm = await adminCtx.newPage();
  adm.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(`${adm.url()}: ${msg.text()}`);
  });
  adm.on("pageerror", (err) => consoleErrors.push(`${adm.url()}: ${err.message}`));
  await adm.goto(`${base}/admin`, { waitUntil: "networkidle" });
  await adm.fill("#email", "joseph.morel@openskate.demo");
  await adm.fill("#current-password", "demo-admin");
  await adm.getByRole("button", { name: "Sign in" }).click();
  await adm.getByRole("link", { name: /Ice for rent/ }).waitFor({ timeout: 20000 });
  await adm.goto(`${base}/admin/ice`, { waitUntil: "networkidle" });
  const mine = adm.locator('[data-admin-ice="pending"]', { hasText: "E2E rink desk" });
  check((await mine.count()) === 1, "admin sees the post waiting for review");
  await shot(adm, "10-admin-ice-review");
  await mine.getByRole("button", { name: "Approve" }).click();
  await adm.waitForURL(/notice=/);
  await page.goto(`${base}/ice`, { waitUntil: "networkidle" });
  const live = page.locator("[data-ice-slot]", { hasText: "Smithfield" });
  check((await live.count()) >= 1 && (await page.locator("[data-ice-slot]").count()) === demoSlots + 1, "approved slot goes live on /ice");
  check((await live.first().locator('a[href="tel:+14015550199"]').count()) === 1, "slot has a tap-to-call Contact to book");
  await adm.goto(`${base}/admin/ice`, { waitUntil: "networkidle" });
  await adm.locator('[data-admin-ice="open"]', { hasText: "E2E rink desk" }).getByRole("button", { name: "Mark booked" }).click();
  await adm.waitForURL(/notice=/);
  await page.goto(`${base}/ice`, { waitUntil: "networkidle" });
  check((await page.locator("[data-ice-slot]").count()) === demoSlots, "booked slot comes off /ice");
  await adminCtx.close();

  // Desktop look for the record.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  await shot(page, "08-home-desktop");

  check(consoleErrors.length === 0, "0 console errors", consoleErrors.join(" | ").slice(0, 800));
  await captain.close();
  await browser.close();
}

try {
  await main();
} catch (error) {
  failures.push(error instanceof Error ? error.message : String(error));
  console.error(error);
} finally {
  stopServer();
}
if (failures.length) {
  console.log(`PULSE-E2E FAIL (${failures.length}): ${failures.join("; ")}`);
  process.exit(1);
}
console.log("PULSE-E2E PASS");
process.exit(0);
