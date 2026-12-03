import type { Meta, StoryObj } from "@storybook/react-vite";

import { Checkbox } from "./checkbox";

const meta = {
  title: "Components/Checkbox",
  component: Checkbox,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <div className="grid gap-3">
      <label htmlFor="checkbox-checked" className="flex items-center gap-2">
        <Checkbox id="checkbox-checked" defaultChecked /> Checked
      </label>
      <label htmlFor="checkbox-unchecked" className="flex items-center gap-2">
        <Checkbox id="checkbox-unchecked" /> Unchecked
      </label>
      <label htmlFor="checkbox-disabled" className="flex items-center gap-2">
        <Checkbox id="checkbox-disabled" disabled /> Disabled
      </label>
    </div>
  ),
};
