import type { Meta, StoryObj } from "@storybook/react-vite";

import { Toggle } from "./toggle";

const meta = { title: "Components/Toggle", component: Toggle } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <div className="flex gap-2">
      <Toggle aria-label="Toggle bold">Bold</Toggle>
      <Toggle defaultPressed aria-label="Toggle italic">
        Italic
      </Toggle>
      <Toggle disabled aria-label="Disabled toggle">
        Disabled
      </Toggle>
    </div>
  ),
};
