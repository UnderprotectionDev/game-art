import type { Meta, StoryObj } from "@storybook/react-vite";

import { RadioGroup, RadioGroupItem } from "./radio-group";

const meta = {
  title: "Components/Radio Group",
  component: RadioGroup,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <RadioGroup defaultValue="one" aria-label="Choose an option">
      <label htmlFor="radio-one" className="flex items-center gap-2">
        <RadioGroupItem id="radio-one" value="one" /> One
      </label>
      <label htmlFor="radio-two" className="flex items-center gap-2">
        <RadioGroupItem id="radio-two" value="two" /> Two
      </label>
    </RadioGroup>
  ),
};
