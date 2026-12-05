import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import * as React from "react";

import { cn } from "../lib/utils";

function ScrollArea({
  className,
  children,
  ...props
}: ScrollAreaPrimitive.Root.Props) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      className={cn("relative", className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        data-slot="scroll-area-viewport"
        className="focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background size-full rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  );
}

function ScrollBar({
  className,
  orientation = "vertical",
  ...props
}: ScrollAreaPrimitive.Scrollbar.Props) {
  return (
    <ScrollAreaPrimitive.Scrollbar
      data-slot="scroll-area-scrollbar"
      data-orientation={orientation}
      orientation={orientation}
      className={cn(
        // Paper Card · Scroll Area: 6px #191919 track with a #7A7A7A thumb
        // that stays visible at rest. Vertical: 3px from the edge, 4px
        // from the ends; horizontal: 3px from the bottom, 4px from the ends.
        "bg-workbench-sidebar flex touch-none rounded-full select-none data-horizontal:mx-1 data-horizontal:mb-[3px] data-horizontal:h-[6px] data-horizontal:flex-col data-vertical:my-1 data-vertical:mr-[3px] data-vertical:w-[6px]",
        className
      )}
      {...props}
    >
      <ScrollAreaPrimitive.Thumb
        data-slot="scroll-area-thumb"
        className="bg-workbench-thumb relative flex-1 rounded-full"
      />
    </ScrollAreaPrimitive.Scrollbar>
  );
}

export { ScrollArea, ScrollBar };
