import type { Meta, StoryObj } from "@storybook/react-vite";
import { CalendarIcon, ChevronUpIcon, CircleAlertIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import type { DateRange } from "react-day-picker";
import { expect } from "storybook/test";

import { cn } from "../lib/utils";
import { StorySection } from "../storybook/state-grid";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

/*
 * Paper: Components · Data + media › Card · Calendar (Parked · out of MVP)
 * and Card · Date Picker (Popover + Calendar).
 */
const meta = {
  title: "Components/Calendar",
  component: Calendar,
} satisfies Meta;
export default meta;
type Story = StoryObj;

const november = new Date(2026, 10, 1);
const today = new Date(2026, 10, 17);

function SingleCalendar() {
  const [date, setDate] = useState<Date | undefined>(new Date(2026, 10, 20));
  return (
    <Calendar
      mode="single"
      defaultMonth={november}
      today={today}
      selected={date}
      onSelect={setDate}
    />
  );
}

export const Default: Story = {
  render: () => <SingleCalendar />,
};

function RangeCalendar() {
  const [range, setRange] = useState<DateRange | undefined>({
    from: new Date(2026, 10, 23),
    to: new Date(2026, 10, 27),
  });
  return (
    <Calendar
      mode="range"
      defaultMonth={november}
      today={today}
      selected={range}
      onSelect={setRange}
    />
  );
}

export const Modes: Story = {
  play: async ({ canvasElement }) => {
    const day = (state: string) => {
      const cell = canvasElement.querySelector(`[data-range-${state}=true]`);
      if (!(cell instanceof HTMLElement)) {
        throw new TypeError(`Missing range-${state} day`);
      }
      return getComputedStyle(cell);
    };
    const start = day("start");
    const middle = day("middle");
    const end = day("end");
    await expect(start.borderLeftColor).toBe("rgb(10, 10, 10)");
    await expect(start.borderRightWidth).toBe("0px");
    await expect(middle.borderTopWidth).toBe("1px");
    await expect(middle.borderLeftWidth).toBe("0px");
    await expect(middle.boxShadow).toBe("none");
    await expect(end.borderRightColor).toBe("rgb(10, 10, 10)");
    await expect(end.borderLeftWidth).toBe("0px");
  },
  render: () => (
    <div className="flex gap-10">
      <StorySection title="Single · review day">
        <SingleCalendar />
      </StorySection>
      <StorySection title="Range · export window">
        <RangeCalendar />
      </StorySection>
    </div>
  ),
};

/*
 * Range edges: a one-day range keeps a full frame, and a range that wraps a
 * week closes each week's segment at the row edge.
 */
export const RangeEdges: Story = {
  name: "Range edges",
  render: () => (
    <div className="flex gap-10">
      <StorySection title="One-day range">
        <div data-testid="one-day">
          <Calendar
            mode="range"
            defaultMonth={november}
            today={today}
            selected={{
              from: new Date(2026, 10, 10),
              to: new Date(2026, 10, 10),
            }}
          />
        </div>
      </StorySection>
      <StorySection title="Range across a week break">
        <div data-testid="wrap">
          <Calendar
            mode="range"
            defaultMonth={november}
            today={today}
            selected={{
              from: new Date(2026, 10, 12),
              to: new Date(2026, 10, 17),
            }}
          />
        </div>
      </StorySection>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const buttons = (scope: string, selector: string) => [
      ...canvasElement.querySelectorAll<HTMLElement>(
        `[data-testid="${scope}"] ${selector}`
      ),
    ];
    const [single] = buttons("one-day", "[data-range-start=true]");
    if (single === undefined) {
      throw new TypeError("Missing one-day range");
    }
    await expect(getComputedStyle(single).borderLeftWidth).toBe("1px");
    await expect(getComputedStyle(single).borderRightWidth).toBe("1px");
    // The week-ending middle day closes its segment; the next week reopens it.
    const middles = buttons("wrap", "[data-range-middle=true]");
    const weekEnd = middles.find(
      (day) => day.closest("td:last-child") !== null
    );
    const weekStart = middles.find(
      (day) => day.closest("td:first-child") !== null
    );
    if (weekEnd === undefined || weekStart === undefined) {
      throw new TypeError("Missing week-break range days");
    }
    await expect(getComputedStyle(weekEnd).borderRightWidth).toBe("1px");
    await expect(getComputedStyle(weekStart).borderLeftWidth).toBe("1px");
  },
};

/*
 * Card · Date Picker. The trigger is story-local markup: a recessed well
 * (#141414, 1px #0A0A0A edge) with the Paper focus and error rings.
 */
const triggerClass =
  "flex h-10 w-full items-center gap-2 rounded-card border border-workbench-well-edge bg-workbench-preview px-[11px] text-left text-data leading-5 font-medium text-workbench-text shadow-well outline-none focus-visible:shadow-[var(--shadow-well),0_0_0_2px_var(--color-workbench-background),0_0_0_4px_var(--color-workbench-focus)] data-popup-open:shadow-[var(--shadow-well),0_0_0_2px_var(--color-workbench-background),0_0_0_4px_var(--color-workbench-focus)] data-invalid:shadow-[var(--shadow-well),0_0_0_2px_var(--color-workbench-background),0_0_0_4px_var(--color-workbench-danger)] [&_svg]:size-4 [&_svg]:shrink-0";

function Field({
  label,
  children,
  message,
}: {
  label: string;
  children: ReactNode;
  message?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-data text-workbench-text leading-5 font-medium">
        {label}
      </div>
      {children}
      {message === undefined ? null : (
        <div className="text-label text-workbench-danger-soft flex items-center gap-[6px] leading-[18px]">
          <CircleAlertIcon className="size-4 shrink-0" />
          {message}
        </div>
      )}
    </div>
  );
}

function DatePickerOpen() {
  const [date, setDate] = useState<Date | undefined>(today);
  return (
    <Field label="Review due">
      <Popover defaultOpen>
        <PopoverTrigger className={cn(triggerClass, "w-[252px]")}>
          <CalendarIcon className="text-workbench-muted-text" />
          <span className="grow">
            {date
              ? date.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : "Pick a date"}
          </span>
          <ChevronUpIcon className="text-workbench-faint-text" />
        </PopoverTrigger>
        <PopoverContent className="w-[252px] px-2 py-3">
          <Calendar
            mode="single"
            defaultMonth={november}
            today={today}
            selected={date}
            onSelect={setDate}
          />
        </PopoverContent>
      </Popover>
    </Field>
  );
}

export const DatePicker: Story = {
  render: () => (
    <div className="flex min-h-[460px] gap-7">
      <div className="flex flex-col gap-2">
        <div className="text-label text-workbench-faint-text pb-3 leading-[18px] font-semibold">
          Open
        </div>
        <DatePickerOpen />
      </div>
      <div className="flex w-[316px] flex-col gap-5">
        <div className="text-label text-workbench-faint-text leading-[18px] font-semibold">
          States
        </div>
        <Field label="Approved on">
          <button type="button" className={triggerClass}>
            <CalendarIcon className="text-workbench-muted-text" />
            Nov 4, 2026
          </button>
        </Field>
        <Field label="Export date">
          <button
            type="button"
            className={cn(
              triggerClass,
              "text-workbench-faint-text font-normal"
            )}
          >
            <CalendarIcon className="text-workbench-faint-text" />
            Pick a date
          </button>
        </Field>
        <Field
          label="Review deadline"
          message="Must be after the Source import date."
        >
          <button type="button" data-invalid className={triggerClass}>
            <CalendarIcon className="text-workbench-muted-text" />
            Nov 3, 2026
          </button>
        </Field>
      </div>
    </div>
  ),
};
