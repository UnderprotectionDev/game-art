import type { Meta, StoryObj } from "@storybook/react-vite";

import { Swatches } from "./swatches";

const meta = {
  title: "Components/Swatches",
  component: Swatches,
} satisfies Meta<typeof Swatches>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    label: "Palette colors",
    colors: ["#1a1c2c", "#5d275d", "#b13e53", "#ef7d57", "#ffcd75"],
  },
};
