"use client";

import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronDownIcon,
} from "lucide-react";
import * as React from "react";
import {
  DayPicker,
  getDefaultClassNames,
  type DayButton,
  type Locale,
} from "react-day-picker";

import { cn } from "../lib/utils";
import { Button, buttonVariants } from "./button";

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = "label",
  buttonVariant = "secondary",
  locale,
  formatters,
  components,
  ...props
}: React.ComponentProps<typeof DayPicker> & {
  buttonVariant?: React.ComponentProps<typeof Button>["variant"];
}) {
  const defaultClassNames = getDefaultClassNames();

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn(
        // Paper Card · Calendar: #232323 panel, 1px #404040 inset ring,
        // radius 8, no bevel, 32px cells. Inside a popover the floating
        // panel supplies surface, ring and padding (Card · Date Picker).
        "group/calendar rounded-card bg-workbench-background shadow-panel p-3 font-sans [--cell-size:--spacing(8)] in-data-[slot=card-content]:bg-transparent in-data-[slot=popover-content]:bg-transparent in-data-[slot=popover-content]:p-0 in-data-[slot=popover-content]:shadow-none",
        String.raw`rtl:**:[.rdp-button\_next>svg]:rotate-180`,
        String.raw`rtl:**:[.rdp-button\_previous>svg]:rotate-180`,
        className
      )}
      captionLayout={captionLayout}
      locale={locale}
      formatters={{
        formatMonthDropdown: (date) =>
          date.toLocaleString(locale?.code, { month: "short" }),
        ...formatters,
      }}
      classNames={{
        root: cn("w-fit", defaultClassNames.root),
        months: cn(
          "relative flex flex-col gap-3 md:flex-row",
          defaultClassNames.months
        ),
        month: cn("flex w-full flex-col gap-3", defaultClassNames.month),
        nav: cn(
          "absolute inset-x-0 top-0 flex h-7 w-full items-center justify-between gap-1",
          defaultClassNames.nav
        ),
        button_previous: cn(
          buttonVariants({ variant: buttonVariant, size: "icon-sm" }),
          // Paper: 28px Utility face, 2px bevel, muted chevron, 44 × 44 hit
          // area; disabled uses the Utility disabled face.
          "text-workbench-muted-text aria-disabled:bg-workbench-utility-disabled aria-disabled:text-workbench-utility-disabled-text relative select-none aria-disabled:pointer-events-none aria-disabled:pb-0 aria-disabled:shadow-none",
          defaultClassNames.button_previous
        ),
        button_next: cn(
          buttonVariants({ variant: buttonVariant, size: "icon-sm" }),
          // Paper: 28px Utility face, 2px bevel, muted chevron, 44 × 44 hit
          // area; disabled uses the Utility disabled face.
          "text-workbench-muted-text aria-disabled:bg-workbench-utility-disabled aria-disabled:text-workbench-utility-disabled-text relative select-none aria-disabled:pointer-events-none aria-disabled:pb-0 aria-disabled:shadow-none",
          defaultClassNames.button_next
        ),
        month_caption: cn(
          "flex h-7 w-full items-center justify-center px-7",
          defaultClassNames.month_caption
        ),
        dropdowns: cn(
          "text-data flex h-7 w-full items-center justify-center gap-1.5 leading-5 font-semibold",
          defaultClassNames.dropdowns
        ),
        dropdown_root: cn(
          "rounded-tag relative",
          defaultClassNames.dropdown_root
        ),
        dropdown: cn(
          "bg-popover absolute inset-0 opacity-0",
          defaultClassNames.dropdown
        ),
        caption_label: cn(
          "text-data text-workbench-text leading-5 font-semibold select-none",
          captionLayout === "label"
            ? ""
            : "rounded-tag [&>svg]:text-workbench-muted-text flex items-center gap-1 [&>svg]:size-3.5",
          defaultClassNames.caption_label
        ),
        month_grid: cn("w-full border-collapse", defaultClassNames.month_grid),
        weekdays: cn("flex", defaultClassNames.weekdays),
        weekday: cn(
          "text-label text-workbench-faint-text w-(--cell-size) leading-[18px] font-medium select-none",
          defaultClassNames.weekday
        ),
        week: cn("mt-2 flex w-full", defaultClassNames.week),
        week_number_header: cn(
          "w-(--cell-size) select-none",
          defaultClassNames.week_number_header
        ),
        week_number: cn(
          "text-label text-workbench-faint-text leading-[18px] font-medium select-none",
          defaultClassNames.week_number
        ),
        day: cn(
          "group/day relative size-(--cell-size) p-0 text-center select-none",
          defaultClassNames.day
        ),
        range_start: cn(defaultClassNames.range_start),
        range_middle: cn(defaultClassNames.range_middle),
        range_end: cn(defaultClassNames.range_end),
        today: cn(defaultClassNames.today),
        outside: cn(defaultClassNames.outside),
        // Paper Card · Calendar draws no disabled day.
        disabled: cn(defaultClassNames.disabled),
        hidden: cn("invisible", defaultClassNames.hidden),
        ...classNames,
      }}
      components={{
        Root: ({ className, rootRef, ...props }) => {
          return (
            <div
              data-slot="calendar"
              ref={rootRef}
              className={cn(className)}
              {...props}
            />
          );
        },
        Chevron: ({ className, orientation, ...props }) => {
          if (orientation === "left") {
            return (
              <ChevronLeftIcon className={cn("size-4", className)} {...props} />
            );
          }

          if (orientation === "right") {
            return (
              <ChevronRightIcon
                className={cn("size-4", className)}
                {...props}
              />
            );
          }

          return (
            <ChevronDownIcon className={cn("size-4", className)} {...props} />
          );
        },
        DayButton: ({ ...props }) => (
          <CalendarDayButton locale={locale} {...props} />
        ),
        WeekNumber: ({ children, ...props }) => {
          return (
            <td {...props}>
              <div className="flex size-(--cell-size) items-center justify-center text-center">
                {children}
              </div>
            </td>
          );
        },
        ...components,
      }}
      {...props}
    />
  );
}

function CalendarDayButton({
  className,
  day,
  modifiers,
  locale,
  ...props
}: React.ComponentProps<typeof DayButton> & { locale?: Partial<Locale> }) {
  const defaultClassNames = getDefaultClassNames();

  const ref = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus();
  }, [modifiers.focused]);

  return (
    <Button
      variant="ghost"
      size="icon"
      data-day={day.date.toLocaleDateString(locale?.code)}
      data-selected-single={
        modifiers.selected &&
        !modifiers.range_start &&
        !modifiers.range_end &&
        !modifiers.range_middle
      }
      data-range-start={modifiers.range_start}
      data-range-end={modifiers.range_end}
      data-range-middle={modifiers.range_middle}
      data-outside={modifiers.outside}
      data-today={modifiers.today}
      className={cn(
        // Paper Card · Calendar: 32px cells, radius 4, 14/20 day numbers.
        "rounded-tag text-data text-workbench-text relative isolate z-10 flex size-(--cell-size) flex-col gap-1 p-0 leading-5 font-normal before:content-none",
        // Outside-month days use label text #9E9E9E.
        "data-[outside=true]:text-workbench-label-text",
        // Today: 4px #ABABAB dot under the number, never a ring.
        "data-[today=true]:after:bg-workbench-faint-text data-[today=true]:font-semibold data-[today=true]:after:absolute data-[today=true]:after:bottom-1 data-[today=true]:after:left-1/2 data-[today=true]:after:size-1 data-[today=true]:after:-translate-x-1/2 data-[today=true]:after:rounded-[2px]",
        // Selected day: #EBEBEB nav chip, #141414 ink, 2px bottom bevel.
        "data-[selected-single=true]:bg-workbench-nav data-[selected-single=true]:text-workbench-nav-ink data-[selected-single=true]:border-pixel-edge data-[selected-single=true]:shadow-raised-nav data-[selected-single=true]:border data-[selected-single=true]:pb-0.5 data-[selected-single=true]:font-bold data-[selected-single=true]:after:hidden",
        // Range ends: raised nav chips; one 1px #0A0A0A frame encloses the
        // whole range, middle days stay flat #333333 between its edges.
        "data-[range-start=true]:bg-workbench-nav data-[range-start=true]:text-workbench-nav-ink data-[range-start=true]:border-pixel-edge data-[range-start=true]:shadow-raised-nav data-[range-start=true]:rounded-r-none data-[range-start=true]:border data-[range-start=true]:border-r-0 data-[range-start=true]:pb-0.5 data-[range-start=true]:font-bold",
        "data-[range-end=true]:bg-workbench-nav data-[range-end=true]:text-workbench-nav-ink data-[range-end=true]:border-pixel-edge data-[range-end=true]:shadow-raised-nav data-[range-end=true]:rounded-l-none data-[range-end=true]:border data-[range-end=true]:border-l-0 data-[range-end=true]:pb-0.5 data-[range-end=true]:font-bold",
        "data-[range-middle=true]:bg-workbench-panel data-[range-middle=true]:border-pixel-edge data-[range-middle=true]:rounded-none data-[range-middle=true]:border-y",
        // A one-day range is both ends: restore the full frame. A range that
        // wraps a week closes each week's segment at the row edge.
        "data-[range-start=true]:data-[range-end=true]:rounded-tag data-[range-start=true]:data-[range-end=true]:border-x",
        "[td:last-child_&]:data-[range-start=true]:rounded-r-tag [td:first-child_&]:data-[range-end=true]:rounded-l-tag [td:first-child_&]:data-[range-end=true]:border-l [td:first-child_&]:data-[range-middle=true]:border-l [td:last-child_&]:data-[range-middle=true]:border-r [td:last-child_&]:data-[range-start=true]:border-r",
        defaultClassNames.day,
        className
      )}
      {...props}
    />
  );
}

export { Calendar, CalendarDayButton };
