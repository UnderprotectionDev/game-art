"use client";

import { GripVerticalIcon } from "lucide-react";
import * as ResizablePrimitive from "react-resizable-panels";

import { cn } from "../lib/utils";

function ResizablePanelGroup({
  className,
  ...props
}: ResizablePrimitive.GroupProps) {
  return (
    <ResizablePrimitive.Group
      data-slot="resizable-panel-group"
      className={cn(
        "flex h-full w-full aria-[orientation=vertical]:flex-col",
        className
      )}
      {...props}
    />
  );
}

function ResizablePanel({ ...props }: ResizablePrimitive.PanelProps) {
  return <ResizablePrimitive.Panel data-slot="resizable-panel" {...props} />;
}

function ResizableHandle({
  withHandle,
  className,
  ...props
}: ResizablePrimitive.SeparatorProps & {
  withHandle?: boolean;
}) {
  return (
    <ResizablePrimitive.Separator
      data-slot="resizable-handle"
      className={cn(
        // Paper Card · Resizable: a 1px #404040 divider that stays neutral
        // while dragging.
        "group/handle bg-workbench-divider focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background relative flex w-px items-center justify-center outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-1 after:-translate-x-1/2 focus-visible:ring-2 focus-visible:ring-offset-2 aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:w-full aria-[orientation=horizontal]:after:left-0 aria-[orientation=horizontal]:after:h-1 aria-[orientation=horizontal]:after:w-full aria-[orientation=horizontal]:after:translate-x-0 aria-[orientation=horizontal]:after:-translate-y-1/2 [&[aria-orientation=horizontal]>div]:rotate-90",
        className
      )}
      {...props}
    >
      {withHandle && (
        // Raised 12 × 24 grip (#50545B, 2px #0A0A0A bevel), 44 × 44 hit
        // area; only the grip turns blue while dragging.
        <div
          data-slot="resizable-handle-grip"
          className="rounded-control bg-workbench-control text-workbench-text group-active/handle:bg-workbench-selection group-active/handle:text-workbench-on-selection group-data-[separator=active]/handle:bg-workbench-selection group-data-[separator=active]/handle:text-workbench-on-selection relative z-10 flex h-6 w-3 shrink-0 items-center justify-center pb-0.5 shadow-[inset_0_1px_0_var(--color-workbench-raised-light),inset_0_-2px_0_var(--color-pixel-edge)] group-active/handle:shadow-[inset_0_1px_0_var(--color-workbench-selection-light),inset_0_-2px_0_var(--color-pixel-selection-low)] group-data-[separator=active]/handle:shadow-[inset_0_1px_0_var(--color-workbench-selection-light),inset_0_-2px_0_var(--color-pixel-selection-low)] after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2"
        >
          <GripVerticalIcon className="size-2.5" strokeWidth={2.5} />
        </div>
      )}
    </ResizablePrimitive.Separator>
  );
}

export { ResizableHandle, ResizablePanel, ResizablePanelGroup };
