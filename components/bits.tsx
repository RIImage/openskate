"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { type ActionState } from "@/app/actions";
import { Button } from "@/components/ui/button";

export function StateForm({
  action,
  children,
  className,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className={className ?? "grid gap-3"}>
      {state?.error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </p>
      ) : null}
      {children}
    </form>
  );
}

export function SubmitButton({
  children,
  pendingLabel = "Saving…",
  disabled,
  ...props
}: React.ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || disabled} {...props}>
      {pending ? pendingLabel : children}
    </Button>
  );
}

export function ShareLink({ url, title }: { url: string; title: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        if (typeof navigator.share === "function") {
          try {
            await navigator.share({ title, url });
            return;
          } catch (error) {
            if (error instanceof DOMException && error.name === "AbortError") return;
          }
        }
        await navigator.clipboard.writeText(url);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? "Copied" : "Share"}
    </Button>
  );
}

export function CopyButton({ value, label = "Copy link" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? "Copied" : label}
    </Button>
  );
}

export function UseLocation() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          if (!navigator.geolocation) {
            setError("Location isn't available in this browser.");
            return;
          }
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              const url = new URL(window.location.href);
              url.searchParams.delete("scope");
              url.searchParams.set("lat", pos.coords.latitude.toFixed(5));
              url.searchParams.set("lng", pos.coords.longitude.toFixed(5));
              url.searchParams.set("near", "you");
              router.push(`${url.pathname}?${url.searchParams.toString()}`);
            },
            () => setError("Location permission was blocked."),
          );
        }}
      >
        Use my location
      </Button>
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}

export function RosterLive({ skateId }: { skateId: string }) {
  const router = useRouter();
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      const id = setInterval(() => router.refresh(), 8000);
      return () => clearInterval(id);
    }
    let stop = () => {};
    let alive = true;
    void (async () => {
      const { createBrowserClient } = await import("@supabase/ssr");
      if (!alive) return;
      const supabase = createBrowserClient(url, key);
      const channel = supabase
        .channel(`roster:${skateId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "skate_roster", filter: `skate_id=eq.${skateId}` },
          () => router.refresh(),
        )
        .subscribe();
      stop = () => {
        void supabase.removeChannel(channel);
      };
    })();
    return () => {
      alive = false;
      stop();
    };
  }, [router, skateId]);
  return <p className="text-xs text-slate-500">Roster updates when players confirm.</p>;
}
