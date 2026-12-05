import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../lib/utils";
import { Separator } from "./separator";

function ItemGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      role="list"
      data-slot="item-group"
      className={cn(
        "group/item-group rounded-card bg-workbench-surface-quiet flex w-full flex-col overflow-clip",
        className
      )}
      {...props}
    />
  );
}

function ItemSeparator({
  className,
  ...props
}: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-slot="item-separator"
      orientation="horizontal"
      className={className}
      {...props}
    />
  );
}

/*
 * Paper: Components · Display + feedback › Card · Item. List row with media,
 * content and a trailing action: 12px row inset, 12px gap. Rows inside an
 * ItemGroup sit on the group's flat #2A2A2A surface, divided by 1px #404040
 * lines. Selected row (`data-selected="true"`): #2A2A2A with a 2px #5C8BF2 inset
 * outline.
 */
const itemVariants = cva(
  "group/item text-workbench-text focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background data-selected:bg-workbench-row-selected data-selected:outline-workbench-selection-light flex w-full flex-wrap items-center font-sans outline-none focus-visible:ring-2 focus-visible:ring-offset-2 data-selected:outline-2 data-selected:-outline-offset-2 data-selected:outline-solid",
  {
    variants: {
      variant: {
        // Row on its group's surface.
        default: "bg-transparent",
        // Paper Token roles "row · flat": standalone #2A2A2A row, radius 8.
        muted: "rounded-card bg-workbench-surface-quiet",
      },
      size: {
        default: "gap-3 p-3",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

function Item({
  className,
  variant = "default",
  size = "default",
  render,
  ...props
}: useRender.ComponentProps<"div"> & VariantProps<typeof itemVariants>) {
  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(itemVariants({ variant, size, className })),
      },
      props
    ),
    render,
    state: {
      slot: "item",
      variant,
      size,
    },
  });
}

const itemMediaVariants = cva(
  "flex shrink-0 items-center justify-center gap-2 [&_svg]:pointer-events-none",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        // Paper: 40px #141414 thumbnail well, 1px #0A0A0A edge, radius 8.
        icon: "rounded-card border-pixel-edge bg-workbench-preview text-workbench-text size-10 border [&_svg:not([class*='size-'])]:size-4",
        // Paper: sprite at 32px inside the same well, never smoothed.
        image:
          "rounded-card border-pixel-edge bg-workbench-preview size-10 overflow-hidden border [&_img]:size-8 [&_img]:object-contain [&_img]:[image-rendering:pixelated]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function ItemMedia({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof itemMediaVariants>) {
  return (
    <div
      data-slot="item-media"
      data-variant={variant}
      className={cn(itemMediaVariants({ variant, className }))}
      {...props}
    />
  );
}

function ItemContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-content"
      className={cn(
        "flex min-w-0 flex-1 flex-col gap-0.5 [&+[data-slot=item-content]]:flex-none",
        className
      )}
      {...props}
    />
  );
}

function ItemTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-title"
      className={cn(
        "text-subhead text-workbench-text line-clamp-1 flex w-fit items-center gap-2 leading-5 font-semibold",
        className
      )}
      {...props}
    />
  );
}

function ItemDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="item-description"
      className={cn(
        "text-data text-workbench-muted-text [&>a]:text-workbench-link line-clamp-2 text-left leading-[18px] font-normal [&>a]:underline [&>a]:decoration-1",
        className
      )}
      {...props}
    />
  );
}

function ItemActions({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-actions"
      className={cn("flex items-center gap-2", className)}
      {...props}
    />
  );
}

function ItemHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-header"
      className={cn(
        "flex basis-full items-center justify-between gap-2",
        className
      )}
      {...props}
    />
  );
}

function ItemFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="item-footer"
      className={cn(
        "flex basis-full items-center justify-between gap-2",
        className
      )}
      {...props}
    />
  );
}

export {
  Item,
  ItemMedia,
  ItemContent,
  ItemActions,
  ItemGroup,
  ItemSeparator,
  ItemTitle,
  ItemDescription,
  ItemHeader,
  ItemFooter,
};
