import * as React from "react";

import { cn } from "../lib/utils";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./collapsible";

/*
 * Paper: Components · Production + library › Card · Trace. Package
 * verification steps on the data-panel recipe: #232323 panel, 1px #404040
 * inset ring, radius 8, #404040 dividers. A failed step (and its expanded
 * cause) is wrapped in a 2px #FF3B6B inset outline on #333333; the divider
 * after the failed group is dropped because the outline already separates it.
 */
const traceFocus =
  "outline-none focus-visible:ring-2 focus-visible:ring-workbench-focus focus-visible:ring-offset-2 focus-visible:ring-offset-workbench-background";

function Trace({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="trace"
      className={cn(
        "divide-workbench-divider rounded-card bg-workbench-background shadow-panel flex w-full min-w-0 flex-col divide-y overflow-clip",
        "[&>[data-slot=trace-collapsible]:has([data-status=error])+*]:border-t-0 [&>[data-status=error]+*]:border-t-0",
        "*:has-[>[data-slot=trace-line]]:flex *:has-[>[data-slot=trace-line]]:w-full *:has-[>[data-slot=trace-line]]:min-w-0 *:has-[>[data-slot=trace-line]]:text-left",
        "*:has-[>[data-slot=trace-line]]:focus-visible:ring-workbench-focus *:has-[>[data-slot=trace-line]]:focus-visible:ring-offset-workbench-background *:has-[>[data-slot=trace-line]]:outline-none *:has-[>[data-slot=trace-line]]:focus-visible:ring-2 *:has-[>[data-slot=trace-line]]:focus-visible:ring-offset-2",
        className
      )}
      {...props}
    />
  );
}

/*
 * Paper step row: 44px, pl-12 pr-16, gap 12. Paper draws three step states:
 * done (default), failed (`error`) and skipped. `running` and `pending` have
 * no Paper state; they keep the done typography and the neutral (skipped)
 * plate so they never claim success.
 */
function TraceLine({
  className,
  status,
  ...props
}: React.ComponentProps<"span"> & {
  status?: "running" | "error" | "pending" | "skipped";
}) {
  return (
    <span
      data-slot="trace-line"
      data-status={status}
      className={cn(
        "group/trace-line data-[status=running]:*:data-[slot=trace-title]:shimmer flex h-11 w-full min-w-0 shrink-0 items-center gap-3 pr-4 pl-3 text-left transition-colors in-[a,button]:cursor-pointer",
        "data-[status=error]:not-in-data-[slot=trace-collapsible]:bg-workbench-panel data-[status=error]:not-in-data-[slot=trace-collapsible]:shadow-[inset_0_0_0_2px_var(--color-workbench-danger)]",
        // A failed group at the panel edge takes the panel's corner so its
        // outline is not clipped by the panel's rounded clip.
        "first:rounded-t-card last:rounded-b-card",
        className
      )}
      {...props}
    />
  );
}

/* Paper state plate: 28px, radius 6, flat (no bevel), 14px glyph. */
function TraceIcon({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="trace-icon"
      aria-hidden="true"
      className={cn(
        "rounded-control bg-workbench-success text-workbench-on-action flex size-7 shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3.5",
        "group-data-[status=error]/trace-line:bg-workbench-danger",
        "group-data-[status=skipped]/trace-line:bg-workbench-control group-data-[status=skipped]/trace-line:text-workbench-muted-text",
        "group-data-[status=pending]/trace-line:bg-workbench-control group-data-[status=pending]/trace-line:text-workbench-muted-text",
        "group-data-[status=running]/trace-line:bg-workbench-control group-data-[status=running]/trace-line:text-workbench-muted-text",
        className
      )}
      {...props}
    />
  );
}

/* Paper step label: Mitr 15/18 600, #F2F2F2; skipped uses #ABABAB. */
function TraceTitle({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="trace-title"
      className={cn(
        "text-body text-workbench-text motion-reduce:shimmer-none group-data-[status=skipped]/trace-line:text-workbench-faint-text min-w-0 flex-1 truncate font-sans leading-[18px] font-semibold",
        className
      )}
      {...props}
    />
  );
}

/*
 * Paper step result: Atkinson Hyperlegible Mono 13/18 on the right, #C9C9C9;
 * failed #FF8FAB, skipped #ABABAB.
 */
function TraceDescription({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="trace-description"
      className={cn(
        "text-label text-workbench-muted-text group-data-[status=error]/trace-line:text-workbench-danger-soft group-data-[status=skipped]/trace-line:text-workbench-faint-text shrink-0 font-mono leading-[18px] tabular-nums",
        className
      )}
      {...props}
    />
  );
}

function TraceCollapsible({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Collapsible>, "open"> &
  (
    | { open?: undefined }
    | {
        open: boolean;
        onOpenChange: NonNullable<
          React.ComponentProps<typeof Collapsible>["onOpenChange"]
        >;
      }
  )) {
  return (
    <Collapsible
      data-slot="trace-collapsible"
      className={cn(
        "group/trace-collapsible flex w-full min-w-0 shrink-0 flex-col",
        "has-data-[status=error]:bg-workbench-panel first:rounded-t-card last:rounded-b-card has-data-[status=error]:shadow-[inset_0_0_0_2px_var(--color-workbench-danger)]",
        className
      )}
      {...props}
    />
  );
}

/*
 * The step row is the trigger. Paper draws no disclosure glyph on the
 * expanded failed step, so none is rendered.
 */
function TraceCollapsibleTrigger({
  className,
  ...props
}: React.ComponentProps<typeof CollapsibleTrigger>) {
  return (
    <CollapsibleTrigger
      data-slot="trace-collapsible-trigger"
      className={cn(
        "group/trace-collapsible-trigger flex w-full min-w-0 cursor-pointer text-left",
        traceFocus,
        className
      )}
      {...props}
    />
  );
}

/*
 * Paper failed cause row: indented 52px under the label, pr-12 pb-12, gap 12,
 * Mitr 14/20 in #FF8FAB; the first child grows. A Button inside (Retry:
 * label Mitr 14/18 600) gets the Paper 44 × 44 hit area around its 36px face.
 */
function TraceCollapsibleContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CollapsibleContent>) {
  return (
    <CollapsibleContent
      data-slot="trace-collapsible-content"
      className="h-(--collapsible-panel-height) min-w-0 overflow-hidden transition-[height] duration-120 data-ending-style:h-0 data-starting-style:h-0"
      {...props}
    >
      <div
        data-slot="trace-collapsible-content-inner"
        className={cn(
          "text-data text-workbench-muted-text group-has-data-[status=error]/trace-collapsible:text-workbench-danger-soft flex min-w-0 items-center gap-3 pr-3 pb-3 pl-[52px] font-sans leading-5 wrap-break-word",
          "*:first:min-w-0 *:first:flex-1",
          "*:data-[slot=button]:text-action-compact *:data-[slot=button]:relative *:data-[slot=button]:mx-[3px] *:data-[slot=button]:my-1 *:data-[slot=button]:leading-[18px]",
          className
        )}
      >
        {children}
      </div>
    </CollapsibleContent>
  );
}

export {
  Trace,
  TraceLine,
  TraceIcon,
  TraceTitle,
  TraceDescription,
  TraceCollapsible,
  TraceCollapsibleTrigger,
  TraceCollapsibleContent,
};
