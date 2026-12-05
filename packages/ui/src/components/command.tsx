import { Command as CommandPrimitive } from "cmdk";
import { SearchIcon, CheckIcon } from "lucide-react";
import * as React from "react";

import { cn } from "../lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./dialog";

/*
 * Paper: Components · Navigation + menus › Card · Command. The ⌘K palette
 * uses the shared menu panel (#141414 surface, 1px #0A0A0A edge, radius 12,
 * hard 4px drop shadow, 8px inset, 4px gap) with a 40px search well.
 */
function Command({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      className={cn(
        "rounded-overlay border-pixel-edge bg-workbench-preview text-workbench-text shadow-menu flex size-full flex-col gap-1 overflow-hidden border p-2 font-sans",
        className
      )}
      {...props}
    />
  );
}

function CommandDialog({
  title = "Command Palette",
  description = "Search for a command to run...",
  children,
  className,
  showCloseButton = false,
  ...props
}: Omit<React.ComponentProps<typeof Dialog>, "children"> & {
  title?: string;
  description?: string;
  className?: string;
  showCloseButton?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Dialog {...props}>
      <DialogHeader className="sr-only">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {/* Paper: the palette is the menu panel itself, 480px wide. */}
      <DialogContent
        className={cn(
          "top-1/3 w-[480px] translate-y-0 gap-0 bg-transparent p-0 shadow-none",
          className
        )}
        showCloseButton={showCloseButton}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

/*
 * `children` render after the input inside the well (Paper: the ⌘ K key
 * hint, as `Kbd` caps in a `KbdGroup`).
 */
function CommandInput({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input> & {
  children?: React.ReactNode;
}) {
  return (
    // Paper: 40px #141414 field well (1px #0A0A0A edge, radius 8), faint
    // 16px search glyph, 14px text with a faint placeholder.
    <label
      data-slot="command-input-wrapper"
      className="rounded-card border-workbench-well-edge bg-workbench-preview shadow-well flex h-10 shrink-0 cursor-text items-center gap-2 border pr-[6px] pl-[10px]"
    >
      <SearchIcon className="text-workbench-faint-text size-4 shrink-0" />
      <CommandPrimitive.Input
        data-slot="command-input"
        className={cn(
          "text-data text-workbench-text placeholder:text-workbench-faint-text min-w-0 flex-1 bg-transparent leading-5 outline-hidden disabled:cursor-not-allowed",
          className
        )}
        {...props}
      />
      {children}
    </label>
  );
}

function CommandList({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      className={cn(
        "no-scrollbar max-h-72 overflow-x-hidden overflow-y-auto outline-none",
        className
      )}
      {...props}
    />
  );
}

function CommandEmpty({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      // Paper: a plain line inside the same inset when nothing matches.
      className={cn(
        "text-data text-workbench-muted-text flex items-center p-3 leading-5",
        className
      )}
      {...props}
    />
  );
}

function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        // Paper: 28px group heading, 13/18 500 faint text.
        "text-workbench-text **:[[cmdk-group-heading]]:text-label **:[[cmdk-group-heading]]:text-workbench-faint-text overflow-hidden **:[[cmdk-group-heading]]:flex **:[[cmdk-group-heading]]:h-7 **:[[cmdk-group-heading]]:items-center **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:leading-[18px] **:[[cmdk-group-heading]]:font-medium",
        className
      )}
      {...props}
    />
  );
}

function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot="command-separator"
      className={cn("bg-workbench-divider my-1 h-px", className)}
      {...props}
    />
  );
}

function CommandItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        // Paper: 36px rows with a 16px muted icon lane; the row moved by the
        // arrow keys is a flat #333333 face with a 1px #7A7A7A ring.
        "group/command-item rounded-control text-data text-workbench-text data-[disabled=true]:text-workbench-utility-disabled-text data-[selected=true]:bg-workbench-panel [&_svg]:text-workbench-muted-text data-[selected=true]:[&_svg]:text-workbench-text relative flex h-9 cursor-default items-center gap-2 px-2 leading-5 font-medium outline-hidden select-none data-[disabled=true]:pointer-events-none data-[selected=true]:shadow-[inset_0_0_0_1px_var(--color-workbench-control-outline)] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      {children}
      <CheckIcon className="ml-auto opacity-0 group-has-data-[slot=command-shortcut]/command-item:hidden group-data-[checked=true]/command-item:opacity-100" />
    </CommandPrimitive.Item>
  );
}

function CommandShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="command-shortcut"
      className={cn(
        // Paper: Atkinson Hyperlegible Mono 12/16 #C9C9C9 keys.
        "text-caption text-workbench-muted-text group-data-[disabled=true]/command-item:text-workbench-utility-disabled-text ml-auto font-mono leading-4",
        className
      )}
      {...props}
    />
  );
}

export {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
};
