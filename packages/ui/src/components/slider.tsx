import { Slider as SliderPrimitive } from "@base-ui/react/slider";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Forms + inputs › Card · Slider. 6px recessed rail
 * (#141414, radius 3, 1px pixel edge, inset well shade) inset 12px inside a
 * 16px-high control, #EBEBEB active range, 18px nav thumb (#EBEBEB face,
 * 1px light top, 2px #B4B4B4 base) centred on its value; hit area 44 × 44.
 * Disabled: flat #1C1C1C rail with a #2A2A2A edge, #4A4A4A range, #383B40
 * thumb without bevel.
 */
function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  "aria-label": ariaLabel,
  ...props
}: SliderPrimitive.Root.Props) {
  const _values = Array.isArray(value)
    ? value
    : Array.isArray(defaultValue)
      ? defaultValue
      : [min, max];

  return (
    <SliderPrimitive.Root
      className={cn(
        "data-horizontal:w-full data-horizontal:px-3 data-vertical:h-full data-vertical:py-3",
        className
      )}
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      aria-label={ariaLabel}
      thumbAlignment="center"
      {...props}
    >
      <SliderPrimitive.Control className="group/slider relative flex w-full touch-none items-center select-none data-horizontal:h-4 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-4 data-vertical:flex-col">
        <SliderPrimitive.Track
          data-slot="slider-track"
          className="bg-workbench-preview data-disabled:bg-workbench-disabled relative grow rounded-[3px] shadow-[inset_0_1px_2px_var(--color-workbench-well-shade),0_0_0_1px_var(--color-workbench-well-edge)] select-none data-disabled:shadow-[0_0_0_1px_var(--color-workbench-disabled-edge)] data-horizontal:h-[6px] data-horizontal:w-full data-vertical:h-full data-vertical:w-[6px]"
        >
          <SliderPrimitive.Indicator
            data-slot="slider-range"
            className="bg-workbench-nav data-disabled:bg-workbench-border-strong rounded-[3px] select-none data-horizontal:h-full data-vertical:w-full"
          />
        </SliderPrimitive.Track>
        {Array.from({ length: _values.length }, (_, index) => (
          <SliderPrimitive.Thumb
            data-slot="slider-thumb"
            key={index}
            // The range input carries the accessible name, not the group.
            aria-label={ariaLabel}
            className="bg-workbench-nav has-focus-visible:ring-workbench-focus has-focus-visible:ring-offset-workbench-background data-disabled:bg-workbench-utility-disabled border-pixel-edge shadow-raised-nav relative block size-[18px] shrink-0 rounded-full border select-none after:absolute after:-inset-[13px] has-focus-visible:ring-2 has-focus-visible:ring-offset-2 data-disabled:pointer-events-none data-disabled:shadow-none"
          />
        ))}
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}

export { Slider };
