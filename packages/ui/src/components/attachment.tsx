import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";

/*
 * Paper: Components · Editor + import › Card · Attachment rows. One 52px row
 * per pending file in the Import Inbox: name (220), type · size (130), flat
 * state tag (140), plain-language message (grows) and an 80px action slot.
 * Data panel on #232323 with a 1px #404040 ring and #404040 dividers. A
 * failed row is #333333 with a 2px #FF3B6B inset outline; Retry is its only
 * action.
 *
 * State mapping (shadcn → Paper): idle → Idle, uploading → Importing,
 * processing → Processing, error → Failed, done → Added.
 */
function Attachment({
  className,
  state = "done",
  ...props
}: React.ComponentProps<"div"> & {
  state?: "idle" | "uploading" | "processing" | "error" | "done";
}) {
  return (
    <div
      data-slot="attachment"
      data-state={state}
      className={cn(
        "group/attachment data-[state=error]:bg-workbench-panel first:rounded-t-card last:rounded-b-card relative flex min-h-[52px] w-full min-w-0 shrink-0 items-center gap-4 px-4 py-1 data-[state=error]:shadow-[inset_0_0_0_2px_var(--color-workbench-danger)]",
        className
      )}
      {...props}
    />
  );
}

/*
 * Paper draws no media slot in attachment rows; only layout is kept so
 * existing compositions still render.
 */
const attachmentMediaVariants = cva(
  "relative flex aspect-square w-10 shrink-0 items-center justify-center overflow-hidden [&_svg]:pointer-events-none",
  {
    variants: {
      variant: {
        icon: "",
        image:
          "opacity-60 group-data-[state=done]/attachment:opacity-100 group-data-[state=idle]/attachment:opacity-100 *:[img]:aspect-square *:[img]:w-full *:[img]:object-cover",
      },
    },
    defaultVariants: {
      variant: "icon",
    },
  }
);

function AttachmentMedia({
  className,
  variant = "icon",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof attachmentMediaVariants>) {
  return (
    <div
      data-slot="attachment-media"
      data-variant={variant}
      className={cn(attachmentMediaVariants({ variant }), className)}
      {...props}
    />
  );
}

/* Holds the FILE and TYPE · SIZE columns with the row's 16px column gap. */
function AttachmentContent({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment-content"
      className={cn("flex min-w-0 shrink-0 items-center gap-4", className)}
      {...props}
    />
  );
}

/* Paper FILE column: 220px, Mitr 15/20 600, #F2F2F2. */
function AttachmentTitle({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="attachment-title"
      className={cn(
        "text-body text-workbench-text block w-[220px] min-w-0 shrink-0 truncate font-sans leading-5 font-semibold",
        className
      )}
      {...props}
    />
  );
}

/* Paper TYPE · SIZE column: 130px, Atkinson Hyperlegible Mono 13/18, #C9C9C9. */
function AttachmentDescription({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="attachment-description"
      className={cn(
        "text-label text-workbench-muted-text block w-[130px] min-w-0 shrink-0 truncate font-mono leading-[18px]",
        className
      )}
      {...props}
    />
  );
}

/*
 * Paper STATE column: 140px slot holding a flat 24px tag, radius 4, the state
 * colour at 14% as fill, a 14px glyph and Mitr 13/16 600 label. Idle uses Not
 * Assessed #BCC0C7, Importing and Processing the teal processing colour,
 * Failed #FF3B6B fill with #FF8FAB ink, Added the export-ready green.
 */
function AttachmentState({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span data-slot="attachment-state" className="flex w-[140px] shrink-0">
      <span
        className={cn(
          "rounded-tag text-label inline-flex h-6 items-center gap-1.5 px-2 font-sans leading-4 font-semibold whitespace-nowrap [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
          "bg-status-export-ready/14 text-status-export-ready",
          "group-data-[state=idle]/attachment:bg-status-not-assessed/14 group-data-[state=idle]/attachment:text-status-not-assessed",
          "group-data-[state=uploading]/attachment:bg-status-processing/14 group-data-[state=uploading]/attachment:text-status-processing",
          "group-data-[state=processing]/attachment:bg-status-processing/14 group-data-[state=processing]/attachment:text-status-processing",
          "group-data-[state=error]/attachment:bg-workbench-danger/14 group-data-[state=error]/attachment:text-workbench-danger-soft",
          className
        )}
        {...props}
      >
        {children}
      </span>
    </span>
  );
}

/*
 * Paper MESSAGE column: grows, Mitr 14/20, #C9C9C9; #FF8FAB on a failed row.
 * Children are laid out in a row with a 12px gap (Importing shows a progress
 * bar and percentage here).
 */
function AttachmentMessage({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="attachment-message"
      className={cn(
        "text-data text-workbench-muted-text group-data-[state=error]/attachment:text-workbench-danger-soft flex min-w-0 flex-1 items-center gap-3 font-sans leading-5",
        className
      )}
      {...props}
    />
  );
}

/*
 * Paper action slot: 80px, right-aligned; render it on every row so the
 * columns stay aligned. Only a failed row carries an action (Retry).
 */
function AttachmentActions({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment-actions"
      className={cn(
        "relative z-20 flex w-[80px] shrink-0 items-center justify-end",
        className
      )}
      {...props}
    />
  );
}

/*
 * Paper Retry: raised Utility face 36px (Button secondary · compact, label
 * Mitr 14/18 600) inside a 44 × 44 hit area.
 */
function AttachmentAction({
  className,
  variant,
  size = "compact",
  ...props
}: React.ComponentProps<typeof Button>) {
  return (
    <Button
      data-slot="attachment-action"
      variant={variant ?? "secondary"}
      size={size}
      className={cn(
        "text-action-compact relative mx-[3px] my-1 leading-[18px]",
        className
      )}
      {...props}
    />
  );
}

function AttachmentTrigger({
  className,
  render,
  type,
  ...props
}: useRender.ComponentProps<"button">) {
  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(
      {
        type: render ? type : (type ?? "button"),
        className: cn(
          "focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background absolute inset-0 z-10 outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
          className
        ),
      },
      props
    ),
    render,
    state: {
      slot: "attachment-trigger",
    },
  });
}

/* Paper data panel: #232323, radius 8, 1px #404040 ring, #404040 dividers. */
function AttachmentGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment-group"
      className={cn(
        "divide-workbench-divider rounded-card bg-workbench-background flex min-w-0 flex-col divide-y overflow-clip shadow-[0_0_0_1px_var(--color-workbench-border)]",
        className
      )}
      {...props}
    />
  );
}

export {
  Attachment,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentContent,
  AttachmentTitle,
  AttachmentDescription,
  AttachmentState,
  AttachmentMessage,
  AttachmentActions,
  AttachmentAction,
  AttachmentTrigger,
};
