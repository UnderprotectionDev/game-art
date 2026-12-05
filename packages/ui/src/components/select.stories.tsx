import type { Meta, StoryObj } from "@storybook/react-vite";
import { CircleAlertIcon } from "lucide-react";
import { expect, userEvent, within } from "storybook/test";

import { StateGrid, StorySection } from "../storybook/state-grid";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./select";

/*
 * Paper: Components · Forms + inputs › Card · Select (open trigger + list).
 * Counts are story markup: mono label tier, faint; muted on the highlighted
 * row.
 */
const meta = { title: "Components/Select", component: Select } satisfies Meta;
export default meta;
type Story = StoryObj;

const items = [
  { value: "idle", label: "Idle", count: "8 fr" },
  { value: "walk", label: "Walk", count: "6 fr" },
  { value: "attack", label: "Attack", count: "10 fr" },
];

function Count({ children }: { children: string }) {
  return (
    <span className="text-label text-workbench-faint-text group-data-highlighted/select-item:text-workbench-muted-text ml-auto font-mono leading-4 font-normal">
      {children}
    </span>
  );
}

function AnimationOptions() {
  return (
    <>
      <SelectGroup>
        <SelectLabel>Fox Tinkerer</SelectLabel>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
            <Count>{item.count}</Count>
          </SelectItem>
        ))}
      </SelectGroup>
      <SelectSeparator />
      <SelectItem value="hurt" disabled>
        Hurt · no Revision yet
      </SelectItem>
    </>
  );
}

const labels = Object.fromEntries(
  [...items, { value: "hurt", label: "Hurt · no Revision yet" }].map((i) => [
    i.value,
    i.label,
  ])
);

export const Default: Story = {
  render: () => (
    <Select defaultValue="walk" items={labels}>
      <SelectTrigger className="w-[372px]" aria-label="Animation">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <AnimationOptions />
      </SelectContent>
    </Select>
  ),
};

/* Card: open trigger plus list, with the actual pointer highlighting Attack. */
export const Open: Story = {
  play: async ({ canvasElement }) => {
    const popup = within(canvasElement.ownerDocument.body);
    const attack = await popup.findByRole("option", { name: /Attack/u });
    await userEvent.hover(attack);
    await expect(attack).toHaveAttribute("data-highlighted");
    await expect(popup.getByRole("option", { name: /Walk/u })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  },
  render: () => (
    <div className="flex w-[372px] flex-col gap-2 pb-[240px]">
      <div className="text-data text-workbench-text leading-5 font-medium">
        Animation
      </div>
      <Select defaultValue="walk" items={labels} defaultOpen>
        <SelectTrigger className="w-full" aria-label="Animation">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <AnimationOptions />
        </SelectContent>
      </Select>
    </div>
  ),
};

export const TriggerStates: Story = {
  render: () => (
    <StorySection title="Trigger states">
      <StateGrid states={["default", "focus", "disabled"]}>
        {(state) => (
          <Select defaultValue="walk" items={labels}>
            <SelectTrigger
              className="w-56"
              aria-label="Animation"
              disabled={state === "disabled"}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <AnimationOptions />
            </SelectContent>
          </Select>
        )}
      </StateGrid>
      <div className="flex flex-wrap gap-6">
        <div className="flex min-w-[120px] flex-col gap-[14px]">
          <div className="text-label tracking-label text-workbench-label-text leading-4 uppercase">
            Placeholder
          </div>
          <Select items={labels}>
            <SelectTrigger className="w-56" aria-label="Animation">
              <SelectValue placeholder="Choose an animation" />
            </SelectTrigger>
            <SelectContent>
              <AnimationOptions />
            </SelectContent>
          </Select>
        </div>
        <div className="flex min-w-[120px] flex-col gap-[14px]">
          <div className="text-label tracking-label text-workbench-label-text leading-4 uppercase">
            Invalid
          </div>
          <Select items={labels}>
            <SelectTrigger className="w-56" aria-label="Animation" aria-invalid>
              <SelectValue placeholder="Choose an animation" />
            </SelectTrigger>
            <SelectContent>
              <AnimationOptions />
            </SelectContent>
          </Select>
        </div>
      </div>
    </StorySection>
  ),
};

/* Paper: Components · Forms + inputs › Card · Simple Select. */
const formats = { png: "PNG frames", sheet: "Sprite sheet" };
const palettes = { pico: "PICO-8" };
const rates = { "12": "12 fps · set by the project export defaults" };

function FormatOptions() {
  return (
    <SelectContent>
      <SelectItem value="png">PNG frames</SelectItem>
      <SelectItem value="sheet">Sprite sheet</SelectItem>
    </SelectContent>
  );
}

const label = "text-data leading-5 font-medium text-workbench-text";

function ExportFormat({
  id,
  title,
  open = false,
}: {
  id: string;
  title: string;
  open?: boolean;
}) {
  return (
    <div className="flex w-[372px] flex-col gap-2">
      <label htmlFor={id} className={label}>
        {title}
      </label>
      <Select defaultValue="png" items={formats} defaultOpen={open}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <FormatOptions />
      </Select>
    </div>
  );
}

export const SimpleDefault: Story = {
  play: async ({ canvasElement }) => {
    const select = within(canvasElement).getByRole("combobox", {
      name: "Export format",
    });
    await expect(getComputedStyle(select).height).toBe("40px");
    await expect(getComputedStyle(select).fontWeight).toBe("400");
    const popup = within(canvasElement.ownerDocument.body);
    await userEvent.click(select);
    const selected = await popup.findByRole("option", { name: "PNG frames" });
    await expect(getComputedStyle(selected).fontWeight).toBe("600");
    await userEvent.click(
      await popup.findByRole("option", { name: "Sprite sheet" })
    );
    await expect(select).toHaveTextContent("Sprite sheet");
    await userEvent.click(select);
    await userEvent.click(
      await popup.findByRole("option", { name: "PNG frames" })
    );
    await expect(select).toHaveTextContent("PNG frames");
    select.blur();
  },
  render: () => <ExportFormat id="ns-default" title="Export format" />,
};

/* The real Base UI popup opens in every supported browser. */
export const SimpleOpenPicker: Story = {
  name: "Simple · open picker",
  render: () => (
    <div className="pb-[120px]">
      <ExportFormat id="ns-open" title="Export format · open / hover" open />
    </div>
  ),
};

/* Card order: default · invalid with placeholder · disabled. */
export const SimpleCard: Story = {
  render: () => (
    <div className="flex w-[372px] flex-col gap-7">
      <ExportFormat id="ns-format" title="Export format" />
      <div className="flex flex-col gap-2">
        <label htmlFor="ns-palette" className={label}>
          Palette
        </label>
        <Select items={palettes}>
          <SelectTrigger
            id="ns-palette"
            aria-invalid
            aria-describedby="ns-palette-error"
            className="w-full"
          >
            <SelectValue placeholder="Choose a palette" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pico">PICO-8</SelectItem>
          </SelectContent>
        </Select>
        <div
          id="ns-palette-error"
          className="text-workbench-danger-soft flex items-center gap-[6px]"
        >
          <CircleAlertIcon className="size-4 shrink-0" />
          <span className="text-label leading-[18px]">
            Pick a palette before export.
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <label
          htmlFor="ns-rate"
          className="text-data text-workbench-faint-text leading-5 font-medium"
        >
          Frame rate
        </label>
        <Select disabled defaultValue="12" items={rates}>
          <SelectTrigger id="ns-rate" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="12">{rates["12"]}</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  ),
};

export const SimpleStates: Story = {
  render: () => (
    <StorySection title="States">
      <StateGrid states={["default", "focus", "disabled"]}>
        {(state) => (
          <Select
            defaultValue="png"
            items={formats}
            disabled={state === "disabled"}
          >
            <SelectTrigger aria-label="Export format" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <FormatOptions />
          </Select>
        )}
      </StateGrid>
    </StorySection>
  ),
};
