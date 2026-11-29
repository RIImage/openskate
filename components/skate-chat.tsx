"use client";

import { useEffect, useId, useRef, useState } from "react";
import { deleteSkateMessage, postSkateMessage } from "@/app/chat-actions";
import { SubmitButton } from "@/components/bits";
import { Pill } from "@/components/ui/badge";
import { TextArea } from "@/components/ui/input";
import { chatAuthorTag, formatChatTime, type ChatMessageView } from "@/shared/chat";

const POLL_MS = 4000;

export function SkateChat({
  skateId,
  token,
  canDelete,
  initialMessages,
}: {
  skateId: string;
  token: string | null;
  canDelete: boolean;
  initialMessages: ChatMessageView[];
}) {
  const inputId = useId();
  const [messages, setMessages] = useState(initialMessages);
  const [visible, setVisible] = useState(true);
  const [formKey, setFormKey] = useState(0);
  const [postError, setPostError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const generation = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;

    async function load(startedAt: number) {
      try {
        const headers: Record<string, string> = {};
        if (token) headers["x-skate-token"] = token;
        const response = await fetch(`/api/skates/${skateId}/chat`, { headers, cache: "no-store" });
        if (cancelled || startedAt !== generation.current || response.status === 401) return;
        if (!response.ok) return;
        const data = (await response.json()) as { available?: boolean; messages?: ChatMessageView[] };
        if (startedAt !== generation.current) return;
        if (!data.available) {
          setVisible(false);
          return;
        }
        setMessages(data.messages ?? []);
      } catch {
        // Keep the transcript already on screen.
      }
    }

    function tick() {
      if (document.visibilityState === "visible") void load(generation.current);
    }

    timer = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [skateId, token]);

  async function refresh() {
    const startedAt = generation.current;
    const headers: Record<string, string> = {};
    if (token) headers["x-skate-token"] = token;
    const response = await fetch(`/api/skates/${skateId}/chat`, { headers, cache: "no-store" });
    if (!response.ok || startedAt !== generation.current) return;
    const data = (await response.json()) as { available?: boolean; messages?: ChatMessageView[] };
    if (startedAt !== generation.current) return;
    if (!data.available) {
      setVisible(false);
      return;
    }
    setMessages(data.messages ?? []);
  }

  useEffect(() => {
    if (!pinned.current) return;
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages]);

  if (!visible) return null;

  return (
    <section className="rounded-3xl bg-white p-4 ring-1 ring-line" aria-label="Skate chat">
      <h2 className="font-semibold">Chat</h2>
      <p className="mt-1 text-xs text-slate-500">People on this skate. It stays here and is not texted.</p>
      <div
        ref={scrollerRef}
        onScroll={() => {
          const el = scrollerRef.current;
          if (!el) return;
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
        }}
        className="mt-3 flex max-h-80 min-h-24 flex-col gap-2 overflow-y-auto"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
      >
        {messages.length === 0 ? (
          <p className="text-sm text-slate-500">No messages yet.</p>
        ) : (
          <ul className="grid gap-2">
            {messages.map((message) => {
              const tag = chatAuthorTag(message.authorKind);
              return (
                <li key={message.id} className="rounded-2xl bg-ice px-3 py-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span className="font-semibold">{message.authorName}</span>
                        {tag ? <Pill tone={message.authorKind === "admin" ? "good" : "ice"}>{tag}</Pill> : null}
                        <time dateTime={message.createdAt} className="text-xs font-normal text-slate-500">
                          {formatChatTime(message.createdAt)}
                        </time>
                      </p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm">{message.body}</p>
                    </div>
                    {canDelete ? (
                      <form
                        action={async (formData) => {
                          const result = await deleteSkateMessage(formData);
                          if (result?.error) {
                            setDeleteError(result.error);
                            return;
                          }
                          setDeleteError(null);
                          pinned.current = true;
                          generation.current += 1;
                          setMessages((current) => current.filter((row) => row.id !== message.id));
                        }}
                      >
                        <input type="hidden" name="skateId" value={skateId} />
                        <input type="hidden" name="messageId" value={message.id} />
                        <SubmitButton size="sm" variant="ghost" pendingLabel="…" aria-label={`Delete message from ${message.authorName}`}>
                          Delete
                        </SubmitButton>
                      </form>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {deleteError ? (
        <p role="alert" className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">
          {deleteError}
        </p>
      ) : null}
      <form
        key={formKey}
        action={async (formData) => {
          setPostError(null);
          const result = await postSkateMessage(null, formData);
          if (result?.error || !result?.message) {
            setPostError(result?.error ?? "Something went wrong. Try again.");
            return;
          }
          const posted = result.message;
          pinned.current = true;
          setMessages((current) => (current.some((row) => row.id === posted.id) ? current : [...current, posted]));
          setFormKey((key) => key + 1);
          try {
            await refresh();
          } catch {
            // The message is already on screen. The next poll will catch up.
          }
        }}
        className="mt-3 grid gap-2"
      >
        <input type="hidden" name="skateId" value={skateId} />
        {token ? <input type="hidden" name="token" value={token} /> : null}
        {postError ? (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">
            {postError}
          </p>
        ) : null}
        <label className="sr-only" htmlFor={inputId}>
          Message
        </label>
        <TextArea id={inputId} name="body" required maxLength={1000} placeholder="Message the skate" className="min-h-11" rows={2} />
        <SubmitButton className="w-full sm:w-auto" pendingLabel="Sending…">
          Send
        </SubmitButton>
      </form>
    </section>
  );
}
