import { notFound } from "next/navigation";
import { completeMockPayment } from "@/app/actions";
import { Wordmark } from "@/components/brand";
import { SubmitButton } from "@/components/bits";
import { getRepo } from "@/lib/repo";
import { one } from "@/lib/query";
import { formatUsd } from "@/shared/format";

export default async function MockPayPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const token = one((await searchParams).token) ?? "";
  const repo = await getRepo();
  const payment = await repo.getPayment(id);
  if (!payment) notFound();
  const skate = await repo.getSkate(payment.skateId);

  return (
    <main className="mx-auto grid min-h-screen max-w-lg content-start gap-4 px-4 py-8">
      <Wordmark />
      <h1 className="font-display text-5xl uppercase leading-none">Demo checkout</h1>
      <p className="rounded-2xl bg-amber-50 px-3 py-3 text-sm text-amber-950">
        Stripe isn&apos;t configured, or this captain hasn&apos;t finished Connect. This marks the roster paid locally. It is not a real charge.
      </p>
      <p className="text-2xl font-semibold">{formatUsd(payment.amountCents)}</p>
      <p className="text-slate-600">{skate?.title}</p>
      <form action={completeMockPayment}>
        <input type="hidden" name="paymentId" value={payment.id} />
        <input type="hidden" name="token" value={token} />
        <SubmitButton variant="puck" pendingLabel="Marking paid…">
          Complete demo payment
        </SubmitButton>
      </form>
    </main>
  );
}
