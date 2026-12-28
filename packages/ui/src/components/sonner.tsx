import {
  BanIcon,
  CheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  LoaderCircleIcon,
} from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

import { cn } from "../lib/utils";
import { buttonVariants } from "./button";

/*
 * Paper: Components · Display + feedback › Card · Sonner. Transient toast,
 * bottom right: #232323 panel, 1px #404040 ring, radius 12, hard 4px drop
 * shadow, 16px padding, 12px gap. Same flat 32px glyph lane as Alert; title
 * 14/20 600, description 13/18 #C9C9C9; the action is a 28px Utility button.
 * Neutral surface, never tinted. Paper defines one dark theme, so the toaster
 * is pinned to it instead of following a theme provider.
 */
const Toaster = ({ toastOptions, ...props }: ToasterProps) => (
  <Sonner
    theme="dark"
    position="bottom-right"
    className="toaster group"
    // Paper draws bare, heavy glyphs in the plate: a check (stroke 3) for
    // success and a ban mark (stroke 2.8) for errors. Info, warning and
    // loading have no Paper toast; they keep the shadcn glyphs.
    icons={{
      success: <CheckIcon className="size-4" strokeWidth={3} />,
      info: <InfoIcon className="size-4" />,
      warning: <TriangleAlertIcon className="size-4" />,
      error: <BanIcon className="size-4" strokeWidth={2.8} />,
      loading: <LoaderCircleIcon className="size-4 animate-spin" />,
    }}
    toastOptions={{
      ...toastOptions,
      unstyled: true,
      classNames: {
        toast:
          "cn-toast group/toast flex w-full items-start gap-3 rounded-overlay bg-workbench-background p-4 font-sans text-workbench-text shadow-floating",
        icon: "flex size-8 shrink-0 items-center justify-center rounded-control bg-workbench-control text-workbench-on-selection group-data-[type=error]/toast:bg-workbench-danger group-data-[type=error]/toast:text-workbench-on-action group-data-[type=info]/toast:bg-workbench-info group-data-[type=info]/toast:text-workbench-on-action group-data-[type=success]/toast:bg-workbench-success group-data-[type=success]/toast:text-workbench-on-action group-data-[type=warning]/toast:bg-workbench-warning group-data-[type=warning]/toast:text-workbench-on-action [&>svg]:size-4",
        content: "flex min-h-8 min-w-0 flex-1 flex-col justify-center gap-0.5",
        title: "text-data leading-5 font-semibold text-workbench-text",
        // Sonner's unlayered dark-theme rule colours descriptions #E8E8E8;
        // the Paper colour has to win over it.
        description: "text-label leading-[18px] text-workbench-muted-text!",
        actionButton: cn(
          buttonVariants({ variant: "secondary", size: "sm" }),
          "self-center"
        ),
        cancelButton: cn(
          buttonVariants({ variant: "ghost", size: "sm" }),
          "self-center"
        ),
        // Only toasts that stay until they are closed show this.
        closeButton:
          "order-last grid size-6 shrink-0 place-items-center rounded-control text-workbench-muted-text hover:text-workbench-text",
        ...toastOptions?.classNames,
      },
    }}
    {...props}
  />
);

export { toast } from "sonner";
export { Toaster };
