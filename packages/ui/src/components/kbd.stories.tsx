import type { Meta, StoryObj } from "@storybook/react-vite";

import { StorySection } from "../storybook/state-grid";
import { Kbd, KbdGroup } from "./kbd";

/* Paper: Components · Foundations + actions › Card · Toggle › KBD. */
const meta = { title: "Components/Kbd", component: Kbd } satisfies Meta;
export default meta;
type Story = StoryObj;

export const Default: Story = {
  render: () => (
    <KbdGroup>
      <Kbd>⌘</Kbd>
      <Kbd>K</Kbd>
    </KbdGroup>
  ),
};

export const WithAction: Story = {
  name: "KBD",
  render: () => (
    <StorySection title="KBD">
      <div className="flex items-center gap-2">
        <KbdGroup>
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
        <div className="text-data text-workbench-muted-text leading-5">
          Open commands
        </div>
      </div>
    </StorySection>
  ),
};
