import { cn } from "../lib/utils";

/*
 * Paper: Components · Display + feedback › Card · Skeleton. Placeholder bars
 * are #50545B, radius 4, on the #2A2A2A card they reserve.
 */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "rounded-tag bg-workbench-control animate-pulse",
        className
      )}
      {...props}
    />
  );
}

export { Skeleton };
