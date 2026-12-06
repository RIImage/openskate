import * as React from "react";
import { cn } from "@/lib/cn";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "flex min-h-12 h-12 w-full rounded-xl border border-line bg-white px-3 text-lg text-ink shadow-sm outline-none placeholder:text-slate-400 focus:border-2 focus:border-glacier",
        className,
      )}
      {...props}
    />
  );
}

export function TextArea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "min-h-28 w-full rounded-xl border border-line bg-white px-3 py-3 text-lg text-ink shadow-sm outline-none placeholder:text-slate-400 focus:border-2 focus:border-glacier",
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "flex min-h-12 h-12 w-full rounded-xl border border-line bg-white px-3 text-lg text-ink shadow-sm outline-none focus:border-2 focus:border-glacier",
        className,
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("text-base font-semibold text-ink", className)} {...props} />;
}
