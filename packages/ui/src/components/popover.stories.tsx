import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDownIcon, ChevronUpIcon, PaletteIcon } from "lucide-react";
import { useState } from "react";

import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "./popover";

/*
 * Paper: Components · Overlays + disclosure › Card · Popover ("Ember 16").
 * `Default` renders open. The trigger, swatch grid and Hex well are story
 * composition copied from the card.
 *
 * Sample data only: Paper writes palette swatches as literal hex because
 * they are project art data, never Workbench tokens. They live here as
 * story data and are never part of component code.
 */
const emberPalette = [
  "#F0743A",
  "#FFD79A",
  "#D9434F",
  "#B9A3F0",
  "#3E4A7A",
  "#6F7FB8",
  "#46B8D6",
  "#8FC97A",
];

const meta = {
  title: "Components/Popover",
  component: Popover,
  parameters: { docs: { story: { inline: false, iframeHeight: 360 } } },
} satisfies Meta<typeof Popover>;
export default meta;
type Story = StoryObj<typeof meta>;

function PalettePopover({ defaultOpen }: { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  const [selected, setSelected] = useState(emberPalette[0]);

  return (
    <div className="min-h-[300px]">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger className="rounded-card border-pixel-edge bg-workbench-preview text-data text-workbench-text shadow-recessed focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background flex h-9 items-center gap-2 border px-3 leading-5 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-offset-2 [&_svg]:size-4">
          <PaletteIcon />
          Palette
          {open ? (
            <ChevronUpIcon className="text-workbench-muted-text" />
          ) : (
            <ChevronDownIcon className="text-workbench-muted-text" />
          )}
        </PopoverTrigger>
        <PopoverContent>
          <PopoverHeader>
            <PopoverTitle>Ember 16</PopoverTitle>
            <PopoverDescription>8 colours · Ember Lantern</PopoverDescription>
          </PopoverHeader>
          <div className="grid grid-cols-[repeat(4,32px)] gap-2">
            {emberPalette.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={hex}
                aria-pressed={selected === hex}
                onClick={() => {
                  setSelected(hex);
                }}
                className="size-8 outline-none aria-pressed:shadow-[0_0_0_2px_var(--color-workbench-background),0_0_0_4px_var(--color-workbench-selection-light)]"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-data text-workbench-text leading-5 font-medium">
              Hex
            </p>
            <div className="rounded-card border-workbench-well-edge bg-workbench-preview shadow-well flex h-9 items-center gap-2 border pr-[10px] pl-2">
              <span
                className="border-workbench-divider size-5 shrink-0 border"
                style={{ backgroundColor: selected }}
              />
              <span className="text-data text-workbench-text font-mono leading-5">
                {selected}
              </span>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export const Default: Story = {
  render: () => <PalettePopover defaultOpen />,
};

export const Interactive: Story = {
  render: () => <PalettePopover />,
};
