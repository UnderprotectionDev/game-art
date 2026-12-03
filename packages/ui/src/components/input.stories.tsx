import type { Meta, StoryObj } from "@storybook/react-vite";

import { Input } from "./input";

const meta = { title: "Components/Input", component: Input } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <div className="grid w-72 gap-3">
      <Input aria-label="Default input" placeholder="Placeholder" />
      <Input aria-label="Invalid input" aria-invalid defaultValue="Invalid" />
      <Input aria-label="Disabled input" disabled placeholder="Disabled" />
    </div>
  ),
};
