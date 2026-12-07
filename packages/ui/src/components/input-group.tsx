"use client";

import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";
import { Input } from "./input";
import { Textarea } from "./textarea";

/*
 * Paper: Components · Forms + inputs › Card · Input Group. One recessed
 * 40px shell with a 1px pixel edge (the Input well); icon, text, unit and
 * button addons are 8px-spaced lanes inside it. The inner control is
 * transparent with no border or shadow. Focus and invalid ring the whole
 * group, not the inner text.
 */
function InputGroup({
  className,
  size = "default",
  ...props
}: React.ComponentProps<"div"> & { size?: "default" | "compact" }) {
  return (
    <div
      data-slot="input-group"
      role="group"
      className={cn(
        "group/input-group rounded-card border-workbench-well-edge bg-workbench-preview text-workbench-text shadow-well has-[[data-slot=input-group-control]:focus-visible]:ring-workbench-focus has-[[data-slot=input-group-control]:focus-visible]:ring-offset-workbench-background has-[[data-slot][aria-invalid=true]]:ring-workbench-danger has-[[data-slot][aria-invalid=true]]:ring-offset-workbench-background has-disabled:border-workbench-disabled-edge has-disabled:bg-workbench-disabled has-disabled:text-workbench-utility-disabled-text relative flex w-full min-w-0 items-center gap-2 border px-3 font-sans outline-none has-disabled:shadow-none has-[[data-slot=input-group-control]:focus-visible]:ring-2 has-[[data-slot=input-group-control]:focus-visible]:ring-offset-2 in-data-[slot=combobox-content]:has-[[data-slot=input-group-control]:focus-visible]:ring-0 has-[[data-slot][aria-invalid=true]]:ring-2 has-[[data-slot][aria-invalid=true]]:ring-offset-2 has-[>[data-align=block-end]]:h-auto has-[>[data-align=block-end]]:flex-col has-[>[data-align=block-start]]:h-auto has-[>[data-align=block-start]]:flex-col has-[>[data-align=inline-end]>button]:pr-[5px] has-[>[data-align=inline-end]>kbd]:pr-[7px] has-[>textarea]:h-auto has-[>textarea]:items-start",
        size === "compact" ? "h-9" : "h-10",
        className
      )}
      {...props}
    />
  );
}

const inputGroupAddonVariants = cva(
  "text-label text-workbench-faint-text group-has-disabled/input-group:text-workbench-utility-disabled-text flex h-auto cursor-text items-center justify-center gap-2 font-mono leading-[18px] select-none has-[>kbd]:gap-1 [&>svg:not([class*='size-'])]:size-4",
  {
    variants: {
      align: {
        "inline-start": "order-first",
        "inline-end": "order-last",
        "block-start": "order-first w-full justify-start pt-[10px]",
        "block-end": "order-last w-full justify-start pb-[10px]",
      },
    },
    defaultVariants: {
      align: "inline-start",
    },
  }
);

function InputGroupAddon({
  className,
  align = "inline-start",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof inputGroupAddonVariants>) {
  return (
    <div
      role="group"
      data-slot="input-group-addon"
      data-align={align}
      className={cn(inputGroupAddonVariants({ align }), className)}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button")) {
          return;
        }
        e.currentTarget.parentElement?.querySelector("input")?.focus();
      }}
      {...props}
    />
  );
}

/*
 * Paper Input Group › Text + button addon: a 28px Utility button (radius 7,
 * 2px #292D33 bevel), 8px side inset, 6px gap, 16px icon, label 13/18 600.
 */
const inputGroupButtonVariants = cva("", {
  variants: {
    size: {
      sm: "gap-[6px] px-2 [&_svg:not([class*='size-'])]:size-4",
      "icon-sm": "",
      // Kept for Combobox (outside this card); Paper draws no 24px addon.
      "icon-xs": "size-6",
    },
  },
  defaultVariants: {
    size: "sm",
  },
});

function InputGroupButton({
  className,
  type = "button",
  variant = "secondary",
  size = "sm",
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size" | "type"> &
  VariantProps<typeof inputGroupButtonVariants> & {
    type?: "button" | "submit" | "reset";
  }) {
  return (
    <Button
      type={type}
      data-size={size}
      variant={variant}
      size={size === "sm" ? "sm" : "icon-sm"}
      className={cn(inputGroupButtonVariants({ size }), className)}
      {...props}
    />
  );
}

function InputGroupText({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "text-label text-workbench-faint-text flex items-center gap-2 font-mono leading-[18px] [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  );
}

function InputGroupInput({
  className,
  ...props
}: React.ComponentProps<typeof Input>) {
  return (
    <Input
      data-slot="input-group-control"
      className={cn(
        "h-full flex-1 rounded-none border-0 bg-transparent px-0 shadow-none ring-0 ring-offset-0 hover:bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 disabled:bg-transparent aria-invalid:ring-0 aria-invalid:ring-offset-0",
        className
      )}
      {...props}
    />
  );
}

function InputGroupTextarea({
  className,
  ...props
}: React.ComponentProps<typeof Textarea>) {
  return (
    <Textarea
      data-slot="input-group-control"
      className={cn(
        "flex-1 resize-none rounded-none border-0 bg-transparent px-0 shadow-none ring-0 ring-offset-0 hover:bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 disabled:bg-transparent aria-invalid:ring-0 aria-invalid:ring-offset-0",
        className
      )}
      {...props}
    />
  );
}

export {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupText,
  InputGroupInput,
  InputGroupTextarea,
};
