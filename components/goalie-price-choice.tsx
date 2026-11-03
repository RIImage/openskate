"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import type { GoaliePriceMode } from "@/shared/types";

const choices: Array<{ value: GoaliePriceMode; label: string }> = [
  { value: "free", label: "Free" },
  { value: "same", label: "Same as skaters" },
  { value: "custom", label: "Custom amount" },
];

export function GoaliePriceChoice({ mode, customDollars }: { mode: GoaliePriceMode; customDollars: string }) {
  const [value, setValue] = useState<GoaliePriceMode>(mode);
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-semibold">Goalie price</legend>
      {choices.map((choice) => (
        <label key={choice.value} className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="radio"
            name="goaliePriceMode"
            value={choice.value}
            checked={value === choice.value}
            onChange={() => setValue(choice.value)}
          />
          {choice.label}
        </label>
      ))}
      {value === "custom" ? (
        <Input name="goaliePrice" inputMode="decimal" defaultValue={customDollars} aria-label="Custom goalie price in dollars" required />
      ) : (
        <input type="hidden" name="goaliePrice" value="0" />
      )}
    </fieldset>
  );
}
