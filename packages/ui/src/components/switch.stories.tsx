import type { Meta, StoryObj } from "@storybook/react-vite";

import { Switch } from "./switch";

const meta = { title: "Components/Switch", component: Switch } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <div className="grid gap-3">
      <label htmlFor="switch-enabled" className="flex items-center gap-2">
        <Switch id="switch-enabled" defaultChecked /> Enabled
      </label>
      <label htmlFor="switch-disabled" className="flex items-center gap-2">
        <Switch id="switch-disabled" /> Disabled option
      </label>
    </div>
  ),
};
