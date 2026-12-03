import type { Meta, StoryObj } from "@storybook/react-vite";

import { Textarea } from "./textarea";

const meta = {
  title: "Components/Textarea",
  component: Textarea,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <div className="grid w-72 gap-3">
      <Textarea aria-label="Example text" placeholder="Write a message..." />
      <Textarea aria-label="Disabled text" disabled placeholder="Disabled" />
    </div>
  ),
};
