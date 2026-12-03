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
      <div dir="rtl" className="w-64 rounded border p-3 text-start">
        Right-to-left example
      </div>
    </DirectionProvider>
  ),
};
