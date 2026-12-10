"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { acceptPasswordReset, deliverPasswordReset } from "@/lib/password-reset";
import { RESET_SENT_MESSAGE } from "@/shared/password-reset";
import type { ActionState } from "@/app/actions";

export async function requestResetAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await deliverPasswordReset(String(formData.get("identifier") ?? ""));
  } catch (error) {
    unstable_rethrow(error);
  }
  redirect(`/reset?notice=${encodeURIComponent(RESET_SENT_MESSAGE)}`);
}

export async function confirmResetAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  let result: Awaited<ReturnType<typeof acceptPasswordReset>>;
  try {
    result = await acceptPasswordReset({
      identifier: String(formData.get("identifier") ?? ""),
      code: String(formData.get("code") ?? ""),
      password: String(formData.get("password") ?? ""),
      confirm: String(formData.get("confirm") ?? ""),
    });
  } catch (error) {
    unstable_rethrow(error);
    return { error: "Could not update the password. Try the code again." };
  }
  if ("error" in result) return { error: result.error };
  redirect(result.account.role === "admin" ? "/admin" : "/app");
}
