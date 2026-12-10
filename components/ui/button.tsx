import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-normal text-center rounded-full text-base font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50 focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-glacier",
  {
    variants: {
      variant: {
        default: "bg-ink text-white hover:bg-ink/90",
        ice: "bg-glacier text-white hover:bg-glacier/90",
        puck: "bg-puck text-white hover:bg-puck/90",
        outline: "border border-line bg-white text-ink hover:bg-ice",
        ghost: "text-ink hover:bg-ice",
        good: "bg-good text-white hover:bg-good/90",
      },
      size: {
        default: "min-h-12 h-12 px-5",
        sm: "min-h-11 h-11 px-4",
        lg: "min-h-14 h-14 px-6 text-lg",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}
