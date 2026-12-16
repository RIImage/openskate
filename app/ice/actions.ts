"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import type { ActionState } from "@/app/actions";
import { getRepo, RepoError } from "@/lib/repo";
import { buildIceSlot, parseIceStatus } from "@/shared/ice";
import { parseNyLocal } from "@/shared/time";

/** Pending posts allowed at once. Past this, new posts wait until an admin catches up. */
const MAX_PENDING = 50;

function draftFrom(formData: FormData) {
  return {
    rinkId: String(formData.get("rinkId") ?? ""),
    startsAt: parseNyLocal(String(formData.get("startsAt") ?? "")) ?? "",
    minutes: Number(formData.get("minutes") || 60),
    priceText: String(formData.get("price") ?? ""),
    contactName: String(formData.get("contactName") ?? ""),
    contact: String(formData.get("contact") ?? ""),
    notes: String(formData.get("notes") ?? ""),
  };
}

function readable(error: unknown): string {
  if (error instanceof RepoError || error instanceof Error) return error.message;
  return "Something went wrong. Try again.";
}

/** Rink staff post open ice. It waits for an admin before anyone sees it. Nobody is texted. */
export async function postIceSlot(_state: ActionState, formData: FormData): Promise<ActionState> {
  // Bots fill every field; people never see this one.
  if (String(formData.get("website") ?? "").trim()) redirect("/ice?notice=" + encodeURIComponent("Thanks. We'll review it shortly."));
  const repo = await getRepo();
  try {
    const row = buildIceSlot(draftFrom(formData), { status: "pending", source: "posted" });
    if ((await repo.countPendingIceSlots()) >= MAX_PENDING) return { error: "We're catching up on posts. Try again in a few hours." };
    await repo.createIceSlot(row);
  } catch (error) {
    unstable_rethrow(error);
    return { error: readable(error) };
  }
  revalidatePath("/admin/ice");
  redirect("/ice?notice=" + encodeURIComponent("Thanks. Open Skate checks each post, then it goes live on this page."));
}

async function admin() {
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || profile.role !== "admin") redirect("/admin");
  return repo;
}

function refresh() {
  revalidatePath("/admin/ice");
  revalidatePath("/ice");
}

/** Admin enters open ice directly: live right away. */
export async function addIceSlotAdmin(_state: ActionState, formData: FormData): Promise<ActionState> {
  const repo = await admin();
  try {
    await repo.createIceSlot(buildIceSlot(draftFrom(formData), { status: "open", source: "admin" }));
  } catch (error) {
    unstable_rethrow(error);
    return { error: readable(error) };
  }
  refresh();
  redirect("/admin/ice?notice=" + encodeURIComponent("Ice slot is live on /ice."));
}

const STATUS_NOTICE = { open: "Live on /ice.", booked: "Marked booked. It's off /ice.", hidden: "Hidden from /ice.", pending: "Moved back to pending." } as const;

export async function setIceSlotStatusAction(formData: FormData) {
  const repo = await admin();
  const id = String(formData.get("id") ?? "");
  const status = parseIceStatus(formData.get("status"));
  if (!id || !status) redirect("/admin/ice");
  let notice: string = STATUS_NOTICE[status];
  try {
    await repo.setIceSlotStatus(id, status);
  } catch (error) {
    unstable_rethrow(error);
    notice = readable(error);
  }
  refresh();
  redirect("/admin/ice?notice=" + encodeURIComponent(notice));
}

export async function deleteIceSlotAction(formData: FormData) {
  const repo = await admin();
  const id = String(formData.get("id") ?? "");
  let notice = "Deleted.";
  try {
    if (id) await repo.deleteIceSlot(id);
  } catch (error) {
    unstable_rethrow(error);
    notice = readable(error);
  }
  refresh();
  redirect("/admin/ice?notice=" + encodeURIComponent(notice));
}
