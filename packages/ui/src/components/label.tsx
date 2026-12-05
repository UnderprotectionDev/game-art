"use client";

import * as React from "react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Forms + inputs › Card · Field (label 14/20 500) and
 * Choice cards (disabled label text drops to #7A7A7A).
 */
function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn(
        "text-data text-workbench-text group-data-[disabled=true]:text-workbench-utility-disabled-text peer-disabled:text-workbench-utility-disabled-text peer-data-disabled:text-workbench-utility-disabled-text flex items-center gap-2 font-sans leading-5 font-medium select-none group-data-[disabled=true]:pointer-events-none peer-disabled:cursor-not-allowed peer-data-disabled:cursor-not-allowed",
        className
      )}
      {...props}
    />
  );
}

export { Label };
