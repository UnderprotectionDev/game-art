"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon, MinusIcon } from "lucide-react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Forms + inputs › Card · Checkbox. 16px box, radius 4.
 * Unchecked is the recessed well; checked and indeterminate use the nav chip
 * (#EBEBEB face, 1px top light, 2px #B4B4B4 bevel, #141414 mark). Disabled
 * flattens to #1C1C1C with a #2A2A2A edge. Hit area 44 × 44.
 */
function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer group/checkbox rounded-tag border-workbench-well-edge bg-workbench-preview text-workbench-nav-ink shadow-well focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background aria-invalid:ring-workbench-danger aria-invalid:ring-offset-workbench-background data-checked:bg-workbench-nav data-indeterminate:bg-workbench-nav data-disabled:data-unchecked:border-workbench-disabled-edge data-disabled:data-unchecked:bg-workbench-disabled relative flex size-4 shrink-0 items-center justify-center border outline-none after:absolute after:-inset-[15px] focus-visible:ring-2 focus-visible:ring-offset-2 aria-invalid:ring-2 aria-invalid:ring-offset-2 data-checked:border-0 data-checked:shadow-[inset_0_1px_0_var(--color-workbench-nav-light),inset_0_-2px_0_var(--color-workbench-nav-edge)] data-checked:after:-inset-3.5 data-disabled:cursor-not-allowed data-indeterminate:border-0 data-indeterminate:shadow-[inset_0_1px_0_var(--color-workbench-nav-light),inset_0_-2px_0_var(--color-workbench-nav-edge)] data-indeterminate:after:-inset-3.5 data-disabled:data-unchecked:shadow-none",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none [&>svg]:size-3"
      >
        <CheckIcon
          strokeWidth={3}
          className="group-data-indeterminate/checkbox:hidden"
        />
        <MinusIcon
          strokeWidth={3}
          className="hidden group-data-indeterminate/checkbox:block"
        />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
