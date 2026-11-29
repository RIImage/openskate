"use server";

import { deleteSkateChat, postSkateChat } from "@/lib/chat";
import type { ChatMessageView } from "@/shared/chat";

export type ChatActionState = { error?: string; ok?: boolean; message?: ChatMessageView } | null;

export async function postSkateMessage(_state: ChatActionState, formData: FormData): Promise<ChatActionState> {
  const skateId = String(formData.get("skateId") ?? "");
  const tokenValue = String(formData.get("token") ?? "").trim();
  const result = await postSkateChat({
    skateId,
    token: tokenValue || null,
    body: String(formData.get("body") ?? ""),
  });
  if (!result.ok) return { error: result.error };
  return { ok: true, message: result.message };
}

export async function deleteSkateMessage(formData: FormData): Promise<ChatActionState> {
  const result = await deleteSkateChat({
    skateId: String(formData.get("skateId") ?? ""),
    messageId: String(formData.get("messageId") ?? ""),
  });
  if (!result.ok) return { error: result.error };
  return { ok: true };
}
