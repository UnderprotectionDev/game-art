import type { Meta, StoryObj } from "@storybook/react-vite";

import { Progress, ProgressLabel, ProgressValue } from "./progress";

const meta = {
  title: "Components/Progress",
  component: Progress,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Progress className="w-64" value={65}>
      <ProgressLabel>Progress</ProgressLabel>
      <ProgressValue />
    </Progress>
  ),
};
