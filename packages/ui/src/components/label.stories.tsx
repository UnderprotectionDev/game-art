import type { Meta, StoryObj } from "@storybook/react-vite";

import { StorySection } from "../storybook/state-grid";
import { Checkbox } from "./checkbox";
import { Input } from "./input";
import { Label } from "./label";

/* Paper: Components · Forms + inputs › Card · Field (label 14/20 500). */
const meta = { title: "Components/Label", component: Label } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="grid w-[372px] gap-2">
      <Label htmlFor="label-example">Asset name</Label>
      <Input id="label-example" defaultValue="Fox Tinkerer" />
    </div>
  ),
};

export const Disabled: Story = {
  render: () => (
    <StorySection title="Disabled · text drops to #7A7A7A">
      <div className="flex items-center gap-6 pl-[14px]">
        <Checkbox id="label-disabled" disabled />
        <Label htmlFor="label-disabled" className="font-normal">
          Sheet layout locked
        </Label>
      </div>
    </StorySection>
  ),
};
