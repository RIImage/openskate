import { cn } from "@/lib/cn";
import type { SkillLevel } from "@/shared/types";

const skillClass: Record<SkillLevel, string> = {
  A: "bg-red-700 text-white",
  B: "bg-orange-600 text-white",
  C: "bg-sky-800 text-white",
  D: "bg-emerald-800 text-white",
  Mixed: "bg-ink text-white",
};

export function SkillBadge({ level }: { level: SkillLevel }) {
  return (
    <span className={cn("inline-flex min-h-8 items-center rounded-full px-3 text-sm font-bold tracking-wide", skillClass[level])}>
      {level}
    </span>
  );
}

export function Pill({ children, tone = "ice" }: { children: React.ReactNode; tone?: "ice" | "good" | "warn" | "out" }) {
  const tones = {
    ice: "bg-ice text-ink",
    good: "bg-emerald-100 text-good",
    warn: "bg-amber-100 text-warn",
    out: "bg-slate-200 text-slate-600",
  };
  return <span className={cn("inline-flex min-h-8 items-center rounded-full px-3 py-1 text-sm font-semibold", tones[tone])}>{children}</span>;
}
