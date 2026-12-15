import type { Meta, StoryObj } from "@storybook/react-vite";

import { Meter } from "./meter";

const meta = {
  title: "Components/Meter",
  component: Meter,
  args: { value: 38, "aria-label": "5-hour limit" },
} satisfies Meta<typeof Meter>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="w-[372px]">
      <Meter {...args} />
    </div>
  ),
};
