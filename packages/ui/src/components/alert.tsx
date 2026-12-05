import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Display + feedback › Card · Alert. Flat #2A2A2A
 * surface with a 1px #404040 ring (radius 8, no bevel), 16px padding, 12px
 * gap. The leading icon becomes a flat 32px glyph block (radius 6, no bevel)
 * filled with the variant colour, aligned to the title line.
 */
const alertVariants = cva(
  "group/alert rounded-card bg-workbench-surface-quiet text-workbench-text shadow-panel *:[svg]:rounded-control relative grid w-full content-start gap-x-3 gap-y-0.5 p-4 text-left font-sans has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pr-18 has-[>svg]:grid-cols-[auto_1fr] *:[svg]:row-span-2 *:[svg]:size-8 *:[svg]:shrink-0 *:[svg]:p-2",
  {
    variants: {
      variant: {
        // Paper "Autosave is on": graphite block, white glyph.
        default:
          "*:[svg]:bg-workbench-control *:[svg]:text-workbench-on-selection",
        // Paper "Export ready".
        success:
          "*:[svg]:bg-workbench-success *:[svg]:text-workbench-on-action",
        // Paper "2 Candidates awaiting approval".
        warning:
          "*:[svg]:bg-workbench-warning *:[svg]:text-workbench-on-action",
        // Paper "Export failed".
        destructive:
          "*:[svg]:bg-workbench-danger *:[svg]:text-workbench-on-action",
        // Paper "Palette Lock is on".
        info: "*:[svg]:bg-workbench-info *:[svg]:text-workbench-on-action",
        // Paper "Waiting for review".
        review: "*:[svg]:bg-workbench-review *:[svg]:text-workbench-nav-ink",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "text-data text-workbench-text [&_a]:text-workbench-link leading-5 font-semibold group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:decoration-1",
        className
      )}
      {...props}
    />
  );
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "text-label text-workbench-muted-text [&_a]:text-workbench-link leading-[18px] text-balance group-has-[>svg]/alert:col-start-2 md:text-pretty [&_a]:underline [&_a]:decoration-1 [&_p:not(:last-child)]:mb-4",
        className
      )}
      {...props}
    />
  );
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-action"
      className={cn("absolute top-2 right-2", className)}
      {...props}
    />
  );
}

export { Alert, AlertTitle, AlertDescription, AlertAction };
