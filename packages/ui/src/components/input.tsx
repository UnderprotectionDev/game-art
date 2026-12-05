import { Input as InputPrimitive } from "@base-ui/react/input";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Forms + inputs › Card · Input. A recessed #141414 well
 * with a 1px pixel edge, inner shade and lower lip; hover lifts the well,
 * focus adds the 2px gap + 2px white ring, invalid swaps the ring to danger,
 * disabled flattens and drops the text.
 */
const inputVariants = cva(
  "rounded-card border-workbench-well-edge bg-workbench-preview text-data text-workbench-text caret-workbench-text shadow-well placeholder:text-workbench-faint-text hover:bg-workbench-field-hover focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background aria-invalid:ring-workbench-danger aria-invalid:ring-offset-workbench-background disabled:border-workbench-disabled-edge disabled:bg-workbench-disabled disabled:text-workbench-utility-disabled-text disabled:placeholder:text-workbench-utility-disabled-text file:text-data file:text-workbench-text w-full min-w-0 border px-3 font-sans leading-5 outline-none file:mr-3 file:h-full file:border-0 file:bg-transparent file:p-0 file:font-sans file:leading-5 file:font-semibold focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:shadow-none aria-invalid:ring-2 aria-invalid:ring-offset-2",
  {
    variants: {
      size: {
        // Paper Input: 40px tall.
        default: "h-10",
        // Paper Input text: "36 compact" (not drawn).
        compact: "h-9",
        // Paper Input text "44 in dialogs"; drawn in Composed › New project.
        dialog: "h-11",
      },
    },
    defaultVariants: { size: "default" },
  }
);

function Input({
  className,
  type,
  size = "default",
  ...props
}: Omit<React.ComponentProps<"input">, "size"> &
  VariantProps<typeof inputVariants>) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      data-size={size}
      className={cn(inputVariants({ size }), className)}
      {...props}
    />
  );
}

export { Input };
