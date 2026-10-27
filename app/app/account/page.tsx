import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/actions";
import { CopyButton, SubmitButton } from "@/components/bits";
import { captainLink } from "@/lib/env";
import { getRepo } from "@/lib/repo";

export default async function AccountPage() {
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || profile.role !== "captain") redirect("/captains");
  const link = profile.username && profile.inviteToken ? captainLink(profile.username, profile.inviteToken) : null;

  return (
    <>
      <h1 className="font-display text-4xl uppercase leading-none">Account</h1>
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="text-lg font-semibold">{profile.fullName}</h2>
        <p className="text-sm text-slate-600">{profile.email}</p>
        {link ? (
          <div className="mt-4 grid gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your captain link</p>
            <p className="break-all text-sm">{link}</p>
            <CopyButton value={link} />
          </div>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/app/connect" className="inline-flex h-11 items-center rounded-full bg-ink px-4 text-sm font-semibold text-white">
            Payouts
          </Link>
          <form action={logout}>
            <SubmitButton variant="outline" pendingLabel="Signing out…">
              Sign out
            </SubmitButton>
          </form>
        </div>
      </section>
    </>
  );
}
