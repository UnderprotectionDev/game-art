import type { Meta, StoryObj } from "@storybook/react-vite";

import { useAppForm } from "./form";
import { Input } from "./input";

function FormExample() {
  const form = useAppForm({ defaultValues: { name: "" } });
  return (
    <form.AppField name="name">
      {(field) => (
        <field.Field>
          <field.FieldLabel htmlFor="form-name">Name</field.FieldLabel>
          <Input
            id="form-name"
            value={field.state.value}
            onChange={(event) => {
              field.handleChange(event.target.value);
            }}
            onBlur={field.handleBlur}
          />
          <field.FieldDescription>Example form field.</field.FieldDescription>
        </field.Field>
      )}
    </form.AppField>
  );
}

const meta = { title: "Components/Form" } satisfies Meta;
export default meta;
export const Default: StoryObj = { render: () => <FormExample /> };
