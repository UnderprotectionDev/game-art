import * as React from "react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Data + media › Card · Table (and Card · Data Table for
 * the selected row). Flat #232323 surface, 1px #404040 ring, radius 8, no
 * bevel; header 36 on #2A2A2A, rows 44 with 1px #404040 dividers.
 */
function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div
      data-slot="table-container"
      className="relative w-full overflow-x-auto"
    >
      <table
        data-slot="table"
        className={cn(
          // Separate borders keep the 1px ring and radius on the table box, so
          // the caption stays outside the surface as in Paper. Corner cells
          // take the ring's inner radius (8 − 1) in place of Paper's clip.
          "rounded-card border-workbench-border bg-workbench-background text-data text-workbench-muted-text w-full caption-bottom border-separate border-spacing-0 border leading-5 [&>tfoot>tr:last-child>:first-child]:rounded-bl-[7px] [&>tfoot>tr:last-child>:last-child]:rounded-br-[7px] [&>thead>tr:first-child>:first-child]:rounded-tl-[7px] [&>thead>tr:first-child>:last-child]:rounded-tr-[7px]",
          className
        )}
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("bg-workbench-surface-quiet [&_tr]:h-9", className)}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&>tr:last-child>td]:border-b-0", className)}
      {...props}
    />
  );
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "bg-workbench-surface-quiet font-semibold [&>tr:first-child>td]:border-t [&>tr:last-child>td]:border-b-0",
        className
      )}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        // Paper "Row · selected": its own radius-4 box with a 2px inset
        // selection ring and no divider. Table rows cannot round or carry a
        // clipped shadow, so the cells draw it: top/bottom edges on every
        // cell, the side edges and corners on the first and last cell.
        "data-[state=selected]:[&>td]:bg-workbench-row-selected data-[state=selected]:[&>td:first-child]:rounded-l-tag data-[state=selected]:[&>td:last-child]:rounded-r-tag h-11 data-[state=selected]:[&>td]:border-b-0 data-[state=selected]:[&>td]:shadow-[inset_0_2px_0_var(--color-workbench-selection-light),inset_0_-2px_0_var(--color-workbench-selection-light)] data-[state=selected]:[&>td:first-child]:shadow-[inset_2px_0_0_var(--color-workbench-selection-light),inset_0_2px_0_var(--color-workbench-selection-light),inset_0_-2px_0_var(--color-workbench-selection-light)] data-[state=selected]:[&>td:last-child]:shadow-[inset_-2px_0_0_var(--color-workbench-selection-light),inset_0_2px_0_var(--color-workbench-selection-light),inset_0_-2px_0_var(--color-workbench-selection-light)]",
        className
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "border-workbench-divider text-label text-workbench-muted-text border-b px-2 text-left align-middle leading-[18px] font-semibold whitespace-nowrap first:pl-3 last:pr-3 [&:has([role=checkbox])]:px-0 [&>[role=checkbox]]:mx-auto",
        className
      )}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "border-workbench-divider border-b px-2 align-middle whitespace-nowrap first:pl-3 last:pr-3 [&:has([role=checkbox])]:px-0 [&>[role=checkbox]]:mx-auto",
        className
      )}
      {...props}
    />
  );
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn(
        "text-label text-workbench-faint-text mt-7 leading-[18px]",
        className
      )}
      {...props}
    />
  );
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
};
