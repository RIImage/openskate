import { paymentMethodLabel } from "@/shared/payments";
import type { PaymentMethod } from "@/shared/types";

export function PaymentChoice({
  defaultValue,
  instructions,
}: {
  defaultValue?: PaymentMethod | null;
  instructions?: string | null;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-semibold">How will you pay?</legend>
      <label className="flex items-start gap-3 rounded-2xl bg-ice px-3 py-3 text-sm">
        <input type="radio" name="paymentMethod" value="cash" required defaultChecked={defaultValue === "cash"} className="mt-1" />
        <span>
          <span className="font-semibold">Cash</span>
          <span className="block text-slate-600">Pay at the rink. The captain marks you paid.</span>
        </span>
      </label>
      <label className="flex items-start gap-3 rounded-2xl bg-ice px-3 py-3 text-sm">
        <input type="radio" name="paymentMethod" value="app" required defaultChecked={defaultValue === "app"} className="mt-1" />
        <span>
          <span className="font-semibold">App</span>
          <span className="block text-slate-600">Venmo, PayPal, Apple Cash, or later in the app.</span>
        </span>
      </label>
      {instructions ? (
        <p className="rounded-2xl bg-white px-3 py-3 text-sm text-slate-700 ring-1 ring-line">
          <span className="font-semibold">If you pay by app: </span>
          {instructions}
        </p>
      ) : (
        <p className="text-xs text-slate-500">
          Current choice: {paymentMethodLabel(defaultValue ?? null)}. App instructions appear here when the captain posts them.
        </p>
      )}
    </fieldset>
  );
}
