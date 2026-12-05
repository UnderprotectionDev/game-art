import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Forms + inputs › Card · Textarea. The Input well
 * (1px pixel edge, inner shade, lower lip), 104px tall (64 compact), 12px
 * side and 10px top inset, 14/22 text. Disabled flattens like Input.
 */
const textareaVariants = cva(
  "rounded-card border-workbench-well-edge bg-workbench-preview text-action-compact leading-doc-body text-workbench-text caret-workbench-text shadow-well placeholder:text-workbench-faint-text hover:bg-workbench-field-hover focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background aria-invalid:ring-workbench-danger aria-invalid:ring-offset-workbench-background disabled:border-workbench-disabled-edge disabled:bg-workbench-disabled disabled:text-workbench-utility-disabled-text disabled:placeholder:text-workbench-utility-disabled-text flex field-sizing-content w-full border px-3 py-[10px] font-sans outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:shadow-none aria-invalid:ring-2 aria-invalid:ring-offset-2",
  {
    variants: {
      size: {
        // Paper Textarea: 104px tall.
        default: "min-h-[104px]",
        // Paper Textarea › Disabled · Compact: 64px tall.
        compact: "min-h-16",
      },
    },
    defaultVariants: { size: "default" },
  }
);

function Textarea({
  className,
  size = "default",
  ...props
}: React.ComponentProps<"textarea"> & VariantProps<typeof textareaVariants>) {
  return (
    <textarea
      data-slot="textarea"
      data-size={size}
      className={cn(textareaVariants({ size }), className)}
      {...props}
    />
  );
}

export { Textarea };
