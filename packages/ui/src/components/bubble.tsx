import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../lib/utils";

function BubbleGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="bubble-group"
      className={cn("flex min-w-0 flex-col gap-2", className)}
      {...props}
    />
  );
}

const bubbleVariants = cva(
  "group/bubble relative flex w-fit max-w-[80%] min-w-0 flex-col gap-1 group-data-[align=end]/message:self-end data-[align=end]:self-end data-[variant=ghost]:max-w-full",
  {
    variants: {
      variant: {
        default:
          "*:data-[slot=bubble-content]:bg-workbench-action *:data-[slot=bubble-content]:text-workbench-on-action [&>[data-slot=bubble-content]:is(button,a):hover]:bg-workbench-action-hover",
        secondary:
          "*:data-[slot=bubble-content]:bg-workbench-control *:data-[slot=bubble-content]:text-workbench-text [&>[data-slot=bubble-content]:is(button,a):hover]:bg-workbench-utility-hover",
        outline:
          "*:data-[slot=bubble-content]:border-workbench-border *:data-[slot=bubble-content]:bg-workbench-background [&>[data-slot=bubble-content]:is(button,a):hover]:text-workbench-text",
        ghost:
          "[&>[data-slot=bubble-content]:is(button,a):hover]:text-workbench-text border-none *:data-[slot=bubble-content]:rounded-none *:data-[slot=bubble-content]:bg-transparent *:data-[slot=bubble-content]:p-0",
        destructive:
          "*:data-[slot=bubble-content]:bg-workbench-danger/14 *:data-[slot=bubble-content]:text-workbench-danger-soft",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function Bubble({
  variant = "default",
  align = "start",
  className,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof bubbleVariants> & {
    align?: "start" | "end";
  }) {
  return (
    <div
      data-slot="bubble"
      data-variant={variant}
      data-align={align}
      className={cn(bubbleVariants({ variant }), className)}
      {...props}
    />
  );
}

function BubbleContent({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">) {
  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(
          "[button,a]:focus-visible:ring-workbench-focus [button,a]:focus-visible:ring-offset-workbench-background rounded-card text-data w-fit max-w-full min-w-0 overflow-hidden border border-transparent px-3 py-2 leading-5 wrap-break-word group-data-[align=end]/bubble:self-end [button]:text-left [button,a]:transition-colors [button,a]:outline-none [button,a]:focus-visible:ring-2 [button,a]:focus-visible:ring-offset-2",
          className
        ),
      },
      props
    ),
    render,
    state: {
      slot: "bubble-content",
    },
  });
}

/*
 * No Paper card. shadcn's chip relied on the undefined `--muted`, so it had
 * no face; it now uses the Paper card surface (#333333) with a 2px cut-out
 * ring in the page surface, and a fixed 24px height so the emoji and count
 * share one centre line.
 */
const bubbleReactionsVariants = cva(
  "bg-workbench-panel text-workbench-text ring-workbench-background text-label absolute z-10 flex h-6 w-fit shrink-0 items-center justify-center gap-1 rounded-full px-2 leading-[18px] font-semibold tabular-nums ring-2 has-[button]:p-0",
  {
    variants: {
      side: {
        top: "top-0 -translate-y-1/2",
        bottom: "bottom-0 translate-y-1/2",
      },
      align: {
        start: "left-3",
        end: "right-3",
      },
    },
    defaultVariants: {
      side: "bottom",
      align: "end",
    },
  }
);

function BubbleReactions({
  side = "bottom",
  align = "end",
  className,
  ...props
}: React.ComponentProps<"div"> & {
  align?: "start" | "end";
  side?: "top" | "bottom";
}) {
  return (
    <div
      data-slot="bubble-reactions"
      data-align={align}
      data-side={side}
      className={cn(bubbleReactionsVariants({ side, align }), className)}
      {...props}
    />
  );
}

export { BubbleGroup, Bubble, BubbleContent, BubbleReactions };
