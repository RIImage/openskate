import { displayVenmoNote, paymentMethodLabel } from "@/shared/payments";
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
      <legend className="text-base font-semibold">How will you pay?</legend>
      <label className="flex min-h-12 items-start gap-3 rounded-2xl bg-ice px-3 py-3 text-base">
        <input type="radio" name="paymentMethod" value="cash" required defaultChecked={defaultValue === "cash"} className="mt-1" />
        <span>
          <span className="font-semibold">Cash</span>
          <span className="block text-base text-slate-600">Pay at the rink. The captain marks you paid.</span>
        </span>
      </label>
      <label className="flex min-h-12 items-start gap-3 rounded-2xl bg-ice px-3 py-3 text-base">
        <input type="radio" name="paymentMethod" value="app" required defaultChecked={defaultValue === "app"} className="mt-1" />
        <span>
          <span className="font-semibold">Venmo</span>
          <span className="block text-base text-slate-600">Pay the captain on Venmo.</span>
        </span>
      </label>
      {instructions ? (
        <p className="rounded-2xl bg-white px-3 py-3 text-sm text-slate-700 ring-1 ring-line">
          <span className="font-semibold">Venmo: </span>
          {displayVenmoNote(instructions)}
        </p>
      ) : (
        <p className="text-xs text-slate-500">
          Current choice: {paymentMethodLabel(defaultValue ?? null)}. A Venmo handle appears here when the captain posts one.
        </p>
      )}
    </fieldset>
  );
}
