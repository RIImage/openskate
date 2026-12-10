import Link from "next/link";
import { loginCaptain } from "@/app/actions";
import { Mark, Notice } from "@/components/brand";
import { StateForm, SubmitButton } from "@/components/bits";
import { Input, Label } from "@/components/ui/input";
import { isDemoMode } from "@/lib/env";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { DEMO_CAPTAIN } from "@/shared/sample";

export default async function CaptainLoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const token = one(query.t) ?? "";
  const notice = one(query.notice);
  const repo = await getRepo();
  const captain = await repo.getCaptainBySlug(slug);
  const tokenOk = token.length === 0 || captain?.inviteToken === token;
  const valid = Boolean(captain && tokenOk);
  const paused = Boolean(valid && captain && !captain.active);

  return (
    <main className="ice-sheet grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <Mark />
          <div>
            <p className="font-display text-3xl uppercase leading-none tracking-wide">Open Skate</p>
            <p className="text-sm text-slate-500">Captain sign-in</p>
          </div>
        </div>
        {!valid ? (
          <p className="mt-6 text-sm text-slate-700">This captain link is not valid. Ask the admin for a new one.</p>
        ) : paused ? (
          <p className="mt-6 text-sm text-slate-700">This captain account is paused.</p>
        ) : (
          <>
            <h1 className="mt-6 text-2xl font-semibold">Sign in, {captain?.fullName.split(" ")[0]}</h1>
            <p className="mt-1 text-sm text-slate-600">Use the email and password the admin set. There is no sign-up.</p>
            {notice ? (
              <div className="mt-4">
                <Notice text={notice} />
              </div>
            ) : null}
            <StateForm action={loginCaptain} className="mt-5 grid gap-3">
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="token" value={token} />
              <div className="grid gap-1">
                <Label htmlFor="identifier">Email or username</Label>
                <Input id="identifier" name="identifier" autoComplete="username" required />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="password">Password</Label>
                <Input id="password" name="password" type="password" autoComplete="current-password" required />
              </div>
              <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
            </StateForm>
            <Link href="/reset" className="mt-4 inline-flex min-h-11 items-center text-base font-semibold text-glacier">
              Forgot password?
            </Link>
            {isDemoMode() && slug === DEMO_CAPTAIN.slug ? (
              <p className="mt-4 rounded-2xl bg-ice px-3 py-2 text-xs text-slate-700">
                Local demo: {DEMO_CAPTAIN.email} / {DEMO_CAPTAIN.password}
              </p>
            ) : null}
          </>
        )}
        <Link href="/" className="mt-5 inline-block text-sm font-semibold text-glacier">
          Browse open spots
        </Link>
      </div>
    </main>
  );
}
