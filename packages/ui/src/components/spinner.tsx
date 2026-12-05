import { LoaderCircleIcon } from "lucide-react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Display + feedback › Card · Spinner. Indeterminate
 * wait: Lucide loader-circle in the current text colour, 16 / 20 / 24.
 */
function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <LoaderCircleIcon
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  );
}

export { Spinner };
