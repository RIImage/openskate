import { setEmailOptOut } from "@/app/actions";
import { Wordmark } from "@/components/brand";
import { SubmitButton } from "@/components/bits";
import { one } from "@/lib/query";

export default async function UnsubscribePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await params;
  const done = one((await searchParams).done);

  return (
    <main className="mx-auto grid min-h-screen max-w-lg content-start gap-4 px-4 py-8">
      <Wordmark />
      <h1 className="font-display text-5xl uppercase leading-none">
        {done === "1" ? "You're unsubscribed" : done === "0" ? "You're subscribed" : done === "missing" ? "Link not found" : "Email from Open Skate"}
      </h1>
      <p className="text-slate-700">
        {done === "1"
          ? "This address won't get invite, cancellation, or captain blast emails. A confirm link still opens if someone sends it to you."
          : done === "0"
            ? "You'll get skate emails again."
            : done === "missing"
              ? "This unsubscribe link doesn't match a contact."
              : "Invites, cancellations, and captain blasts use this address when you have no mobile number. You can stop them here."}
      </p>
      {done === "missing" ? null : (
        <form action={setEmailOptOut}>
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="optedOut" value={done === "1" ? "false" : "true"} />
          <SubmitButton variant={done === "1" ? "outline" : "puck"} pendingLabel="Saving…">
            {done === "1" ? "Resubscribe" : "Unsubscribe"}
          </SubmitButton>
        </form>
      )}
    </main>
  );
}
