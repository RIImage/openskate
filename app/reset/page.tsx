import Link from "next/link";
import { confirmResetAction, requestResetAction } from "@/app/reset/actions";
import { Mark, Notice } from "@/components/brand";
import { StateForm, SubmitButton } from "@/components/bits";
import { Input, Label } from "@/components/ui/input";
import { one } from "@/lib/query";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const notice = one((await searchParams).notice);

  return (
    <main className="ice-sheet grid min-h-screen place-items-center px-4 py-10">
      <div className="grid w-full max-w-md gap-4">
        <section className="rounded-3xl bg-white p-6">
          <div className="flex items-center gap-3">
            <Mark />
            <div>
              <p className="font-display text-3xl uppercase leading-none">Open Skate</p>
              <p className="text-base text-slate-600">Reset password</p>
            </div>
          </div>
          <h1 className="mt-6 text-2xl font-semibold">Text me a code</h1>
          <p className="mt-1 text-base text-slate-700">
            Enter the email or username on your admin or captain account. If that account has a phone, we text a 6-digit code.
          </p>
          {notice ? (
            <div className="mt-4">
              <Notice text={notice} />
            </div>
          ) : null}
          <StateForm action={requestResetAction} className="mt-5 grid gap-3">
            <div className="grid gap-1">
              <Label htmlFor="identifier">Email or username</Label>
              <Input id="identifier" name="identifier" autoComplete="username" required />
            </div>
            <SubmitButton pendingLabel="Sending…">Text the code</SubmitButton>
          </StateForm>
        </section>
        <section className="rounded-3xl bg-white p-6">
          <h2 className="text-2xl font-semibold">Enter the code</h2>
          <p className="mt-1 text-base text-slate-700">The code expires in 10 minutes. Choose a new password of at least 8 characters.</p>
          <StateForm action={confirmResetAction} className="mt-5 grid gap-3">
            <div className="grid gap-1">
              <Label htmlFor="confirm-identifier">Email or username</Label>
              <Input id="confirm-identifier" name="identifier" autoComplete="username" required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="code">6-digit code</Label>
              <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="password">New password</Label>
              <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="confirm">New password again</Label>
              <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
            </div>
            <SubmitButton pendingLabel="Saving…">Save password and sign in</SubmitButton>
          </StateForm>
        </section>
        <Link href="/admin" className="inline-flex min-h-11 items-center text-base font-semibold text-glacier">
          Back to admin sign-in
        </Link>
      </div>
    </main>
  );
}
