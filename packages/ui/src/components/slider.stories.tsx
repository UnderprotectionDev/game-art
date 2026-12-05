import type { Meta, StoryObj } from "@storybook/react-vite";

import { StorySection } from "../storybook/state-grid";
import { Slider } from "./slider";

/*
 * Paper: Components · Forms + inputs › Card · Slider. Labels, live values,
 * ticks and the numeric well are story markup copied from the card.
 */
const meta = { title: "Components/Slider", component: Slider } satisfies Meta;
export default meta;
type Story = StoryObj;

const labelRow = "flex items-baseline justify-between text-data leading-5";

function Ticks({ marks, active }: { marks: string[]; active?: string }) {
  return (
    <div className="flex justify-between">
      {marks.map((mark) => (
        <div
          key={mark}
          className="flex w-6 shrink-0 flex-col items-center gap-1"
        >
          <div className="bg-workbench-label-text h-[6px] w-px" />
          <div
            className={`text-label font-mono leading-[18px] ${
              mark === active
                ? "text-workbench-text"
                : "text-workbench-faint-text"
            }`}
          >
            {mark}
          </div>
        </div>
      ))}
    </div>
  );
}

export const Default: Story = {
  render: () => (
    <div className="w-[385px]">
      <Slider defaultValue={[66.6]} aria-label="Preview scale" />
    </div>
  ),
};

export const Card: Story = {
  render: () => (
    <div className="grid grid-cols-[385px_385px] gap-x-12 gap-y-7">
      <StorySection title="Single · steps">
        <div className={labelRow}>
          <span className="text-workbench-text font-medium">Preview scale</span>
          <span className="text-workbench-text font-mono">4×</span>
        </div>
        <Slider
          defaultValue={[2]}
          min={0}
          max={3}
          step={1}
          aria-label="Preview scale"
        />
        <Ticks marks={["1×", "2×", "4×", "8×"]} active="4×" />
      </StorySection>
      <StorySection title="Range">
        <div className={labelRow}>
          <span className="text-workbench-text font-medium">
            Loop frames · Walk
          </span>
          <span className="text-workbench-text font-mono">5 – 18</span>
        </div>
        <Slider
          defaultValue={[5, 18]}
          min={1}
          max={24}
          aria-label="Loop frames"
          className="[&_[data-index='1']]:ring-workbench-focus [&_[data-index='1']]:ring-offset-workbench-background [&_[data-index='1']]:ring-2 [&_[data-index='1']]:ring-offset-2"
        />
        <div className="flex justify-between">
          <Ticks marks={["1"]} />
          <div className="text-label text-workbench-faint-text pt-[10px] leading-[18px]">
            Right thumb focused
          </div>
          <Ticks marks={["24"]} />
        </div>
      </StorySection>
      <StorySection title="With input">
        <div className="text-data text-workbench-text leading-5 font-medium">
          Onion skin opacity
        </div>
        <div className="flex items-center gap-4">
          <div className="w-[281px] shrink-0">
            <Slider defaultValue={[40]} aria-label="Onion skin opacity" />
          </div>
          <div className="rounded-card border-workbench-well-edge bg-workbench-preview shadow-well flex h-10 w-[88px] shrink-0 items-center gap-[6px] border px-[10px]">
            <span className="text-data text-workbench-text flex-1 font-mono leading-5">
              40
            </span>
            <span className="text-label text-workbench-faint-text font-mono leading-[18px]">
              %
            </span>
          </div>
        </div>
      </StorySection>
      <StorySection title="Disabled">
        <div className={labelRow}>
          <span className="text-workbench-utility-disabled-text font-medium">
            Frame duration
          </span>
          <span className="text-workbench-utility-disabled-text font-mono">
            83 ms
          </span>
        </div>
        <div className="flex h-10 items-center">
          <Slider defaultValue={[40]} disabled aria-label="Frame duration" />
        </div>
      </StorySection>
    </div>
  ),
};
