import { cn } from "../lib/utils";

/*
 * Paper: Components · Foundations + actions › Card · Toggle › KBD. Flat
 * 22px #50545B cap, radius 4, 6px sides, mono caption in muted ink.
 */
function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "rounded-tag bg-workbench-control text-caption text-workbench-muted-text pointer-events-none inline-flex h-[22px] w-fit min-w-[22px] items-center justify-center gap-1 px-1.5 font-mono leading-4 select-none [&_svg:not([class*='size-'])]:size-3",
        className
      )}
      {...props}
    />
  );
}

function KbdGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <kbd
      data-slot="kbd-group"
      className={cn("inline-flex items-center gap-1", className)}
      {...props}
    />
  );
}

export { Kbd, KbdGroup };
