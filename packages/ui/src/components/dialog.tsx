"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import * as React from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "bg-workbench-scrim fixed inset-0 isolate z-50 transition-opacity duration-120 ease-[cubic-bezier(0.22,1,0.36,1)] data-ending-style:pointer-events-none data-ending-style:opacity-0 data-starting-style:opacity-0",
        className
      )}
      {...props}
    />
  );
}

/*
 * Paper: Components · Overlays + disclosure › Card · Dialog / Card · Sheet.
 * Close X is a ghost button: 36px face, radius 6, 16px muted glyph, with a
 * 44 × 44 hit area (the face sits 4px inside it).
 */
const overlayCloseClassName =
  "rounded-control pb-0 text-workbench-muted-text [&_svg:not([class*='size-'])]:size-4";

/*
 * Paper: Components · Overlays + disclosure › Card · Dialog. #232323 floating
 * panel, radius 12, 1px #404040 inset ring, hard 6px strong drop shadow, no
 * blur and no bevel, over the #0A0A0A 72% scrim.
 */
function DialogContent({
  className,
  children,
  showCloseButton = true,
  inlineContainer,
  overlayClassName,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean;
  inlineContainer?: DialogPrimitive.Portal.Props["container"];
  overlayClassName?: string;
}) {
  return (
    <DialogPortal container={inlineContainer}>
      {inlineContainer === undefined && (
        <DialogOverlay className={overlayClassName} />
      )}
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "group/dialog-content outline-none",
          inlineContainer === undefined &&
            "rounded-overlay bg-workbench-background text-workbench-text fixed top-1/2 left-1/2 z-50 flex w-[420px] max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 p-6 font-sans shadow-[inset_0_0_0_1px_var(--color-workbench-border),0_6px_0_var(--color-workbench-drop-shadow-strong)] transition-[opacity,scale] duration-120 ease-[cubic-bezier(0.22,1,0.36,1)] data-ending-style:pointer-events-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                size="icon"
                className={cn(overlayCloseClassName, "absolute top-4 right-3")}
              />
            }
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex flex-col gap-2 group-has-[>[data-slot=dialog-close]]/dialog-content:pr-8",
        className
      )}
      {...props}
    />
  );
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean;
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("flex justify-end gap-2", className)}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="secondary" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  );
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "text-subhead text-workbench-text leading-5 font-semibold",
        className
      )}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-data text-workbench-muted-text leading-5", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
