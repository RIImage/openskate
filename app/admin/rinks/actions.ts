"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import type { ActionState } from "@/app/actions";
import { getRepo, RepoError } from "@/lib/repo";
import { runRinkScrape } from "@/lib/rink-scrape";
import { parseSessionKind } from "@/shared/rink-sessions";
import { addMinutes, parseNyLocal } from "@/shared/time";

async function admin() {
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || profile.role !== "admin") redirect("/admin");
  return repo;
}

function back(notice: string): never {
  redirect(`/admin/rinks?notice=${encodeURIComponent(notice)}`);
}

function refresh() {
  revalidatePath("/admin/rinks");
  revalidatePath("/");
}

export async function refreshRinkSchedules(formData: FormData) {
  const repo = await admin();
  const rinkId = String(formData.get("rinkId") ?? "") || null;
  let summary: string;
  try {
    const results = await runRinkScrape(repo, { rinkIds: rinkId ? [rinkId] : undefined });
    const ok = results.filter((row) => row.status === "ok");
    const sessions = ok.reduce((sum, row) => sum + row.count, 0);
    const problems = results.filter((row) => row.status === "error" || row.status === "blocked").map((row) => row.slug);
    summary = `Checked ${results.length} rink${results.length === 1 ? "" : "s"}. ${sessions} sessions found.${problems.length ? ` Problems: ${problems.join(", ")}.` : ""}`;
  } catch (error) {
    unstable_rethrow(error);
    summary = error instanceof RepoError ? error.message : "The refresh failed. Try again.";
    console.error(error);
  }
  refresh();
  back(summary);
}

export async function setRinkSourceEnabled(formData: FormData) {
  const repo = await admin();
  const rinkId = String(formData.get("rinkId") ?? "");
  const enabled = formData.get("enabled") === "true";
  try {
    await repo.setRinkSourceEnabled(rinkId, enabled);
  } catch (error) {
    back(error instanceof RepoError ? error.message : "Could not save that.");
  }
  refresh();
  back(enabled ? "Auto-refresh on for that rink." : "Auto-refresh off for that rink. Its sessions stay until they pass.");
}

export async function addManualSession(_state: ActionState, formData: FormData): Promise<ActionState> {
  const repo = await admin();
  const startsAt = parseNyLocal(String(formData.get("startsAt") ?? ""));
  if (!startsAt) return { error: "Pick a date and time." };
  const kind = parseSessionKind(formData.get("kind"));
  if (!kind) return { error: "Pick a session type." };
  const minutes = Number(formData.get("minutes") || 90);
  if (!Number.isFinite(minutes) || minutes < 15 || minutes > 600) return { error: "Length should be 15 to 600 minutes." };
  try {
    const rows = await repo.createManualSessions({
      rinkId: String(formData.get("rinkId") ?? ""),
      kind,
      title: String(formData.get("title") ?? ""),
      startsAt,
      endsAt: addMinutes(startsAt, minutes),
      priceText: String(formData.get("priceText") ?? "") || null,
      sourceUrl: String(formData.get("sourceUrl") ?? "").trim() || null,
      weeks: Number(formData.get("weeks") || 1),
    });
    refresh();
    back(`Added ${rows.length} session${rows.length === 1 ? "" : "s"}.`);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof RepoError) return { error: error.message };
    console.error(error);
    return { error: "Could not add that session." };
  }
}

export async function setSessionHidden(formData: FormData) {
  const repo = await admin();
  const hidden = formData.get("hidden") === "true";
  try {
    await repo.setRinkSessionHidden(String(formData.get("id") ?? ""), hidden);
  } catch (error) {
    back(error instanceof RepoError ? error.message : "Could not save that.");
  }
  refresh();
  back(hidden ? "Hidden from the Rink Pulse." : "Showing on the Rink Pulse again.");
}

export async function deleteManualSession(formData: FormData) {
  const repo = await admin();
  try {
    await repo.deleteManualSession(String(formData.get("id") ?? ""));
  } catch (error) {
    back(error instanceof RepoError ? error.message : "Could not delete that.");
  }
  refresh();
  back("Deleted.");
}
