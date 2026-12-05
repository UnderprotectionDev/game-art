import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";

import { cn } from "../lib/utils";

function RadioGroup({ className, ...props }: RadioGroupPrimitive.Props) {
  return (
    <RadioGroupPrimitive
      data-slot="radio-group"
      className={cn("grid w-full gap-2", className)}
      {...props}
    />
  );
}

/*
 * Paper: Components · Forms + inputs › Card · Radio Group. Unselected is a
 * recessed round well with a 1px pixel edge; checked uses the nav chip with
 * a 6px #141414 dot. Disabled flattens to #1C1C1C with a #2A2A2A edge.
 * Visual face 16px; hit area 44 × 44.
 */
function RadioGroupItem({ className, ...props }: RadioPrimitive.Root.Props) {
  return (
    <RadioPrimitive.Root
      data-slot="radio-group-item"
      className={cn(
        "group/radio-group-item peer border-workbench-well-edge bg-workbench-preview shadow-well focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background aria-invalid:ring-workbench-danger aria-invalid:ring-offset-workbench-background data-checked:bg-workbench-nav data-disabled:data-unchecked:border-workbench-disabled-edge data-disabled:data-unchecked:bg-workbench-disabled relative flex aspect-square size-4 shrink-0 items-center justify-center rounded-full border outline-none after:absolute after:-inset-[15px] focus-visible:ring-2 focus-visible:ring-offset-2 aria-invalid:ring-2 aria-invalid:ring-offset-2 data-checked:border-0 data-checked:shadow-[inset_0_1px_0_var(--color-workbench-nav-light),inset_0_-2px_0_var(--color-workbench-nav-edge)] data-checked:after:-inset-3.5 data-disabled:cursor-not-allowed data-disabled:data-unchecked:shadow-none",
        className
      )}
      {...props}
    >
      <RadioPrimitive.Indicator
        data-slot="radio-group-indicator"
        className="bg-workbench-nav-ink block size-[6px] rounded-full"
      />
    </RadioPrimitive.Root>
  );
}

export { RadioGroup, RadioGroupItem };
