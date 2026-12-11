"use client";

import { Meter as MeterPrimitive } from "@base-ui/react/meter";

import { cn } from "../lib/utils";

const SEGMENTS = 20;

/* Segmented 0–100 level, e.g. a usage quota. Not for task progress. */
function Meter({ className, value, ...props }: MeterPrimitive.Root.Props) {
  const filled = Math.round((value / 100) * SEGMENTS);
  return (
    <MeterPrimitive.Root
      value={value}
      locale="en-US"
      data-slot="meter"
      {...props}
    >
      <MeterPrimitive.Track
        data-slot="meter-track"
        className={cn(
          "border-pixel-edge bg-workbench-preview flex gap-1 rounded-[8px] border p-2.5 shadow-[inset_0_1px_2px_var(--color-workbench-well-shade)]",
          className
        )}
      >
        {Array.from({ length: SEGMENTS }, (_, index) => (
          <span
            key={index}
            data-filled={index < filled}
            className="bg-workbench-border data-[filled=true]:bg-workbench-data h-[15px] flex-1 rounded-[3px]"
          />
        ))}
      </MeterPrimitive.Track>
    </MeterPrimitive.Root>
  );
}

export { Meter };
