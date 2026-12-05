import type { Meta, StoryObj } from "@storybook/react-vite";

import { StateGrid, StorySection } from "../storybook/state-grid";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "./field";
import { Label } from "./label";
import { RadioGroup, RadioGroupItem } from "./radio-group";

/* Paper: Components · Forms + inputs › Card · Radio Group. */
const meta = {
  title: "Components/Radio Group",
  component: RadioGroup,
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const scales = ["1×", "2×", "4×", "8×"];

export const Default: Story = {
  render: () => (
    <RadioGroup
      defaultValue="2×"
      aria-label="Export scale"
      className="flex items-center gap-6"
    >
      {scales.map((scale) => (
        <div key={scale} className="flex items-center gap-2">
          <RadioGroupItem
            id={`scale-${scale}`}
            value={scale}
            disabled={scale === "8×"}
          />
          <Label htmlFor={`scale-${scale}`} className="font-mono font-normal">
            {scale}
          </Label>
        </div>
      ))}
    </RadioGroup>
  ),
};

export const CardOptions: Story = {
  render: () => (
    <StorySection title="Card options">
      <RadioGroup
        defaultValue="dark"
        aria-label="Preview background"
        className="w-[372px] gap-[14px]"
      >
        {[
          {
            value: "dark",
            title: "Dark preview background",
            description: "Best for glows and light outlines.",
            swatch: "bg-workbench-preview",
          },
          {
            value: "light",
            title: "Light preview background",
            description: "Shows dark outlines and shadows.",
            swatch: "bg-workbench-preview-light",
          },
        ].map((option) => (
          <FieldLabel key={option.value} htmlFor={`bg-${option.value}`}>
            <Field orientation="horizontal">
              <RadioGroupItem id={`bg-${option.value}`} value={option.value} />
              <FieldContent>
                <FieldTitle>{option.title}</FieldTitle>
                <FieldDescription>{option.description}</FieldDescription>
              </FieldContent>
              <div
                className={`rounded-control border-workbench-divider size-9 shrink-0 border ${option.swatch}`}
              />
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
    </StorySection>
  ),
};

export const InlineExportScale: Story = {
  render: () => (
    <StorySection title="Inline · export scale">
      <RadioGroup
        defaultValue="2×"
        aria-label="Export scale"
        className="flex items-center gap-6"
      >
        {scales.map((scale) => (
          <div key={scale} className="flex items-center gap-2">
            <RadioGroupItem
              id={`inline-${scale}`}
              value={scale}
              disabled={scale === "8×"}
            />
            <Label
              htmlFor={`inline-${scale}`}
              className="font-mono font-normal"
            >
              {scale}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </StorySection>
  ),
};

export const Interaction: Story = {
  render: () => (
    <StorySection title="Interaction (unchecked · checked)">
      <div className="flex flex-col gap-6">
        {["off", "on"].map((value) => (
          <StateGrid key={value} states={["default", "focus", "disabled"]}>
            {(state) => (
              <RadioGroup
                defaultValue="on"
                aria-label={state}
                disabled={state === "disabled"}
              >
                <RadioGroupItem value={value} aria-label={value} />
              </RadioGroup>
            )}
          </StateGrid>
        ))}
      </div>
    </StorySection>
  ),
};
