import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-8 text-sm text-slate-500">
      <span>Open Skate · Rhode Island, Connecticut, and Massachusetts</span>
      <Link href="/how-it-works" className="font-semibold text-glacier">
        How it works
      </Link>
      <Link href="/privacy" className="font-semibold text-glacier">
        Privacy
      </Link>
      <Link href="/terms" className="font-semibold text-glacier">
        Terms
      </Link>
      <Link href="/sms-opt-in" className="font-semibold text-glacier">
        Text updates
      </Link>
    </footer>
  );
}
