import type { Meta, StoryObj } from "@storybook/react-vite";

import { Input } from "./input";
import { Label } from "./label";

const meta = { title: "Components/Label", component: Label } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <div className="grid w-72 gap-2">
      <Label htmlFor="label-example">Email</Label>
      <Input id="label-example" type="email" />
    </div>
  ),
};
