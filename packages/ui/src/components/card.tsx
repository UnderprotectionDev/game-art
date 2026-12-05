import * as React from "react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Display + feedback › Card · Card (canonical asset
 * card). Flat #2A2A2A, radius 8, 1px #404040 ring, no bevel. Body padding
 * 16; tags sit 10px below the name/meta block. A leading media well
 * (`data-slot="card-media"` or an image) runs edge to edge, and the body
 * keeps its 16px inset below it.
 */
function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "group/card rounded-card bg-workbench-surface-quiet text-workbench-text shadow-panel *:[img:first-child]:rounded-t-card *:[img:last-child]:rounded-b-card flex flex-col gap-[10px] overflow-hidden py-(--card-spacing) font-sans [--card-spacing:--spacing(4)] has-[>[data-slot=card-media]:first-child]:pt-0 has-[>img:first-child]:pt-0 *:data-[slot=card-media]:first:mb-1.5 *:[img:first-child]:mb-1.5",
        className
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "group/card-header rounded-t-card @container/card-header grid auto-rows-min items-start gap-0.5 px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)",
        className
      )}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn(
        "text-subhead text-workbench-text leading-5 font-semibold",
        className
      )}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn(
        "text-data text-workbench-muted-text leading-[18px]",
        className
      )}
      {...props}
    />
  );
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-(--card-spacing)", className)}
      {...props}
    />
  );
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex items-center px-(--card-spacing)", className)}
      {...props}
    />
  );
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
};
