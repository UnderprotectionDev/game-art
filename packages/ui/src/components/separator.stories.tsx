import type { Meta, StoryObj } from "@storybook/react-vite";

import { Separator } from "./separator";

const meta = {
  title: "Components/Separator",
  component: Separator,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <div className="w-64">
      <div>Section one</div>
      <Separator className="my-3" />
      <div>Section two</div>
    </div>
  ),
};
