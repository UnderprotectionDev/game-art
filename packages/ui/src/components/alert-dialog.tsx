import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import * as React from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";

function AlertDialog({ ...props }: AlertDialogPrimitive.Root.Props) {
  return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />;
}

function AlertDialogTrigger({ ...props }: AlertDialogPrimitive.Trigger.Props) {
  return (
    <AlertDialogPrimitive.Trigger data-slot="alert-dialog-trigger" {...props} />
  );
}

function AlertDialogPortal({ ...props }: AlertDialogPrimitive.Portal.Props) {
  return (
    <AlertDialogPrimitive.Portal data-slot="alert-dialog-portal" {...props} />
  );
}

function AlertDialogOverlay({
  className,
  ...props
}: AlertDialogPrimitive.Backdrop.Props) {
  return (
    <AlertDialogPrimitive.Backdrop
      data-slot="alert-dialog-overlay"
      className={cn(
        "bg-workbench-scrim fixed inset-0 isolate z-50 transition-opacity duration-120 ease-[cubic-bezier(0.22,1,0.36,1)] data-ending-style:pointer-events-none data-ending-style:opacity-0 data-starting-style:opacity-0",
        className
      )}
      {...props}
    />
  );
}

/*
 * Paper: Extra primitives › Card · Hold button ("destructive steps use Alert
 * Dialog (Delete + Cancel, focus starts on Cancel)").
 */
function focusCancel(popup: HTMLElement | null) {
  return (
    popup?.querySelector<HTMLElement>('[data-slot="alert-dialog-cancel"]') ??
    true
  );
}

/*
 * Paper: Components · Overlays + disclosure › Card · Alert Dialog. Same
 * floating panel as Dialog (radius 12, 1px #404040 inset ring, hard 6px
 * strong drop shadow, no bevel) on the #0A0A0A 72% scrim; no close X.
 */
function AlertDialogContent({
  className,
  initialFocus,
  ref,
  ...props
}: AlertDialogPrimitive.Popup.Props) {
  const popupRef = React.useRef<HTMLDivElement | null>(null);
  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      popupRef.current = node;
      const cleanup = typeof ref === "function" ? ref(node) : undefined;
      if (ref && typeof ref !== "function") {
        ref.current = node;
      }
      return typeof cleanup === "function"
        ? () => {
            popupRef.current = null;
            cleanup();
          }
        : undefined;
    },
    [ref]
  );

  return (
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogPrimitive.Popup
        ref={setRef}
        data-slot="alert-dialog-content"
        initialFocus={initialFocus ?? (() => focusCancel(popupRef.current))}
        className={cn(
          "rounded-overlay bg-workbench-background text-workbench-text fixed top-1/2 left-1/2 z-50 flex w-[420px] max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 p-6 font-sans shadow-[inset_0_0_0_1px_var(--color-workbench-border),0_6px_0_var(--color-workbench-drop-shadow-strong)] transition-[opacity,scale] duration-120 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none data-ending-style:pointer-events-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
          className
        )}
        {...props}
      />
    </AlertDialogPortal>
  );
}

function AlertDialogHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  );
}

function AlertDialogFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn("flex justify-end gap-2", className)}
      {...props}
    />
  );
}

function AlertDialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Title>) {
  return (
    <AlertDialogPrimitive.Title
      data-slot="alert-dialog-title"
      className={cn(
        "text-subhead text-workbench-text leading-5 font-semibold",
        className
      )}
      {...props}
    />
  );
}

function AlertDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Description>) {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      className={cn("text-data text-workbench-muted-text leading-5", className)}
      {...props}
    />
  );
}

/* Paper: the confirming action is Danger ("Delete uses dark ink on #FF3B6B"). */
function AlertDialogAction({
  className,
  variant = "destructive",
  ...props
}: React.ComponentProps<typeof Button>) {
  return (
    <Button
      data-slot="alert-dialog-action"
      variant={variant}
      className={cn(className)}
      {...props}
    />
  );
}

/* Paper: "Cancel is Utility #50545B", 44px. */
function AlertDialogCancel({
  className,
  variant = "secondary",
  size = "default",
  ...props
}: AlertDialogPrimitive.Close.Props &
  Pick<React.ComponentProps<typeof Button>, "variant" | "size">) {
  return (
    <AlertDialogPrimitive.Close
      data-slot="alert-dialog-cancel"
      className={cn(className)}
      render={<Button variant={variant} size={size} />}
      {...props}
    />
  );
}

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
};
