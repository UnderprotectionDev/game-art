import type { Meta, StoryObj } from "@storybook/react-vite";

import { Progress, ProgressLabel, ProgressValue } from "./progress";

/* Paper: Components · Display + feedback › Card · Progress. */
const meta = {
  title: "Components/Progress",
  component: Progress,
  args: { value: 67 },
} satisfies Meta<typeof Progress>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="flex w-[372px] flex-col gap-7">
      <div className="flex flex-col gap-2">
        <Progress value={67}>
          <ProgressLabel>Preparing archive</ProgressLabel>
          <ProgressValue />
        </Progress>
        <div className="text-label text-workbench-faint-text leading-[18px]">
          Night market · 8 of 12 assets packed
        </div>
      </div>
      <Progress value={20}>
        <ProgressLabel>Importing ember-lantern.png</ProgressLabel>
        <ProgressValue />
      </Progress>
    </div>
  ),
};
