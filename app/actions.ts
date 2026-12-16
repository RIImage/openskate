"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { applicationFeeCents, appUrl, captainShareUrl } from "@/lib/env";
import { blastMessage, cancelMessage, inviteMessage, rinkLine, rosterTarget } from "@/lib/messages";
import { captainAllowance, notify, notifyAll, textsNeeded, type Outbound } from "@/lib/notify";
import { batchBlockedReason } from "@/shared/sms-allowance";
import { getRepo, RepoError } from "@/lib/repo";
import { setFlash } from "@/lib/session";
import { clearFlash } from "@/lib/session";
import { getStripe, stripeEnabled } from "@/lib/stripe";
import { summarizeDeliveries } from "@/shared/notify-rules";
import { paidClaimReply, paidClaimText } from "@/shared/charges";
import { blastText, captainRequestSms } from "@/shared/sms";
import { parsePaymentMethod } from "@/shared/payments";
import { captainRequestSubject, findSameSlot, parseGoaliePriceMode, parsePlayerRole, priceForRole, roleLabel, roleSpotLine } from "@/shared/roster";
import { dollarsToCents } from "@/shared/format";
import { addEasternDays, addMinutes, formatWhenShort, parseNyLocal } from "@/shared/time";
import { adminSignInError } from "@/shared/password-reset";
import { buildSubPost } from "@/shared/subs";
import { SKILL_LEVELS, type RosterStatus, type SkillLevel } from "@/shared/types";

export type ActionState = { error?: string } | null;

function message(error: unknown): string {
  if (error instanceof RepoError) return error.message;
  console.error(error);
  return "Something went wrong. Try again.";
}

async function captain() {
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "captain" && profile.role !== "admin")) redirect("/captains");
  return { repo, profile };
}

export async function loginCaptain(_state: ActionState, formData: FormData): Promise<ActionState> {
  const slug = String(formData.get("slug") ?? "");
  const token = String(formData.get("token") ?? "");
  const identifier = String(formData.get("identifier") ?? "");
  const password = String(formData.get("password") ?? "");
  const repo = await getRepo();
  const known = await repo.getCaptainBySlug(slug);
  const tokenOk = token.length === 0 || known?.inviteToken === token;
  if (!known || !tokenOk) return { error: "This captain link is not valid." };
  if (!known.active) return { error: "This captain account is paused. Ask the admin to turn it back on." };
  const profile = await repo.signIn(identifier, password);
  if (!profile || profile.id !== known.id) {
    if (profile) await repo.signOut();
    return { error: "That email and password don't match this captain." };
  }
  redirect("/app");
}

export async function loginAdmin(_state: ActionState, formData: FormData): Promise<ActionState> {
  const repo = await getRepo();
  const identifier = String(formData.get("email") ?? formData.get("identifier") ?? "");
  const password = String(formData.get("current-password") ?? formData.get("password") ?? "");
  const profile = await repo.signIn(identifier, password);
  const signInError = adminSignInError(profile);
  if (signInError) {
    if (profile) await repo.signOut();
    return { error: signInError };
  }
  redirect("/admin");
}

export async function changeOwnPassword(_state: ActionState, formData: FormData): Promise<ActionState> {
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || (profile.role !== "admin" && profile.role !== "captain")) redirect("/admin");
  const currentPassword = String(formData.get("current-password") ?? "");
  const newPassword = String(formData.get("new-password") ?? "");
  const confirmPassword = String(formData.get("confirm-password") ?? "");
  if (newPassword.length < 8) return { error: "Use at least 8 characters for the password." };
  if (newPassword !== confirmPassword) return { error: "New password and confirmation do not match." };
  try {
    await repo.changeOwnPassword(currentPassword, newPassword);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof RepoError) return { error: error.message };
    return { error: "Could not update the password." };
  }
  const next = profile.role === "admin" ? "/admin/password" : "/app/account";
  redirect(`${next}?notice=${encodeURIComponent("Password updated")}`);
}

export async function logout() {
  const repo = await getRepo();
  await repo.signOut();
  redirect("/");
}

export async function dismissFlash() {
  await clearFlash();
}

export async function createCaptainAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const repo = await getRepo();
  const admin = await repo.currentProfile();
  if (!admin || admin.role !== "admin") return { error: "Admin only." };
  const password = String(formData.get("password") ?? "");
  try {
    const profile = await repo.createCaptain({
      fullName: String(formData.get("fullName") ?? ""),
      email: String(formData.get("email") ?? ""),
      username: String(formData.get("username") ?? ""),
      password,
      phone: String(formData.get("phone") ?? ""),
    });
    if (!profile.username) return { error: "Captain was created without a link." };
    await setFlash({
      kind: "captain_created",
      name: profile.fullName,
      email: profile.email,
      password,
      link: await captainShareUrl(profile.username),
    });
  } catch (error) {
    return { error: message(error) };
  }
  redirect("/admin");
}

export async function resetCaptainPassword(formData: FormData) {
  const repo = await getRepo();
  const admin = await repo.currentProfile();
  if (!admin || admin.role !== "admin") redirect("/admin");
  const id = String(formData.get("id") ?? "");
  const password = String(formData.get("password") ?? "");
  try {
    const profile = await repo.resetCaptainPassword(id, password);
    await setFlash({ kind: "password_reset", name: profile.fullName, password });
  } catch (error) {
    redirect(`/admin?notice=${encodeURIComponent(message(error))}`);
  }
  redirect("/admin");
}

export async function setCaptainActive(formData: FormData) {
  const repo = await getRepo();
  const admin = await repo.currentProfile();
  if (!admin || admin.role !== "admin") redirect("/admin");
  const id = String(formData.get("id") ?? "");
  const active = String(formData.get("active") ?? "") === "true";
  try {
    await repo.setCaptainActive(id, active);
  } catch (error) {
    redirect(`/admin?notice=${encodeURIComponent(message(error))}`);
  }
  redirect("/admin");
}

export async function updateAccountNameEmail(formData: FormData) {
  const repo = await getRepo();
  const admin = await repo.currentProfile();
  if (!admin || admin.role !== "admin") redirect("/admin");
  const id = String(formData.get("id") ?? "");
  try {
    await repo.updateAccountNameEmail(id, {
      fullName: String(formData.get("fullName") ?? ""),
      email: String(formData.get("email") ?? ""),
    });
  } catch (error) {
    redirect(`/admin?notice=${encodeURIComponent(message(error))}`);
  }
  redirect("/admin");
}

function skateFields(formData: FormData) {
  const startsAt = parseNyLocal(String(formData.get("startsAt") ?? ""));
  const priceCents = dollarsToCents(String(formData.get("price") ?? ""));
  const goaliePriceMode = parseGoaliePriceMode(formData.get("goaliePriceMode"));
  const goaliePriceCents = goaliePriceMode === "custom" ? dollarsToCents(String(formData.get("goaliePrice") ?? "")) : 0;
  const skill = String(formData.get("skill") ?? "") as SkillLevel;
  return { startsAt, priceCents, goaliePriceMode, goaliePriceCents, skill, totalSpots: Number(formData.get("totalSpots")), goalieSpots: Number(formData.get("goalieSpots") ?? 0) };
}

export async function updateSkateAction(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  const fields = skateFields(formData);
  if (!fields.startsAt) redirect(`/app/skates/${skateId}/edit?notice=${encodeURIComponent("Pick a date and time.")}`);
  if (fields.priceCents === null || fields.goaliePriceCents === null) {
    redirect(`/app/skates/${skateId}/edit?notice=${encodeURIComponent("Enter prices in dollars.")}`);
  }
  if (!SKILL_LEVELS.includes(fields.skill)) redirect(`/app/skates/${skateId}/edit?notice=${encodeURIComponent("Pick a skill level.")}`);
  try {
    let rinkId = String(formData.get("rinkId") ?? "");
    if (rinkId === "new") {
      const rink = await repo.createRink({
        name: String(formData.get("rinkName") ?? ""),
        address: String(formData.get("rinkAddress") ?? ""),
        city: String(formData.get("rinkCity") ?? ""),
        region: String(formData.get("rinkRegion") ?? "RI"),
        lat: Number(formData.get("lat")),
        lng: Number(formData.get("lng")),
        createdBy: profile.id,
      });
      rinkId = rink.id;
    }
    await repo.updateSkate(skateId, profile.id, {
      title: String(formData.get("title") ?? ""),
      startsAt: fields.startsAt,
      endsAt: addMinutes(fields.startsAt, Number(formData.get("minutes") || 90)),
      rinkId,
      groupId: String(formData.get("groupId") ?? "") || null,
      priceCents: fields.priceCents,
      totalSpots: fields.totalSpots,
      goalieSpots: fields.goalieSpots,
      goaliePriceCents: fields.goaliePriceCents,
      goaliePriceMode: fields.goaliePriceMode,
      skillLevel: fields.skill,
      notes: String(formData.get("notes") ?? ""),
      paymentInstructions: String(formData.get("paymentInstructions") ?? ""),
      openToPublic: formData.get("openToPublic") === "on",
      openGoaliesToPublic: formData.get("openGoalies") === "on",
    });
  } catch (error) {
    unstable_rethrow(error);
    redirect(`/app/skates/${skateId}/edit?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath(`/app/skates/${skateId}`);
  redirect(`/app/skates/${skateId}`);
}

export async function copySkateNextWeekAction(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  if (formData.get("confirm") !== "yes") {
    redirect(`/app/skates/${skateId}?notice=${encodeURIComponent("Confirm before copying this skate to next week.")}`);
  }
  try {
    const source = await repo.getSkate(skateId);
    if (!source || (profile.role !== "admin" && source.captainId !== profile.id)) redirect("/app");
    const existing = findSameSlot(await repo.listCaptainSkates(source.captainId), {
      rinkId: source.rinkId,
      startsAt: addEasternDays(source.startsAt, 7),
    });
    if (existing) {
      redirect(`/app/skates/${existing.id}?notice=${encodeURIComponent("Next week's skate already exists. Opened it instead of making another.")}`);
    }
    const skate = await repo.copySkateNextWeek(skateId, profile.id);
    revalidatePath("/app");
    revalidatePath("/");
    redirect(`/app/skates/${skate.id}?notice=${encodeURIComponent("Created next week's skate. Nobody was texted.")}`);
  } catch (error) {
    unstable_rethrow(error);
    redirect(`/app/skates/${skateId}?notice=${encodeURIComponent(message(error))}`);
  }
}

export async function deleteSkateAction(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  if (formData.get("confirm") !== "yes") {
    redirect(`/app/skates/${skateId}?notice=${encodeURIComponent("Confirm before deleting this skate.")}`);
  }
  try {
    await repo.deleteSkate(skateId, profile.id);
  } catch (error) {
    redirect(`/app/skates/${skateId}?notice=${encodeURIComponent(message(error))}`);
  }
  redirect(profile.role === "admin" ? "/admin" : "/app");
}

export async function createSkateAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const { repo, profile } = await captain();
  const startsAt = parseNyLocal(String(formData.get("startsAt") ?? ""));
  if (!startsAt) return { error: "Pick a date and time." };
  const priceCents = dollarsToCents(String(formData.get("price") ?? ""));
  if (priceCents === null) return { error: "Enter a price in dollars." };
  const goaliePriceMode = parseGoaliePriceMode(formData.get("goaliePriceMode"));
  const goaliePriceCents = goaliePriceMode === "custom" ? dollarsToCents(String(formData.get("goaliePrice") ?? "")) : 0;
  if (goaliePriceCents === null) return { error: "Enter a custom goalie price." };
  const totalSpots = Number(formData.get("totalSpots"));
  const goalieSpots = Number(formData.get("goalieSpots") ?? 0);
  const skill = String(formData.get("skill") ?? "") as SkillLevel;
  if (!SKILL_LEVELS.includes(skill)) return { error: "Pick a skill level." };
  let rinkId = String(formData.get("rinkId") ?? "");
  try {
    if (rinkId === "new") {
      const lat = Number(formData.get("lat"));
      const lng = Number(formData.get("lng"));
      const rink = await repo.createRink({
        name: String(formData.get("rinkName") ?? ""),
        address: String(formData.get("rinkAddress") ?? ""),
        city: String(formData.get("rinkCity") ?? ""),
        region: String(formData.get("rinkRegion") ?? "RI"),
        lat,
        lng,
        createdBy: profile.id,
      });
      rinkId = rink.id;
    }
    const groupId = String(formData.get("groupId") ?? "") || null;
    const skate = await repo.createSkate({
      captainId: profile.id,
      groupId,
      rinkId,
      title: String(formData.get("title") ?? ""),
      startsAt,
      endsAt: addMinutes(startsAt, Number(formData.get("minutes") || 90)),
      priceCents,
      totalSpots,
      goalieSpots,
      goaliePriceCents,
      goaliePriceMode,
      skillLevel: skill,
      notes: String(formData.get("notes") ?? ""),
      openToPublic: formData.get("openToPublic") === "on",
      openGoaliesToPublic: formData.get("openGoalies") === "on",
      addRegulars: formData.get("addRegulars") === "on",
    });
    revalidatePath("/app");
    redirect(`/app/skates/${skate.id}`);
  } catch (error) {
    unstable_rethrow(error);
    return { error: message(error) };
  }
}

export async function saveTeamBuilder(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  const back = `/app/skates/${skateId}/builder`;
  let payload: {
    teams: Array<{ id: string; name: string; jerseyColor: string }>;
    created: Array<{ key: string; name: string; jerseyColor: string }>;
    assignments: Array<{ rosterId: string; teamKey: string | null }>;
  };
  try {
    const parsed = JSON.parse(String(formData.get("payload") ?? "")) as typeof payload;
    if (!Array.isArray(parsed.teams) || !Array.isArray(parsed.created) || !Array.isArray(parsed.assignments)) {
      throw new Error("bad");
    }
    payload = parsed;
  } catch {
    redirect(`${back}?notice=${encodeURIComponent("Those team moves could not be read.")}`);
  }
  try {
    const roster = await repo.listRoster(skateId);
    const known = new Map(roster.map((row) => [row.id, row]));
    for (const team of payload.teams) {
      await repo.renameSkateTeam(skateId, profile.id, team.id, team.name, team.jerseyColor);
    }
    const ids = new Map<string, string>();
    for (const team of payload.created) {
      const created = await repo.addSkateTeam(skateId, profile.id, team.name, team.jerseyColor);
      ids.set(team.key, created.id);
    }
    for (const move of payload.assignments) {
      const current = known.get(move.rosterId);
      if (!current || current.status === "out") continue;
      const teamId = move.teamKey ? (ids.get(move.teamKey) ?? move.teamKey) : null;
      const keepCaptain = Boolean(teamId) && current.isTeamCaptain && current.teamId === teamId;
      await repo.setRosterAssignment(move.rosterId, profile.id, teamId, keepCaptain);
    }
  } catch (error) {
    unstable_rethrow(error);
    redirect(`${back}?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath(`/app/skates/${skateId}`);
  revalidatePath(back);
  redirect(`${back}?notice=${encodeURIComponent("Teams saved. Nobody was texted.")}`);
}

export async function addSkateTeam(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  try {
    await repo.addSkateTeam(skateId, profile.id, String(formData.get("name") ?? ""), String(formData.get("jerseyColor") ?? ""));
  } catch (error) {
    redirect(`/app/skates/${skateId}?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath(`/app/skates/${skateId}`);
}

export async function removeSkateTeam(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  try {
    await repo.removeSkateTeam(skateId, profile.id, String(formData.get("teamId") ?? ""));
  } catch (error) {
    redirect(`/app/skates/${skateId}?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath(`/app/skates/${skateId}`);
}

export async function setOpenGoalies(formData: FormData) {
  const { repo, profile } = await captain();
  const id = String(formData.get("skateId") ?? "");
  await repo.setOpenGoalies(id, profile.id, formData.get("open") === "true");
  revalidatePath(`/app/skates/${id}`);
  revalidatePath("/");
  revalidatePath("/skates");
}

export async function setSkateGoalies(formData: FormData) {
  const { repo, profile } = await captain();
  const id = String(formData.get("skateId") ?? "");
  const goalieSpots = Number(formData.get("goalieSpots"));
  const goaliePriceMode = parseGoaliePriceMode(formData.get("goaliePriceMode"));
  const goaliePriceCents = goaliePriceMode === "custom" ? dollarsToCents(String(formData.get("goaliePrice") ?? "")) : 0;
  if (goaliePriceCents === null) {
    redirect(`/app/skates/${id}?notice=${encodeURIComponent("Enter a custom goalie price.")}`);
  }
  try {
    await repo.setSkateGoalies(id, profile.id, goalieSpots, goaliePriceCents, goaliePriceMode);
  } catch (error) {
    redirect(`/app/skates/${id}?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath(`/app/skates/${id}`);
  revalidatePath("/");
}

export async function setSkatePublic(formData: FormData) {
  const { repo, profile } = await captain();
  const id = String(formData.get("skateId") ?? "");
  await repo.setSkatePublic(id, profile.id, formData.get("open") === "true");
  revalidatePath(`/app/skates/${id}`);
  revalidatePath("/");
  revalidatePath("/skates");
}

export async function setSkateStatus(formData: FormData) {
  const { repo, profile } = await captain();
  const id = String(formData.get("skateId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (status !== "cancelled" && status !== "scheduled" && status !== "completed") return;
  if (status === "cancelled" && formData.get("confirm") !== "yes") {
    redirect(`/app/skates/${id}?notice=${encodeURIComponent("Confirm before cancelling. Cancelling texts the whole roster.")}`);
  }
  const before = await repo.getSkate(id);
  if (!before || (profile.role !== "admin" && before.captainId !== profile.id)) redirect("/app");
  await repo.setSkateStatus(id, profile.id, status);
  revalidatePath(`/app/skates/${id}`);
  revalidatePath("/");
  if (status !== "cancelled" || before.status === "cancelled") return;
  const rink = await repo.getRink(before.rinkId);
  const roster = await repo.listRoster(id);
  if (!rink || roster.length === 0) {
    const note = roster.length === 0 ? "Cancelled. Nobody is on this skate." : "Cancelled.";
    redirect(`/app/skates/${id}?notice=${encodeURIComponent(note)}`);
  }
  const messages = [];
  for (const row of roster) {
    const target = await rosterTarget(repo, row);
    messages.push(await cancelMessage({ ...target, roster: row, skate: before, rink }));
  }
  // A cancellation always goes out. Past the allowance, players get it by email when they have one.
  const logs = await notifyAll(messages, { captainId: before.captainId });
  const missed = logs.filter((log) => log.error === "Captain's monthly text limit reached").length;
  const limitNote = missed ? ` ${missed} player${missed === 1 ? " wasn't" : "s weren't"} texted: monthly text limit reached. Tell them yourself.` : "";
  redirect(`/app/skates/${id}?notice=${encodeURIComponent(`Cancelled. ${summarizeDeliveries(logs)}.${limitNote}`)}`);
}

export async function addContactToRoster(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  try {
    await repo.addContactToRoster(skateId, profile.id, String(formData.get("contactId") ?? ""));
  } catch (error) {
    redirect(`/app/skates/${skateId}?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath(`/app/skates/${skateId}`);
}

export async function addManualRoster(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  try {
    await repo.addManualRoster(skateId, profile.id, {
      fullName: String(formData.get("fullName") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      role: parsePlayerRole(formData.get("role")),
    });
  } catch (error) {
    redirect(`/app/skates/${skateId}?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath(`/app/skates/${skateId}`);
}

export async function setRosterStatus(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  const status = String(formData.get("status") ?? "") as RosterStatus;
  if (status !== "in" && status !== "out" && status !== "pending") return;
  await repo.setRosterStatus(String(formData.get("rosterId") ?? ""), profile.id, status);
  revalidatePath(`/app/skates/${skateId}`);
  revalidatePath("/");
}

export async function setRosterRole(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  const role = parsePlayerRole(formData.get("role"));
  await repo.setRosterRole(String(formData.get("rosterId") ?? ""), profile.id, role);
  revalidatePath(`/app/skates/${skateId}`);
  revalidatePath("/");
}

export async function saveAssignment(formData: FormData) {
  const { repo, profile } = await captain();
  const rosterId = String(formData.get("rosterId") ?? "");
  const skateId = String(formData.get("skateId") ?? "");
  const teamId = String(formData.get("teamId") ?? "") || null;
  const wantsCaptain = formData.get("teamCaptain") === "on";
  if (wantsCaptain && !teamId) {
    redirect(`/app/skates/${skateId}?notice=${encodeURIComponent("Pick a team before naming a team captain.")}`);
  }
  await repo.setRosterAssignment(rosterId, profile.id, teamId, wantsCaptain);
  revalidatePath(`/app/skates/${skateId}`);
}

/**
 * Invites, link resends and blasts go out whole or not at all: if the batch would take the skate's
 * captain past the monthly text allowance, nothing is sent and the captain is told why.
 */
async function sendWithinAllowance(captainId: string, messages: Outbound[], back: string) {
  const blocked = batchBlockedReason(textsNeeded(messages), await captainAllowance(captainId));
  if (blocked) redirect(`${back}?notice=${encodeURIComponent(blocked)}`);
  return notifyAll(messages, { captainId });
}

export async function sendInvites(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  const skate = await repo.getSkate(skateId);
  if (!skate || (profile.role !== "admin" && skate.captainId !== profile.id)) redirect("/app");
  const rink = await repo.getRink(skate.rinkId);
  if (!rink) redirect("/app");
  const roster = await repo.listRoster(skateId);
  const teams = await repo.listTeams(skateId);
  const messages = [];
  for (const row of roster) {
    if (row.status === "out") continue;
    const target = await rosterTarget(repo, row);
    messages.push(await inviteMessage({ ...target, roster: row, skate, rink, teams, profileInstructions: profile.paymentInstructions }));
  }
  const logs = await sendWithinAllowance(skate.captainId, messages, `/app/skates/${skateId}`);
  redirect(`/app/skates/${skateId}?notice=${encodeURIComponent(summarizeDeliveries(logs))}`);
}

export async function sendSkateBlast(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  const body = blastText(String(formData.get("body") ?? ""));
  if (formData.get("confirm") !== "yes") {
    redirect(`/app/skates/${skateId}?notice=${encodeURIComponent("Confirm before texting the roster.")}`);
  }
  if (!body) {
    redirect(`/app/skates/${skateId}?notice=${encodeURIComponent("Write a message to text the roster.")}`);
  }
  const skate = await repo.getSkate(skateId);
  if (!skate || (profile.role !== "admin" && skate.captainId !== profile.id)) redirect("/app");
  const rink = await repo.getRink(skate.rinkId);
  if (!rink) redirect("/app");
  // Players marked Out already said no; don't text them the teams.
  const roster = (await repo.listRoster(skateId)).filter((row) => row.status !== "out");
  if (!roster.length) {
    redirect(`/app/skates/${skateId}?notice=${encodeURIComponent("Nobody on this skate is In or Pending.")}`);
  }
  const messages = [];
  for (const row of roster) {
    const target = await rosterTarget(repo, row);
    messages.push(await blastMessage({ ...target, roster: row, skate, rink, body }));
  }
  const logs = await sendWithinAllowance(skate.captainId, messages, `/app/skates/${skateId}`);
  redirect(`/app/skates/${skateId}?notice=${encodeURIComponent(summarizeDeliveries(logs))}`);
}

/** Re-send one player's personal confirm link, for "I never got my link". */
export async function sendRosterLinkAction(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  const rosterId = String(formData.get("rosterId") ?? "");
  const skate = await repo.getSkate(skateId);
  if (!skate || (profile.role !== "admin" && skate.captainId !== profile.id)) redirect("/app");
  const rink = await repo.getRink(skate.rinkId);
  if (!rink) redirect("/app");
  const [roster, teams] = await Promise.all([repo.listRoster(skateId), repo.listTeams(skateId)]);
  const row = roster.find((entry) => entry.id === rosterId);
  if (!row) redirect(`/app/skates/${skateId}?notice=${encodeURIComponent("That player is not on this skate.")}`);
  const target = await rosterTarget(repo, row);
  const logs = await sendWithinAllowance(
    skate.captainId,
    [await inviteMessage({ ...target, roster: row, skate, rink, teams, profileInstructions: profile.paymentInstructions })],
    `/app/skates/${skateId}`,
  );
  redirect(`/app/skates/${skateId}?notice=${encodeURIComponent(`${row.fullName}: ${summarizeDeliveries(logs)}`)}`);
}

export async function createGroupAction(formData: FormData) {
  const { repo, profile } = await captain();
  try {
    await repo.createGroup(profile.id, String(formData.get("name") ?? ""), formData.get("weekly") === "on");
  } catch (error) {
    redirect(`/app/contacts?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath("/app/contacts");
}

export async function setGroupReminder(formData: FormData) {
  const { repo, profile } = await captain();
  await repo.setGroupReminder(String(formData.get("groupId") ?? ""), profile.id, formData.get("enabled") === "true");
  revalidatePath("/app/contacts");
}

export async function sendWeeklyNow() {
  await captain();
  redirect(`/app/contacts?notice=${encodeURIComponent("Weekly reminders are off. Nothing was texted or emailed.")}`);
}

function positionIsGoalie(formData: FormData): boolean {
  return String(formData.get("position") ?? "") === "goalie";
}

export async function createContactAction(formData: FormData) {
  const { repo, profile } = await captain();
  try {
    await repo.createContact({
      captainId: profile.id,
      groupId: String(formData.get("groupId") ?? "") || null,
      fullName: String(formData.get("fullName") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      isRegular: formData.get("isRegular") === "on",
      isGoalie: positionIsGoalie(formData),
    });
  } catch (error) {
    redirect(`/app/contacts?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath("/app/contacts");
}

export async function updateContactAction(formData: FormData) {
  const { repo, profile } = await captain();
  try {
    await repo.updateContact({
      id: String(formData.get("contactId") ?? ""),
      captainId: profile.id,
      fullName: String(formData.get("fullName") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      isGoalie: positionIsGoalie(formData),
    });
  } catch (error) {
    redirect(`/app/contacts?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath("/app/contacts");
}

export async function setContactGoalie(formData: FormData) {
  const { repo, profile } = await captain();
  await repo.setContactGoalie(
    String(formData.get("contactId") ?? ""),
    profile.id,
    formData.get("isGoalie") === "true",
  );
  revalidatePath("/app/contacts");
}

export async function setContactRegular(formData: FormData) {
  const { repo, profile } = await captain();
  await repo.setContactRegular(
    String(formData.get("contactId") ?? ""),
    profile.id,
    formData.get("isRegular") === "true",
  );
  revalidatePath("/app/contacts");
}

export async function markRequestsSeen() {
  const { repo, profile } = await captain();
  await repo.markRequestsSeen(profile.id);
  revalidatePath("/app", "layout");
}

export async function decideJoin(formData: FormData) {
  const { repo, profile } = await captain();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (status !== "approved" && status !== "declined") return;
  try {
    const placeAs = formData.get("asRole") ? parsePlayerRole(formData.get("asRole")) : null;
    await repo.setJoinStatus(id, profile.id, status, String(formData.get("teamId") ?? "") || null, placeAs);
  } catch (error) {
    redirect(`/app/requests?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath("/app/requests");
  redirect("/app/requests");
}

export async function requestJoin(_state: ActionState, formData: FormData): Promise<ActionState> {
  const repo = await getRepo();
  const skateId = String(formData.get("skateId") ?? "");
  const role = parsePlayerRole(formData.get("role"));
  const paymentMethod = parsePaymentMethod(formData.get("paymentMethod"));
  const teamId = String(formData.get("teamId") ?? "") || null;
  try {
    const skateForPrice = await repo.getSkate(skateId);
    if (!skateForPrice) return { error: "That skate is not open." };
    const price = priceForRole(skateForPrice, role);
    if (price > 0 && !paymentMethod) return { error: "Choose cash or Venmo." };
    const { request, created } = await repo.createJoinRequest({
      skateId,
      fullName: String(formData.get("fullName") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      paymentMethod: price > 0 ? paymentMethod : null,
      teamId,
      role,
    });
    if (created) {
      const skate = await repo.getSkate(skateId);
      const rink = skate ? await repo.getRink(skate.rinkId) : null;
      const captainProfile = skate ? await repo.staffById(skate.captainId) : null;
      if (skate && rink && captainProfile) {
        const reviewUrl = `${await appUrl()}/app/requests`;
        const whenShort = formatWhenShort(skate.startsAt);
        await notify({
          template: "join_received_captain",
          toEmail: captainProfile.email,
          toPhone: captainProfile.phone,
          emailOptOut: captainProfile.emailOptOut,
          subject: captainRequestSubject(request.role, request.fullName, whenShort),
          smsBody: captainRequestSms({
            role: request.role,
            name: request.fullName,
            whenShort,
            title: skate.title,
            reviewUrl,
          }),
          text: `${request.fullName} (${request.phone ?? request.email ?? "no contact"}) wants a ${roleLabel(request.role).toLowerCase()} spot at ${skate.title}, ${formatSafe(skate.startsAt)} at ${rink.name}. ${roleSpotLine(request.role, priceForRole(skate, request.role))} Review: ${reviewUrl}`,
          html: `<p>${request.fullName} wants a ${roleLabel(request.role).toLowerCase()} spot at ${skate.title}. ${roleSpotLine(request.role, priceForRole(skate, request.role))}</p><p><a href="${reviewUrl}">Review requests</a></p>`,
          skateId: skate.id,
          metadata: { unsubscribeUrl: `${await appUrl()}/unsubscribe/${captainProfile.unsubscribeToken}` },
        });
      }
    }
    redirect(`/request/${request.viewToken}`);
  } catch (error) {
    unstable_rethrow(error);
    return { error: message(error) };
  }
}

function formatSafe(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export async function claimPaid(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const repo = await getRepo();
  const bundle = await repo.getConfirmBundle(token);
  if (!bundle) redirect(`/confirm/${token}?notice=${encodeURIComponent("This confirm link is not valid.")}`);
  const due = await repo.dueForRoster(bundle.entry.id);
  if (due.totalCents <= 0) {
    redirect(`/confirm/${token}?notice=${encodeURIComponent("Nothing is owed on this link.")}`);
  }
  const captainProfile = await repo.staffById(bundle.skate.captainId);
  if (captainProfile) {
    const reviewUrl = `${await appUrl()}/app/balances`;
    await notify({
      template: "payment_claim",
      toEmail: captainProfile.email,
      toPhone: captainProfile.phone,
      emailOptOut: captainProfile.emailOptOut,
      subject: `${bundle.entry.fullName} says they paid`,
      text: paidClaimText({ playerName: bundle.entry.fullName, owedCents: due.totalCents, reviewUrl }),
      html: `<p>${paidClaimText({ playerName: bundle.entry.fullName, owedCents: due.totalCents, reviewUrl })}</p>`,
      smsBody: paidClaimText({ playerName: bundle.entry.fullName, owedCents: due.totalCents, reviewUrl }),
      skateId: bundle.skate.id,
      rosterId: bundle.entry.id,
    });
  }
  redirect(`/confirm/${token}?notice=${encodeURIComponent(paidClaimReply(bundle.captainName, due.totalCents))}`);
}

export async function confirmChoice(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const status = String(formData.get("status") ?? "") as RosterStatus;
  if (status !== "in" && status !== "out") return;
  const repo = await getRepo();
  const preview = await repo.getConfirmBundle(token);
  if (!preview) redirect(`/confirm/${token}?notice=${encodeURIComponent("This confirm link is not valid.")}`);
  const owed = preview.entry.paymentStatus === "season" ? 0 : priceForRole(preview.skate, preview.entry.role);
  const paymentMethod = status === "in" && owed > 0 ? parsePaymentMethod(formData.get("paymentMethod")) : null;
  if (status === "in" && owed > 0 && !paymentMethod) {
    redirect(`/confirm/${token}?notice=${encodeURIComponent("Choose cash or Venmo before you confirm in.")}`);
  }
  try {
    await repo.setRosterStatusByToken(token, status, paymentMethod);
  } catch (error) {
    unstable_rethrow(error);
    redirect(`/confirm/${token}?notice=${encodeURIComponent(message(error))}`);
  }
  redirect(`/confirm/${token}?notice=${encodeURIComponent(status === "in" ? "You're in." : "You're out.")}`);
}

export async function remindUnpaid() {
  await captain();
  redirect(`/app/balances?notice=${encodeURIComponent("Payment reminders are off. Nothing was texted or emailed.")}`);
}

export async function setChargeStatusAction(formData: FormData) {
  const { repo, profile } = await captain();
  const status = String(formData.get("status") ?? "");
  if (status !== "paid" && status !== "waived" && status !== "unpaid") return;
  const chargeId = String(formData.get("chargeId") ?? "");
  const contactId = String(formData.get("contactId") ?? "");
  try {
    if (formData.get("settle") === "1" && contactId) await repo.settleContactBalance(profile.id, contactId, status === "unpaid" ? "paid" : status);
    else if (chargeId) await repo.setChargeStatus(profile.id, chargeId, status);
  } catch (error) {
    redirect(`/app/balances?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath("/app/balances");
  revalidatePath("/app");
}

export async function setRosterPayment(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  const status = String(formData.get("paymentStatus") ?? "");
  if (status !== "paid" && status !== "unpaid" && status !== "season") return;
  await repo.setRosterPayment(String(formData.get("rosterId") ?? ""), profile.id, status);
  revalidatePath(`/app/skates/${skateId}`);
}

export async function saveCaptainPhone(formData: FormData) {
  const { repo, profile } = await captain();
  try {
    await repo.setCaptainPhone(profile.id, String(formData.get("phone") ?? ""));
  } catch (error) {
    redirect(`/app/account?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath("/app/account");
}

export async function savePaymentInstructions(formData: FormData) {
  const { repo, profile } = await captain();
  await repo.setPaymentInstructions(profile.id, String(formData.get("instructions") ?? "").slice(0, 800));
  revalidatePath("/app/account");
}

export async function saveSkatePaymentInstructions(formData: FormData) {
  const { repo, profile } = await captain();
  const skateId = String(formData.get("skateId") ?? "");
  await repo.setSkatePaymentInstructions(skateId, profile.id, String(formData.get("instructions") ?? "").slice(0, 800));
  revalidatePath(`/app/skates/${skateId}`);
}

export async function setEmailOptOut(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const optedOut = formData.get("optedOut") === "true";
  const repo = await getRepo();
  const result = await repo.unsubscribe(token, optedOut);
  if (!result.found) redirect(`/unsubscribe/${token}?done=missing`);
  redirect(`/unsubscribe/${token}?done=${optedOut ? "1" : "0"}`);
}

export async function startCheckout(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  if (!stripeEnabled()) {
    redirect(
      `/request/${token}?notice=${encodeURIComponent("Card checkout is off. Pay cash at the rink, or Venmo the captain. They mark you paid.")}`,
    );
  }
  const repo = await getRepo();
  const bundle = await repo.getJoinBundle(token);
  if (!bundle?.roster || bundle.request.status !== "approved") redirect(`/request/${token}`);
  const amount = priceForRole(bundle.skate, bundle.roster.role);
  if (bundle.roster.paymentStatus === "paid" || amount === 0) {
    if (amount === 0 && bundle.roster.paymentStatus !== "paid" && bundle.roster.paymentStatus !== "waived") {
      const payment = await repo.createPayment({
        skateId: bundle.skate.id,
        rosterId: bundle.roster.id,
        joinRequestId: bundle.request.id,
        guestSkaterId: bundle.request.guestSkaterId,
        amountCents: 0,
        applicationFeeCents: 0,
        captainStripeAccountId: null,
      });
      await repo.markPaymentPaid(payment.id);
    }
    redirect(`/request/${token}?paid=1`);
  }
  const connect = await repo.getConnect(bundle.skate.captainId);
  const fee = applicationFeeCents(amount);
  const payment = await repo.createPayment({
    skateId: bundle.skate.id,
    rosterId: bundle.roster.id,
    joinRequestId: bundle.request.id,
    guestSkaterId: bundle.request.guestSkaterId,
    amountCents: amount,
    applicationFeeCents: fee,
    captainStripeAccountId: connect?.stripeAccountId ?? null,
  });
  const stripe = getStripe();
  if (!stripe || !connect?.chargesEnabled) redirect(`/pay/mock/${payment.id}?token=${encodeURIComponent(token)}`);
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    ...(bundle.request.email ? { customer_email: bundle.request.email } : {}),
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: amount,
          product_data: { name: bundle.skate.title, description: rinkLine(bundle.rink) },
        },
      },
    ],
    payment_intent_data: {
      ...(fee > 0 ? { application_fee_amount: fee } : {}),
      transfer_data: { destination: connect.stripeAccountId },
    },
    success_url: `${(await appUrl())}/request/${token}?paid=1`,
    cancel_url: `${(await appUrl())}/request/${token}?canceled=1`,
    metadata: { payment_id: payment.id, roster_id: bundle.roster.id },
  });
  if (session.id) await repo.attachCheckout(payment.id, session.id);
  if (!session.url) redirect(`/request/${token}?notice=${encodeURIComponent("Stripe did not open checkout.")}`);
  redirect(session.url);
}

export async function completeMockPayment(formData: FormData) {
  const repo = await getRepo();
  const paymentId = String(formData.get("paymentId") ?? "");
  const token = String(formData.get("token") ?? "");
  await repo.markPaymentPaid(paymentId);
  redirect(`/request/${token}?paid=1`);
}

export async function startConnect() {
  const { repo, profile } = await captain();
  if (!stripeEnabled()) {
    redirect("/app/account?notice=" + encodeURIComponent("Stripe payouts are off. Players pay cash or Venmo using the handle on your account."));
  }
  const stripe = getStripe();
  if (!stripe) {
    await repo.saveConnect({
      captainId: profile.id,
      stripeAccountId: `acct_demo_${profile.id.slice(0, 8)}`,
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
    });
    redirect("/app/connect?notice=Demo+payouts+are+on.+Add+Stripe+keys+to+use+a+real+Connect+account.");
  }
  let account = await repo.getConnect(profile.id);
  if (!account) {
    const created = await stripe.accounts.create({
      type: "express",
      email: profile.email,
      capabilities: {
        card_payments: { requested: true },
        transfers: { requested: true },
      },
      metadata: { captain_id: profile.id },
    });
    account = await repo.saveConnect({
      captainId: profile.id,
      stripeAccountId: created.id,
      chargesEnabled: Boolean(created.charges_enabled),
      payoutsEnabled: Boolean(created.payouts_enabled),
      detailsSubmitted: Boolean(created.details_submitted),
    });
  }
  const link = await stripe.accountLinks.create({
    account: account.stripeAccountId,
    refresh_url: `${(await appUrl())}/app/connect?refresh=1`,
    return_url: `${(await appUrl())}/app/connect?return=1`,
    type: "account_onboarding",
  });
  redirect(link.url);
}

export async function refreshConnect() {
  const { repo, profile } = await captain();
  const stripe = getStripe();
  const account = await repo.getConnect(profile.id);
  if (!stripe || !account) return;
  const remote = await stripe.accounts.retrieve(account.stripeAccountId);
  await repo.updateConnectFlags(account.stripeAccountId, {
    chargesEnabled: Boolean(remote.charges_enabled),
    payoutsEnabled: Boolean(remote.payouts_enabled),
    detailsSubmitted: Boolean(remote.details_submitted),
  });
}

export async function createSubPostAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const { repo, profile } = await captain();
  const startsAt = parseNyLocal(String(formData.get("startsAt") ?? ""));
  const minutes = Number(formData.get("minutes") || 60);
  const priceRaw = String(formData.get("price") ?? "").trim();
  const priceCents = priceRaw ? dollarsToCents(priceRaw) : null;
  if (priceRaw && priceCents === null) return { error: "Enter a price in dollars, or leave it blank if subs play free." };
  const built = buildSubPost({
    team: String(formData.get("team") ?? ""),
    rinkId: String(formData.get("rinkId") ?? ""),
    startsAt,
    endsAt: startsAt && Number.isFinite(minutes) && minutes >= 15 && minutes <= 240 ? addMinutes(startsAt, minutes) : null,
    role: parsePlayerRole(formData.get("role")),
    spots: Number(formData.get("spots")),
    skillLevel: String(formData.get("skill") ?? ""),
    priceCents,
    note: String(formData.get("note") ?? ""),
  });
  if (!built.ok) return { error: built.error };
  try {
    const skate = await repo.createSubPost(profile.id, built.fields);
    revalidatePath("/");
    revalidatePath("/app");
    revalidatePath("/skates");
    redirect(`/app/skates/${skate.id}?notice=${encodeURIComponent("Sub post is live on the Rink Pulse. Requests land in your inbox.")}`);
  } catch (error) {
    unstable_rethrow(error);
    return { error: message(error) };
  }
}

/** A sub post is filled by closing its public spots; reopening opens whichever kind it asked for. */
export async function setSubFilled(formData: FormData) {
  const { repo, profile } = await captain();
  const id = String(formData.get("skateId") ?? "");
  const filled = formData.get("filled") === "true";
  const skate = await repo.getSkate(id);
  if (!skate || skate.kind !== "sub" || (profile.role !== "admin" && skate.captainId !== profile.id)) redirect("/app");
  try {
    await repo.setSkatePublic(id, profile.id, filled ? false : skate.totalSpots > 0);
    await repo.setOpenGoalies(id, profile.id, filled ? false : skate.goalieSpots > 0);
  } catch (error) {
    redirect(`/app/skates/${id}?notice=${encodeURIComponent(message(error))}`);
  }
  revalidatePath(`/app/skates/${id}`);
  revalidatePath("/");
  revalidatePath("/skates");
  redirect(`/app/skates/${id}?notice=${encodeURIComponent(filled ? "Marked filled. It's off the Rink Pulse." : "Reopened on the Rink Pulse.")}`);
}
