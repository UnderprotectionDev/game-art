import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Display + feedback › Card · Badge (neutral chips,
 * counts, status tags), Card · Card (outline "Export reference" tag) and
 * Components · Foundations + actions › Status recipe. A badge never reads as
 * a button: no bevel, no solid fill. Status tags are flat 14% tints with
 * glyph and label in the status colour.
 */
const statusTag = "gap-1.5 leading-4 [&>svg]:[stroke-width:2.25]";

const badgeVariants = cva(
  "group/badge rounded-tag text-label focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden px-2 font-sans font-semibold whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-offset-2 [&>svg]:pointer-events-none [&>svg]:size-3.5",
  {
    variants: {
      variant: {
        // Paper "Variants": flat 8% #F2F2F2 chip, 13/18 600 #C9C9C9.
        default: "bg-workbench-text/8 text-workbench-muted-text leading-[18px]",
        // Paper "Meta": same chip with a mono value (64 × 64, PNG).
        meta: "bg-workbench-text/8 text-workbench-muted-text font-mono leading-[18px]",
        // Paper count ("+3"): min-width 26, 6px inset.
        count:
          "bg-workbench-text/8 text-workbench-muted-text min-w-[26px] px-[6px] leading-[18px]",
        // Paper Card · Card "outline Export reference": 1px #404040 ring.
        outline: "text-workbench-muted-text shadow-panel leading-4",
        "export-ready": cn(
          statusTag,
          "bg-status-export-ready/14 text-status-export-ready"
        ),
        "ready-with-waivers": cn(
          statusTag,
          "bg-status-ready-with-waivers/14 text-status-ready-with-waivers"
        ),
        "not-assessed": cn(
          statusTag,
          "bg-status-not-assessed/14 text-status-not-assessed"
        ),
        // Paper: Blocked keeps a 14% #FF3B6B tint, glyph and label #FF8FAB.
        blocked: cn(
          statusTag,
          "bg-status-blocked/14 text-workbench-danger-soft"
        ),
        "working-draft": cn(
          statusTag,
          "bg-status-working-draft/14 text-status-working-draft"
        ),
        processing: cn(
          statusTag,
          "bg-status-processing/14 text-status-processing"
        ),
        // Positive connection state (e.g. signed in); not an Asset status.
        success: cn(
          statusTag,
          "bg-workbench-success/14 text-workbench-success"
        ),
        // Neutral notice, e.g. verification still to come; not a status.
        info: cn(statusTag, "bg-workbench-info/14 text-workbench-info"),
        // Paper "2 missing": aggregate warning marker, not a status.
        warning: cn(
          statusTag,
          "bg-workbench-warning/14 text-workbench-warning"
        ),
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  });
}

export { Badge, badgeVariants };
