"use client";

import { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu";
import { ChevronRightIcon, CheckIcon } from "lucide-react";
import * as React from "react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Navigation + menus › Card · Context Menu. Same panel,
 * rows, flat #333333 highlight with a 1px #7A7A7A ring and shortcut lane as
 * the dropdown (shared MENU recipe): #141414 surface, 1px #0A0A0A edge,
 * radius 12, hard 4px drop shadow, 8px inset, 36px rows, 16px icon lane.
 */
const menuPopupClassName =
  "rounded-overlay border border-pixel-edge bg-workbench-preview p-2 font-sans text-workbench-text shadow-menu";

// Paper single-line row: 20px text + 8px inset on each edge. Longer
// labels grow instead of extending outside their highlighted surface.
const menuRowClassName =
  "relative flex min-h-9 cursor-default items-center gap-2 rounded-control px-2 py-2 text-data leading-5 font-medium text-workbench-text outline-hidden select-none data-highlighted:bg-workbench-panel data-highlighted:shadow-[inset_0_0_0_1px_var(--color-workbench-control-outline)] data-disabled:pointer-events-none data-disabled:text-workbench-utility-disabled-text data-inset:pl-8 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:text-workbench-muted-text data-highlighted:[&_svg]:text-workbench-text [&_svg:not([class*='size-'])]:size-4";

function ContextMenu({ ...props }: ContextMenuPrimitive.Root.Props) {
  return <ContextMenuPrimitive.Root data-slot="context-menu" {...props} />;
}

function ContextMenuPortal({ ...props }: ContextMenuPrimitive.Portal.Props) {
  return (
    <ContextMenuPrimitive.Portal data-slot="context-menu-portal" {...props} />
  );
}

function ContextMenuTrigger({
  className,
  ...props
}: ContextMenuPrimitive.Trigger.Props) {
  return (
    <ContextMenuPrimitive.Trigger
      data-slot="context-menu-trigger"
      className={cn("select-none", className)}
      {...props}
    />
  );
}

function ContextMenuContent({
  className,
  align = "start",
  alignOffset = 4,
  side = "right",
  sideOffset = 0,
  ...props
}: ContextMenuPrimitive.Popup.Props &
  Pick<
    ContextMenuPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >) {
  return (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.Positioner
        className="isolate z-50 outline-none"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
      >
        <ContextMenuPrimitive.Popup
          data-slot="context-menu-content"
          className={cn(
            menuPopupClassName,
            "data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 z-50 max-h-(--available-height) min-w-36 origin-(--transform-origin) overflow-x-hidden overflow-y-auto duration-120 outline-none",
            className
          )}
          {...props}
        />
      </ContextMenuPrimitive.Positioner>
    </ContextMenuPrimitive.Portal>
  );
}

function ContextMenuGroup({ ...props }: ContextMenuPrimitive.Group.Props) {
  return (
    <ContextMenuPrimitive.Group data-slot="context-menu-group" {...props} />
  );
}

function ContextMenuLabel({
  className,
  inset,
  ...props
}: ContextMenuPrimitive.GroupLabel.Props & {
  inset?: boolean;
}) {
  return (
    <ContextMenuPrimitive.GroupLabel
      data-slot="context-menu-label"
      data-inset={inset}
      className={cn(
        "text-label text-workbench-faint-text flex h-8 items-center gap-2 px-2 leading-[18px] font-semibold data-inset:pl-8",
        className
      )}
      {...props}
    />
  );
}

function ContextMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: ContextMenuPrimitive.Item.Props & {
  inset?: boolean;
  variant?: "default" | "destructive";
}) {
  return (
    <ContextMenuPrimitive.Item
      data-slot="context-menu-item"
      data-inset={inset}
      data-variant={variant}
      className={cn(
        "group/context-menu-item",
        menuRowClassName,
        "data-[variant=destructive]:text-workbench-danger data-[variant=destructive]:[&_svg]:text-workbench-danger-hover data-[variant=destructive]:data-highlighted:[&_svg]:text-workbench-danger-hover",
        className
      )}
      {...props}
    />
  );
}

function ContextMenuSub({ ...props }: ContextMenuPrimitive.SubmenuRoot.Props) {
  return (
    <ContextMenuPrimitive.SubmenuRoot data-slot="context-menu-sub" {...props} />
  );
}

function ContextMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: ContextMenuPrimitive.SubmenuTrigger.Props & {
  inset?: boolean;
}) {
  return (
    <ContextMenuPrimitive.SubmenuTrigger
      data-slot="context-menu-sub-trigger"
      data-inset={inset}
      className={cn(
        menuRowClassName,
        "data-popup-open:bg-workbench-panel [&>svg:last-child]:text-workbench-faint-text data-highlighted:[&>svg:last-child]:text-workbench-faint-text data-popup-open:shadow-[inset_0_0_0_1px_var(--color-workbench-control-outline)]",
        className
      )}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto" />
    </ContextMenuPrimitive.SubmenuTrigger>
  );
}

/*
 * Paper (Card · Menubar, same recipe): the submenu opens 4px to the side of
 * the menu and shifts up by its 8px inset plus the 1px edge. Offsets are
 * measured from the trigger row, 9px inside the menu: 9 + 4 = 13.
 */
function ContextMenuSubContent({
  alignOffset = -9,
  sideOffset = 13,
  ...props
}: React.ComponentProps<typeof ContextMenuContent>) {
  return (
    <ContextMenuContent
      data-slot="context-menu-sub-content"
      side="right"
      alignOffset={alignOffset}
      sideOffset={sideOffset}
      {...props}
    />
  );
}

function ContextMenuCheckboxItem({
  className,
  children,
  checked,
  inset,
  ...props
}: ContextMenuPrimitive.CheckboxItem.Props & {
  inset?: boolean;
}) {
  return (
    <ContextMenuPrimitive.CheckboxItem
      data-slot="context-menu-checkbox-item"
      data-inset={inset}
      className={cn(
        menuRowClassName,
        "[&_[data-slot=context-menu-checkbox-item-indicator]_svg]:text-workbench-text",
        className
      )}
      checked={checked}
      {...props}
    >
      <span
        className="pointer-events-none flex size-4 shrink-0 items-center justify-center"
        data-slot="context-menu-checkbox-item-indicator"
      >
        <ContextMenuPrimitive.CheckboxItemIndicator>
          <CheckIcon />
        </ContextMenuPrimitive.CheckboxItemIndicator>
      </span>
      {children}
    </ContextMenuPrimitive.CheckboxItem>
  );
}

function ContextMenuRadioGroup({
  ...props
}: ContextMenuPrimitive.RadioGroup.Props) {
  return (
    <ContextMenuPrimitive.RadioGroup
      data-slot="context-menu-radio-group"
      {...props}
    />
  );
}

function ContextMenuRadioItem({
  className,
  children,
  inset,
  ...props
}: ContextMenuPrimitive.RadioItem.Props & {
  inset?: boolean;
}) {
  return (
    <ContextMenuPrimitive.RadioItem
      data-slot="context-menu-radio-item"
      data-inset={inset}
      className={cn(
        "group/context-menu-radio-item",
        menuRowClassName,
        className
      )}
      {...props}
    >
      <span
        className="bg-workbench-preview pointer-events-none flex size-4 shrink-0 items-center justify-center rounded-full shadow-[inset_0_0_0_1px_var(--color-workbench-well-edge),inset_0_2px_3px_var(--color-workbench-well-shade-deep)] group-data-[checked]/context-menu-radio-item:bg-transparent group-data-[checked]/context-menu-radio-item:shadow-[inset_0_0_0_1px_var(--color-workbench-nav)]"
        data-slot="context-menu-radio-item-indicator"
      >
        <ContextMenuPrimitive.RadioItemIndicator className="bg-workbench-nav size-2 rounded-full" />
      </span>
      {children}
    </ContextMenuPrimitive.RadioItem>
  );
}

function ContextMenuSeparator({
  className,
  ...props
}: ContextMenuPrimitive.Separator.Props) {
  return (
    <ContextMenuPrimitive.Separator
      data-slot="context-menu-separator"
      className={cn("bg-workbench-divider my-1 h-px", className)}
      {...props}
    />
  );
}

function ContextMenuShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="context-menu-shortcut"
      className={cn(
        "text-caption text-workbench-muted-text group-data-disabled/context-menu-item:text-workbench-utility-disabled-text ml-auto font-mono leading-4",
        className
      )}
      {...props}
    />
  );
}

export {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuCheckboxItem,
  ContextMenuRadioItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuGroup,
  ContextMenuPortal,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuRadioGroup,
};
