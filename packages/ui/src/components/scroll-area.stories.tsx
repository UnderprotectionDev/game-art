import type { Meta, StoryObj } from "@storybook/react-vite";

import { cn } from "../lib/utils";
import { StorySection } from "../storybook/state-grid";
import { ScrollArea, ScrollBar } from "./scroll-area";

/*
 * Paper: Components · Data + media › Card · Scroll Area. Regions are
 * recessed #141414 wells; the selected row is a #2A2A2A face with the shared
 * 2px #5C8BF2 inset ring (story-local row markup).
 */
const meta = {
  title: "Components/Scroll Area",
  component: ScrollArea,
} satisfies Meta;
export default meta;
type Story = StoryObj;

const durations = [120, 120, 100, 100, 120, 140, 120, 120, 100, 100, 120, 160];

const wellClass =
  "rounded-card border border-pixel-edge bg-workbench-preview shadow-recessed";

function FrameList() {
  return (
    <ScrollArea className={cn(wellClass, "h-[244px] w-[300px]")}>
      <div className="flex flex-col gap-0.5 py-[6px] pr-4 pl-[6px]">
        {durations.map((ms, index) => {
          const selected = index === 2;
          return (
            <div
              key={index}
              className={cn(
                "rounded-tag text-data flex h-9 shrink-0 items-center gap-3 px-3 leading-[18px]",
                selected &&
                  "bg-workbench-row-selected font-semibold shadow-[inset_0_0_0_2px_var(--color-workbench-selection-light)]"
              )}
            >
              <div
                className={cn(
                  "w-5 shrink-0 text-right",
                  selected ? "text-workbench-text" : "text-workbench-faint-text"
                )}
              >
                {index + 1}
              </div>
              <div className="text-workbench-text grow font-mono">
                frame_{String(index + 1).padStart(2, "0")}.png
              </div>
              <div
                className={cn(
                  "w-[64px] shrink-0 text-right font-mono",
                  selected ? "text-workbench-text" : "text-workbench-muted-text"
                )}
              >
                {selected ? 100 : ms} ms
              </div>
            </div>
          );
        })}
      </div>
    </ScrollArea>
  );
}

/* Sample palette content (user art data, not design tokens). */
const palettes = [
  { name: "Ember", colors: ["#2B1A12", "#8A3A1C", "#FF7B38", "#FFD08A"] },
  { name: "Moss", colors: ["#18241A", "#3E6B3A", "#8DBF5A", "#E3F0B5"] },
  { name: "Dusk", colors: ["#1C1830", "#4A3F7A", "#9C8AE0", "#E6DEFF"] },
  { name: "Frost", colors: ["#132430", "#2F6A86", "#7CC6E0", "#E2F6FF"] },
];

function PaletteStrip() {
  return (
    <ScrollArea className={cn(wellClass, "w-[268px]")}>
      <div className="flex w-[520px] gap-3 px-3 pt-3 pb-5">
        {palettes.map((palette) => (
          <div
            key={palette.name}
            className="flex w-[112px] shrink-0 flex-col gap-2"
          >
            <div className="rounded-tag flex h-12 shrink-0 overflow-clip">
              {palette.colors.map((color) => (
                <div
                  key={color}
                  className="grow"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            <div className="text-label text-workbench-text leading-[18px] font-medium">
              {palette.name}
            </div>
          </div>
        ))}
      </div>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );
}

export const Default: Story = {
  render: () => <FrameList />,
};

export const Orientations: Story = {
  render: () => (
    <div className="flex gap-7">
      <StorySection title="Idle · 12 frames">
        <FrameList />
      </StorySection>
      <StorySection title="Horizontal · palettes">
        <PaletteStrip />
      </StorySection>
    </div>
  ),
};
