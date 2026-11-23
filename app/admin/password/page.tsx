import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "@/components/brand";
import { ChangePasswordForm } from "@/components/change-password-form";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";

export const metadata: Metadata = { title: "Change password" };

export default async function AdminPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const notice = one((await searchParams).notice);
  const repo = await getRepo();
  const profile = await repo.currentProfile();
  if (!profile || profile.role !== "admin") {
    redirect(notice ? `/admin?notice=${encodeURIComponent(notice)}` : "/admin");
  }

  return (
    <main className="mx-auto grid max-w-md gap-5 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-5xl uppercase leading-none">Password</h1>
        <Link href="/admin" className="text-sm font-semibold">
          Captains
        </Link>
      </div>
      <Notice text={notice} />
      <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h2 className="text-lg font-semibold">Change password</h2>
        <p className="mt-1 text-sm text-slate-600">Enter the password you use now, then choose a new one.</p>
        <ChangePasswordForm className="mt-4 grid gap-3" />
      </section>
    </main>
  );
}
