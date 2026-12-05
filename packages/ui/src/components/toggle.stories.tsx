import type { Meta, StoryObj } from "@storybook/react-vite";
import { LayoutGridIcon } from "lucide-react";

import { StateGrid, StorySection } from "../storybook/state-grid";
import { Toggle } from "./toggle";

/*
 * Paper: Components · Foundations + actions › Card · Toggle › Compact icon
 * toggle · face 32 · hit 44.
 */
const meta = { title: "Components/Toggle", component: Toggle } satisfies Meta;
export default meta;
type Story = StoryObj;

export const Default: Story = {
  render: () => (
    <Toggle defaultPressed aria-label="Grid view">
      <LayoutGridIcon />
      Grid
    </Toggle>
  ),
};

export const CompactIcon: Story = {
  name: "Compact icon toggle",
  render: () => (
    <StorySection title="Compact icon toggle · face 32 · hit 44">
      <div className="flex items-center gap-3">
        <div className="rounded-control border-workbench-label-text flex size-11 items-center justify-center border border-dashed">
          <Toggle size="icon" defaultPressed aria-label="Grid view">
            <LayoutGridIcon />
          </Toggle>
        </div>
        <div className="text-data text-workbench-muted-text leading-5">
          Grid view
        </div>
      </div>
    </StorySection>
  ),
};

export const States: Story = {
  render: () => (
    <StorySection title="States · off / on">
      <StateGrid states={["default", "focus"]}>
        {(state) => (
          <div className="flex gap-3">
            <Toggle aria-label={`Grid view off ${state}`}>
              <LayoutGridIcon />
              Grid
            </Toggle>
            <Toggle defaultPressed aria-label={`Grid view on ${state}`}>
              <LayoutGridIcon />
              Grid
            </Toggle>
          </div>
        )}
      </StateGrid>
    </StorySection>
  ),
};
