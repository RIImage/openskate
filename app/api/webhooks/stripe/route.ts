import { getRepo } from "@/lib/repo";
import { getStripe } from "@/lib/stripe";
import { notify } from "@/lib/notify";
import { receiptDetail, rosterTarget, statusMessage } from "@/lib/messages";
import { appUrl } from "@/lib/env";
import type Stripe from "stripe";

export async function POST(request: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    return Response.json({ error: "Stripe webhook is not configured" }, { status: 501 });
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  const repo = await getRepo();
  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    const payment = await repo.markPaymentPaidBySession(session.id, paymentIntent ?? null);
    if (payment?.rosterId) {
      const skate = await repo.getSkate(payment.skateId);
      const rink = skate ? await repo.getRink(skate.rinkId) : null;
      const roster = (await repo.listRoster(payment.skateId)).find((row) => row.id === payment.rosterId);
      if (skate && rink && roster) {
        const target = await rosterTarget(repo, roster);
        await notify(
          await statusMessage({
            template: "payment_receipt",
            subject: `Receipt — ${skate.title}`,
            detail: receiptDetail(payment.amountCents, skate.title),
            name: target.name,
            email: target.email,
            phone: target.phone,
            emailOptOut: target.emailOptOut,
            unsubscribeToken: target.unsubscribeToken,
            skate,
            rink,
            rosterId: roster.id,
            contactId: target.contactId,
            actionLabel: "View your spot",
            actionUrl: `${await appUrl()}/confirm/${roster.confirmToken}`,
          }),
        );
      }
    }
  }

  if (event.type === "account.updated") {
    const account = event.data.object;
    await repo.updateConnectFlags(account.id, {
      chargesEnabled: Boolean(account.charges_enabled),
      payoutsEnabled: Boolean(account.payouts_enabled),
      detailsSubmitted: Boolean(account.details_submitted),
    });
  }

  return Response.json({ received: true });
}
