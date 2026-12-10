import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { NumberField } from "./number-field";

const meta = {
  title: "Components/NumberField",
  component: NumberField,
} satisfies Meta<typeof NumberField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    label: "Target width",
    value: "32",
    onChange: fn<(value: string) => void>(),
    min: 1,
    max: 128,
    step: 1,
    disabled: false,
  },
};
