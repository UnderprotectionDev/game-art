import type { Meta, StoryObj } from "@storybook/react-vite";

import { StorySection } from "../storybook/state-grid";
import { Field, FieldDescription, FieldError, FieldLabel } from "./field";
import { Input } from "./input";

/* Paper: Components · Forms + inputs › Card · Field. */
const meta = { title: "Components/Field", component: Field } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Field className="w-[372px]">
      <FieldLabel htmlFor="asset-name">Asset name</FieldLabel>
      <Input id="asset-name" defaultValue="Fox Tinkerer" />
      <FieldDescription>
        Shown in the Library and in export file names.
      </FieldDescription>
    </Field>
  ),
};

export const WithError: Story = {
  render: () => (
    <StorySection title="With error">
      <Field data-invalid className="w-[372px]">
        <div className="flex items-baseline justify-between">
          <FieldLabel htmlFor="canvas-size">Canvas size</FieldLabel>
          <FieldDescription>Required</FieldDescription>
        </div>
        <Input
          id="canvas-size"
          aria-invalid
          defaultValue="65 × 64"
          className="font-mono"
        />
        <FieldError>
          Width must be a multiple of 8 to match the export target.
        </FieldError>
      </Field>
    </StorySection>
  ),
};

export const Variants: Story = {
  render: () => (
    <div className="flex w-[372px] flex-col gap-7">
      <StorySection title="With description">
        <Field>
          <FieldLabel htmlFor="v-asset">Asset name</FieldLabel>
          <Input id="v-asset" defaultValue="Fox Tinkerer" />
          <FieldDescription>
            Shown in the Library and in export file names.
          </FieldDescription>
        </Field>
      </StorySection>
      <StorySection title="With error">
        <Field data-invalid>
          <div className="flex items-baseline justify-between">
            <FieldLabel htmlFor="v-canvas">Canvas size</FieldLabel>
            <FieldDescription>Required</FieldDescription>
          </div>
          <Input
            id="v-canvas"
            aria-invalid
            defaultValue="65 × 64"
            className="font-mono"
          />
          <FieldError
            errors={[
              {
                message:
                  "Width must be a multiple of 8 to match the export target.",
              },
            ]}
          />
        </Field>
      </StorySection>
    </div>
  ),
};
