import type { Meta, StoryObj } from "@storybook/react-vite";
import { LayoutGridIcon, AlignJustifyIcon, PanelRightIcon } from "lucide-react";

import { StorySection } from "../storybook/state-grid";
import { ToggleGroup, ToggleGroupItem } from "./toggle-group";

/* Paper: Components · Foundations + actions › Card · Toggle › View mode. */
const meta = {
  title: "Components/Toggle Group",
  component: ToggleGroup,
} satisfies Meta;
export default meta;
type Story = StoryObj;

function ViewMode() {
  return (
    <ToggleGroup defaultValue={["grid"]} aria-label="View mode">
      <ToggleGroupItem value="grid">
        <LayoutGridIcon />
        Grid
      </ToggleGroupItem>
      <ToggleGroupItem value="list">
        <AlignJustifyIcon />
        List
      </ToggleGroupItem>
      <ToggleGroupItem value="detail">
        <PanelRightIcon />
        Detail
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

export const Default: Story = { render: () => <ViewMode /> };

export const ViewModeStory: Story = {
  name: "View mode",
  render: () => (
    <StorySection title="View mode">
      <ViewMode />
    </StorySection>
  ),
};
