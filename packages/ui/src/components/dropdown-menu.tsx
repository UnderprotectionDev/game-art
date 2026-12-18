import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { ChevronRightIcon, CheckIcon } from "lucide-react";
import * as React from "react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Navigation + menus › Card · Dropdown Menu (shared MENU
 * recipe, also used by Card · Menubar and Card · Context Menu). #141414 menu
 * surface, 1px #0A0A0A edge, radius 12, hard 4px drop shadow, no bevel, 8px
 * inset. Rows are 36px with a 16px icon lane; the highlighted row is a flat
 * #444444 face (no ring), one step above the #333333 location face. Icons are muted and turn full
 * text on the highlighted row.
 */
const menuPopupClassName =
  "rounded-overlay border border-pixel-edge bg-workbench-preview p-2 font-sans text-workbench-text shadow-menu";

// Paper single-line row: 20px text + 8px inset on each edge. Longer
// labels grow instead of extending outside their highlighted surface.
const menuRowClassName =
  "relative flex min-h-9 cursor-default items-center gap-2 rounded-control px-2 py-2 text-data leading-5 font-medium text-workbench-text outline-hidden select-none data-highlighted:bg-workbench-menu-highlight data-disabled:pointer-events-none data-disabled:text-workbench-utility-disabled-text data-inset:pl-8 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:text-workbench-muted-text data-highlighted:[&_svg]:text-workbench-text [&_svg:not([class*='size-'])]:size-4";

function DropdownMenu({ ...props }: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function DropdownMenuPortal({ ...props }: MenuPrimitive.Portal.Props) {
  return <MenuPrimitive.Portal data-slot="dropdown-menu-portal" {...props} />;
}

function DropdownMenuTrigger({ ...props }: MenuPrimitive.Trigger.Props) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

function DropdownMenuContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  // Paper: the open menu sits 8px below its trigger.
  sideOffset = 8,
  className,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<
    MenuPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        className="isolate z-50 outline-none"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          className={cn(
            menuPopupClassName,
            "z-50 max-h-(--available-height) w-(--anchor-width) min-w-32 origin-(--transform-origin) overflow-x-hidden overflow-y-auto transition-[opacity,scale,translate] duration-120 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none data-closed:overflow-hidden data-ending-style:pointer-events-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 data-[side=bottom]:data-starting-style:-translate-y-2 data-[side=inline-end]:data-starting-style:-translate-x-2 data-[side=inline-start]:data-starting-style:translate-x-2 data-[side=left]:data-starting-style:translate-x-2 data-[side=right]:data-starting-style:-translate-x-2 data-[side=top]:data-starting-style:translate-y-2",
            className
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

function DropdownMenuGroup({ ...props }: MenuPrimitive.Group.Props) {
  return <MenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />;
}

/* Paper: 32px label row naming the subject, 13/18 600 faint text. */
function DropdownMenuLabel({
  className,
  inset,
  ...props
}: MenuPrimitive.GroupLabel.Props & {
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.GroupLabel
      data-slot="dropdown-menu-label"
      data-inset={inset}
      className={cn(
        "text-label text-workbench-faint-text flex h-8 items-center gap-2 px-2 leading-[18px] font-semibold data-inset:pl-8",
        className
      )}
      {...props}
    />
  );
}

/* Paper: the destructive item is the last row, in danger text. */
function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: MenuPrimitive.Item.Props & {
  inset?: boolean;
  variant?: "default" | "destructive";
}) {
  return (
    <MenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      className={cn(
        "group/dropdown-menu-item",
        menuRowClassName,
        "data-[variant=destructive]:text-workbench-danger data-[variant=destructive]:[&_svg]:text-workbench-danger-hover data-[variant=destructive]:data-highlighted:[&_svg]:text-workbench-danger-hover",
        className
      )}
      {...props}
    />
  );
}

function DropdownMenuSub({ ...props }: MenuPrimitive.SubmenuRoot.Props) {
  return <MenuPrimitive.SubmenuRoot data-slot="dropdown-menu-sub" {...props} />;
}

/*
 * Paper (Card · Menubar): the open submenu trigger keeps the highlight; the
 * trailing chevron stays faint.
 */
function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: MenuPrimitive.SubmenuTrigger.Props & {
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.SubmenuTrigger
      data-slot="dropdown-menu-sub-trigger"
      data-inset={inset}
      className={cn(
        menuRowClassName,
        "data-popup-open:bg-workbench-menu-highlight [&>svg:last-child]:text-workbench-faint-text data-highlighted:[&>svg:last-child]:text-workbench-faint-text",
        className
      )}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto" />
    </MenuPrimitive.SubmenuTrigger>
  );
}

/*
 * Paper (Card · Menubar): the submenu opens 4px to the side of the menu and
 * shifts up by its 8px inset plus the 1px edge so its first row lines up
 * with the trigger. Offsets are measured from the trigger row, which sits
 * 9px (inset + edge) inside the menu: 9 + 4 = 13.
 */
function DropdownMenuSubContent({
  align = "start",
  alignOffset = -9,
  side = "right",
  sideOffset = 13,
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuContent>) {
  return (
    <DropdownMenuContent
      data-slot="dropdown-menu-sub-content"
      className={cn("w-auto min-w-[96px]", className)}
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      {...props}
    />
  );
}

/* Paper (Card · Menubar): the check sits in the 16px icon lane in text colour. */
function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  inset,
  ...props
}: MenuPrimitive.CheckboxItem.Props & {
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.CheckboxItem
      data-slot="dropdown-menu-checkbox-item"
      data-inset={inset}
      className={cn(
        menuRowClassName,
        "[&_[data-slot=dropdown-menu-checkbox-item-indicator]_svg]:text-workbench-text",
        className
      )}
      checked={checked}
      {...props}
    >
      <span
        className="pointer-events-none flex size-4 shrink-0 items-center justify-center"
        data-slot="dropdown-menu-checkbox-item-indicator"
      >
        <MenuPrimitive.CheckboxItemIndicator>
          <CheckIcon />
        </MenuPrimitive.CheckboxItemIndicator>
      </span>
      {children}
    </MenuPrimitive.CheckboxItem>
  );
}

function DropdownMenuRadioGroup({ ...props }: MenuPrimitive.RadioGroup.Props) {
  return (
    <MenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      {...props}
    />
  );
}

/*
 * Paper (Card · Dropdown Menu › Radio items): a 16px lane that stays empty
 * until chosen; the chosen item is the Radio Group chip (#EBEBEB, 1px
 * #0A0A0A frame, 2px bevel, 6px #141414 dot). Disabled drops the bevel.
 */
function DropdownMenuRadioItem({
  className,
  children,
  inset,
  ...props
}: MenuPrimitive.RadioItem.Props & {
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      data-inset={inset}
      className={cn(
        "group/dropdown-menu-radio-item",
        menuRowClassName,
        className
      )}
      {...props}
    >
      <span
        className="group-data-[checked]/dropdown-menu-radio-item:border-pixel-edge group-data-[checked]/dropdown-menu-radio-item:bg-workbench-nav group-data-[checked]/dropdown-menu-radio-item:shadow-raised-nav pointer-events-none flex size-4 shrink-0 items-center justify-center rounded-full border border-transparent group-data-[disabled]/dropdown-menu-radio-item:shadow-none!"
        data-slot="dropdown-menu-radio-item-indicator"
      >
        <MenuPrimitive.RadioItemIndicator className="bg-workbench-nav-ink block size-[6px] rounded-full" />
      </span>
      {children}
    </MenuPrimitive.RadioItem>
  );
}

/* Paper: 1px divider inside a 4px vertical inset, within the menu padding. */
function DropdownMenuSeparator({
  className,
  ...props
}: MenuPrimitive.Separator.Props) {
  return (
    <MenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("bg-workbench-divider my-1 h-px", className)}
      {...props}
    />
  );
}

/*
 * Paper: shortcuts are Atkinson Hyperlegible Mono 12/16 #C9C9C9, right
 * aligned; disabled rows dim them with the row.
 */
function DropdownMenuShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(
        "text-caption text-workbench-muted-text group-data-disabled/dropdown-menu-item:text-workbench-utility-disabled-text ml-auto font-mono leading-4",
        className
      )}
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
};
