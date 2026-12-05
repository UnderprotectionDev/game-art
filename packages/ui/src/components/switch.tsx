"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Forms + inputs › Card · Switch. Track 36 × 20, radius
 * 10, knob 12 inset 4. Off is the recessed well (1px pixel edge, #C9C9C9
 * knob); on is the nav chip with a #141414 knob. Disabled flattens to
 * #1C1C1C with a #2A2A2A edge and a #555555 knob. Hit area 44 × 44.
 */
function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer group/switch border-workbench-well-edge bg-workbench-preview shadow-well focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background aria-invalid:ring-workbench-danger aria-invalid:ring-offset-workbench-background data-checked:bg-workbench-nav data-disabled:data-unchecked:border-workbench-disabled-edge data-disabled:data-unchecked:bg-workbench-disabled relative inline-flex h-5 w-9 shrink-0 items-center rounded-[10px] border px-[3px] outline-none after:absolute after:-inset-x-[5px] after:-inset-y-[13px] focus-visible:ring-2 focus-visible:ring-offset-2 aria-invalid:ring-2 aria-invalid:ring-offset-2 data-checked:border-0 data-checked:px-1 data-checked:shadow-[inset_0_1px_0_var(--color-workbench-nav-light),inset_0_-2px_0_var(--color-workbench-nav-edge)] data-checked:after:-inset-x-1 data-checked:after:-inset-y-3 data-disabled:cursor-not-allowed data-disabled:data-unchecked:shadow-none",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="bg-workbench-muted-text data-checked:bg-workbench-nav-ink data-disabled:data-unchecked:bg-workbench-border-strong pointer-events-none block size-3 rounded-full transition-transform data-checked:translate-x-4"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
