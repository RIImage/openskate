"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { PlayerRole } from "@/shared/types";

type FeedItem = { id: string; fullName: string; role: PlayerRole; skateTitle: string };

/** In-app notice for a new request. It reads the request row, so it still fires when email fails. */
export function RequestAlerts() {
  const router = useRouter();
  const known = useRef<Set<string> | null>(null);
  const [toasts, setToasts] = useState<FeedItem[]>([]);

  useEffect(() => {
    let stop = () => {};
    let alive = true;
    async function pull() {
      const response = await fetch("/api/captain/request-feed", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { items: FeedItem[] };
      if (!alive) return;
      if (known.current === null) {
        known.current = new Set(data.items.map((item) => item.id));
        return;
      }
      const fresh = data.items.filter((item) => !known.current?.has(item.id));
      for (const item of data.items) known.current.add(item.id);
      if (fresh.length === 0) return;
      setToasts((current) => [...fresh, ...current].slice(0, 3));
      router.refresh();
    }
    void pull();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      const id = setInterval(() => void pull(), 8000);
      stop = () => clearInterval(id);
    } else {
      void (async () => {
        const { createBrowserClient } = await import("@supabase/ssr");
        if (!alive) return;
        const supabase = createBrowserClient(url, key);
        const channel = supabase
          .channel("captain-requests")
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "join_requests" }, () => {
            void pull();
          })
          .subscribe();
        stop = () => {
          void supabase.removeChannel(channel);
        };
      })();
    }
    return () => {
      alive = false;
      stop();
    };
  }, [router]);

  if (toasts.length === 0) return null;
  return (
    <div className="fixed inset-x-0 top-16 z-30 mx-auto grid max-w-lg gap-2 px-4">
      {toasts.map((toast) => (
        <a key={toast.id} href="/app/requests" className="rounded-2xl bg-ink px-4 py-3 text-sm text-white shadow-lg">
          <span className="font-semibold">{toast.role === "goalie" ? "Goalie" : "Skater"} request: {toast.fullName}</span>
          <span className="block text-white/80">{toast.skateTitle}</span>
        </a>
      ))}
    </div>
  );
}
