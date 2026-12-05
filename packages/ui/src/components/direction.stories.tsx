import type { Meta, StoryObj } from "@storybook/react-vite";

import { DirectionProvider } from "./direction";

const meta = {
  title: "Components/Direction",
  component: DirectionProvider,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <DirectionProvider direction="rtl">
      <div
        dir="rtl"
        className="rounded-card border-workbench-border w-64 border p-3 text-start"
      >
        Right-to-left example
      </div>
    </DirectionProvider>
  ),
};
