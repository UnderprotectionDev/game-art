import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Foundations + actions › Card · Button and
 * Components · Button states. Raised faces share a 1px frame and a 2px
 * lower bevel. The pressed label sinks inside the fixed frame. Focus adds
 * a 2px surface gap and a 2px white ring outside it.
 */
const buttonVariants = cva(
  "group/button focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background disabled:bg-workbench-utility-disabled disabled:text-workbench-utility-disabled-text data-disabled:bg-workbench-utility-disabled data-disabled:text-workbench-utility-disabled-text inline-flex shrink-0 items-center justify-center bg-clip-padding font-sans font-semibold whitespace-nowrap outline-none select-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:pb-0 disabled:shadow-none data-disabled:pointer-events-none data-disabled:pb-0 data-disabled:shadow-none [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Paper "Primary (action)": orange face, one per view.
        default:
          "bg-workbench-action text-workbench-on-action shadow-button-action hover:bg-workbench-action-hover active:not-aria-[haspopup]:bg-workbench-action-pressed active:not-aria-[haspopup]:shadow-raised-action-pressed",
        // Paper "Utility" (Button states › Button Secondary): graphite face.
        secondary:
          "bg-workbench-control text-workbench-text shadow-raised-sm hover:bg-workbench-utility-hover hover:shadow-button-hover active:not-aria-[haspopup]:bg-workbench-utility-pressed active:not-aria-[haspopup]:shadow-raised-pressed",
        // Paper "Quiet" (Button states › Button Quiet): neutral panel face
        // for low-emphasis actions paired under a primary (Edit locally,
        // Reject). Danger tone tints only the label: className
        // "text-workbench-danger-soft".
        quiet:
          "bg-workbench-panel text-workbench-text shadow-raised-sm hover:bg-workbench-panel-hover hover:shadow-button-hover active:not-aria-[haspopup]:bg-workbench-surface-quiet active:not-aria-[haspopup]:shadow-raised-pressed",
        // Paper "ghost is low emphasis" (Dismiss): no face.
        ghost: "text-workbench-text",
        // Paper "Danger": solid pink with dark ink.
        destructive:
          "bg-workbench-danger text-workbench-on-action shadow-button-danger hover:bg-workbench-danger-hover active:not-aria-[haspopup]:bg-workbench-danger-pressed active:not-aria-[haspopup]:text-pixel-edge active:not-aria-[haspopup]:shadow-raised-danger-pressed",
        // Paper link ("View all assets"): underlined action-light text.
        link: "text-workbench-link underline decoration-1 underline-offset-auto",
      },
      size: {
        default:
          "rounded-card text-action h-11 gap-2 px-5 pb-[3px] leading-5 has-[>svg:first-child]:pl-4 [&_svg:not([class*='size-'])]:size-[18px]",
        compact:
          "rounded-card text-action relative h-9 gap-2 px-4 pb-[3px] leading-5 before:absolute before:top-1/2 before:left-1/2 before:h-11 before:w-[max(100%,44px)] before:-translate-1/2 [&_svg:not([class*='size-'])]:size-[18px]",
        sm: "rounded-control text-label relative h-7 gap-1 px-3 pb-0.5 leading-[18px] before:absolute before:top-1/2 before:left-1/2 before:h-11 before:w-[max(100%,44px)] before:-translate-1/2 [&_svg:not([class*='size-'])]:size-3.5",
        icon: "rounded-card relative size-9 pb-[3px] before:absolute before:top-1/2 before:left-1/2 before:h-11 before:w-[max(100%,44px)] before:-translate-1/2 [&_svg:not([class*='size-'])]:size-[18px]",
        "icon-sm":
          "rounded-control relative size-7 pb-0.5 before:absolute before:top-1/2 before:left-1/2 before:h-11 before:w-[max(100%,44px)] before:-translate-1/2 [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    compoundVariants: [
      { variant: "ghost", size: "default", className: "px-3" },
      { variant: "link", className: "px-1" },
      {
        variant: ["default", "secondary", "quiet", "destructive"],
        className:
          "border-pixel-edge rounded-button border pb-0 active:not-aria-[haspopup]:pt-0.5",
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
