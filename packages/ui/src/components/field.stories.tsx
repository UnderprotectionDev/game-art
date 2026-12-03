import type { Meta, StoryObj } from "@storybook/react-vite";

import { Field, FieldDescription, FieldLabel } from "./field";
import { Input } from "./input";

const meta = { title: "Components/Field", component: Field } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Field className="w-72">
      <FieldLabel htmlFor="example-field">Name</FieldLabel>
      <Input id="example-field" placeholder="Example" />
      <FieldDescription>Enter a name.</FieldDescription>
    </Field>
  ),
};
