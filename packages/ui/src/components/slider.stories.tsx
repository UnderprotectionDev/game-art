import type { Meta, StoryObj } from "@storybook/react-vite";

import { Slider } from "./slider";

const meta = { title: "Components/Slider", component: Slider } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <div className="grid w-64 gap-6">
      <Slider defaultValue={[30]} aria-label="Volume" />
      <Slider defaultValue={[25, 75]} aria-label="Range" />
    </div>
  ),
};
