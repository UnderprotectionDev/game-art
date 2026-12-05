import { ChevronDownIcon } from "lucide-react";
import * as React from "react";

import { cn } from "../lib/utils";

type NativeSelectProps = Omit<React.ComponentProps<"select">, "size">;

/*
 * Registry primitive for a real HTML select; use the shared Select for Paper's
 * Simple Select card and consistent cross-browser menus. The closed
 * trigger is the Select well (40px, radius 8, 1px pixel edge, well shadow).
 * An empty-value option reads as a faint placeholder ("Choose a palette").
 *
 * The opened list follows the Select menu recipe when supported.
 * It is still a native select.
 * Chromium's customizable select (`appearance: base-select`, Electron 45)
 * carries the menu material: #141414 well, 1px pixel edge, radius 12, hard
 * 4px drop, 8px padding and 8px offset; 36px items with a 16px check lane.
 * Longer picker labels grow with the same 8px vertical inset instead of
 * clipping; the closed trigger remains a single-line 40px well.
 * Browsers without base-select keep the platform list.
 */
function NativeSelect({ className, ...props }: NativeSelectProps) {
  return (
    <div
      className={cn("group/native-select relative w-fit", className)}
      data-slot="native-select-wrapper"
    >
      <select
        data-slot="native-select"
        className="rounded-card border-workbench-well-edge bg-workbench-preview text-data text-workbench-text shadow-well focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background disabled:border-workbench-disabled-edge disabled:bg-workbench-disabled disabled:text-workbench-utility-disabled-text has-[option[value='']:checked]:text-workbench-faint-text aria-invalid:ring-workbench-danger aria-invalid:ring-offset-workbench-background [&::picker(select)]:rounded-overlay [&::picker(select)]:border-pixel-edge [&::picker(select)]:bg-workbench-preview [&::picker(select)]:text-workbench-text [&::picker(select)]:shadow-menu h-10 w-full min-w-0 appearance-none truncate border pr-[34px] pl-3 font-sans leading-5 outline-none select-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:shadow-none aria-invalid:ring-2 aria-invalid:ring-offset-2 supports-[appearance:base-select]:flex supports-[appearance:base-select]:[appearance:base-select] supports-[appearance:base-select]:items-center [&::picker(select)]:mt-2 [&::picker(select)]:mb-2 [&::picker(select)]:w-[anchor-size(width)] [&::picker(select)]:min-w-0 [&::picker(select)]:[appearance:base-select] [&::picker(select)]:flex-col [&::picker(select)]:gap-0.5 [&::picker(select)]:border [&::picker(select)]:p-2 [&::picker(select)]:font-sans open:[&::picker(select)]:flex [&::picker-icon]:hidden"
        {...props}
      />
      <ChevronDownIcon
        className="text-workbench-faint-text pointer-events-none absolute top-1/2 right-[10px] size-4 -translate-y-1/2 select-none"
        aria-hidden="true"
        data-slot="native-select-icon"
      />
    </div>
  );
}

function NativeSelectOption({
  className,
  ...props
}: React.ComponentProps<"option">) {
  return (
    <option
      data-slot="native-select-option"
      className={cn(
        "bg-[Canvas] text-[CanvasText]",
        // Paper Select item, applied where the list is customizable.
        "supports-[appearance:base-select]:rounded-control supports-[appearance:base-select]:text-data supports-[appearance:base-select]:text-workbench-text supports-[appearance:base-select]:hover:bg-workbench-panel supports-[appearance:base-select]:hover:inset-ring-workbench-control-outline supports-[appearance:base-select]:focus-visible:bg-workbench-panel supports-[appearance:base-select]:focus-visible:inset-ring-workbench-control-outline supports-[appearance:base-select]:disabled:text-workbench-utility-disabled-text supports-[appearance:base-select]:relative supports-[appearance:base-select]:flex supports-[appearance:base-select]:min-h-9 supports-[appearance:base-select]:min-w-0 supports-[appearance:base-select]:items-center supports-[appearance:base-select]:bg-transparent supports-[appearance:base-select]:py-2 supports-[appearance:base-select]:pr-2 supports-[appearance:base-select]:pl-9 supports-[appearance:base-select]:leading-5 supports-[appearance:base-select]:font-medium supports-[appearance:base-select]:[overflow-wrap:anywhere] supports-[appearance:base-select]:whitespace-normal supports-[appearance:base-select]:outline-none supports-[appearance:base-select]:checked:font-semibold supports-[appearance:base-select]:hover:inset-ring supports-[appearance:base-select]:focus-visible:inset-ring supports-[appearance:base-select]:disabled:hover:bg-transparent supports-[appearance:base-select]:disabled:hover:inset-ring-0",
        // Check lane: the Paper Select check (16px, stroke 2.5) as a mask
        // filled with the item colour.
        "supports-[appearance:base-select]:[&::checkmark]:absolute supports-[appearance:base-select]:[&::checkmark]:left-2 supports-[appearance:base-select]:[&::checkmark]:size-4 supports-[appearance:base-select]:[&::checkmark]:bg-current supports-[appearance:base-select]:[&::checkmark]:content-[''] supports-[appearance:base-select]:[&::checkmark]:[mask:url(data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2024%2024%27%20fill=%27none%27%20stroke=%27black%27%20stroke-width=%272.5%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27%3E%3Cpath%20d=%27M20%206%209%2017l-5-5%27/%3E%3C/svg%3E)_center/16px_no-repeat]",
        className
      )}
      {...props}
    />
  );
}

function NativeSelectOptGroup({
  className,
  ...props
}: React.ComponentProps<"optgroup">) {
  return (
    <optgroup
      data-slot="native-select-optgroup"
      className={cn(
        "supports-[appearance:base-select]:text-workbench-text bg-[Canvas] text-[CanvasText] supports-[appearance:base-select]:bg-transparent",
        className
      )}
      {...props}
    />
  );
}

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption };
