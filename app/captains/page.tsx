import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";

export default function CaptainsPage() {
  return (
    <main className="mx-auto grid min-h-screen max-w-lg gap-4 px-4 py-8">
      <Wordmark />
      <h1 className="font-display text-5xl uppercase leading-none">Captains</h1>
      <p className="text-slate-700">
        Open Skate does not have public sign-up. Joseph Morel creates each captain account and sends a private link. Skaters never need an account.
      </p>
      <p className="text-sm text-slate-500">If you&apos;re a captain, open the link from Joseph. It looks like /c/your-name.</p>
      <Link href="/" className="text-sm font-semibold text-glacier">
        Back to open spots
      </Link>
      <Link href="/admin" className="text-sm font-semibold text-ink">
        Admin
      </Link>
      <SiteFooter />
    </main>
  );
}
