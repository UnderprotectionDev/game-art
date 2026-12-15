import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Foundations + actions › Card · Toggle (View mode,
 * Compact icon toggle). Off: no face, muted ink. On: #EBEBEB nav chip with
 * #141414 ink, bold label and a framed 2px #B4B4B4 bevel under a 1px light top.
 * Visual face 32 px; a standalone toggle keeps a 44 × 44 hit area.
 */
const toggleVariants = cva(
  "group/toggle rounded-control data-pressed:border-pixel-edge text-data text-workbench-muted-text focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background data-pressed:bg-workbench-nav data-pressed:text-workbench-nav-ink data-pressed:shadow-raised-nav inline-flex shrink-0 items-center justify-center gap-2 border border-transparent bg-transparent pb-0.5 font-sans leading-5 font-medium whitespace-nowrap outline-none select-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:shadow-none! data-disabled:shadow-none! data-pressed:font-bold [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Paper has one toggle material (nav chip); kept as the CVA key.
        default: "",
      },
      size: {
        // Paper "View mode" option: 32 high, 12px sides.
        default: "h-8 px-3",
        // Paper "Compact icon toggle": 32 × 32 face.
        icon: "size-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

function Toggle({
  className,
  variant = "default",
  size = "default",
  ...props
}: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive
      data-slot="toggle"
      className={cn(
        toggleVariants({ variant, size }),
        // Paper hit area 44 × 44 around the 32px face.
        "relative after:absolute after:-inset-1.5",
        className
      )}
      {...props}
    />
  );
}

export { Toggle, toggleVariants };
