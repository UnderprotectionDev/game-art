import type { Meta, StoryObj } from "@storybook/react-vite";

import { StateGrid, StorySection } from "../storybook/state-grid";
import { Checkbox } from "./checkbox";
import { Field, FieldContent, FieldDescription, FieldLabel } from "./field";
import { Label } from "./label";

/* Paper: Components · Forms + inputs › Card · Checkbox. */
const meta = {
  title: "Components/Checkbox",
  component: Checkbox,
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="flex items-center gap-6 pl-[14px]">
      <Checkbox id="checkbox-default" defaultChecked />
      <Label htmlFor="checkbox-default" className="font-normal">
        Palette within 16 colours
      </Label>
    </div>
  ),
};

function Row({
  id,
  label,
  state,
  medium,
  ...props
}: React.ComponentProps<typeof Checkbox> & {
  id: string;
  label: string;
  state: string;
  medium?: boolean;
}) {
  return (
    <div className="flex w-[372px] items-center gap-6 pl-[14px]">
      <Checkbox id={id} {...props} />
      <Label
        htmlFor={id}
        className={medium === true ? "flex-1" : "flex-1 font-normal"}
      >
        {label}
      </Label>
      <span className="text-label text-workbench-faint-text leading-[18px]">
        {state}
      </span>
    </div>
  );
}

export const States: Story = {
  render: () => (
    <StorySection title="States">
      <div className="flex flex-col gap-[14px]">
        <Row
          id="cb-all"
          label="All palette checks"
          state="Indeterminate"
          indeterminate
          medium
        />
        <div className="flex flex-col gap-[14px] pl-[26px]">
          <Row
            id="cb-palette"
            label="Palette within 16 colours"
            state="Checked"
            defaultChecked
          />
          <Row
            id="cb-frames"
            label="Frames are 64 × 64"
            state="Checked"
            defaultChecked
          />
          <Row
            id="cb-transparent"
            label="Transparent background"
            state="Unchecked"
          />
          <Row
            id="cb-locked"
            label="Sheet layout locked"
            state="Disabled"
            disabled
          />
        </div>
      </div>
    </StorySection>
  ),
};

export const WithDescriptionFocus: Story = {
  render: () => (
    <StorySection title="With description · focus">
      <div data-preview-state="focus" className="w-[372px]">
        <Field orientation="horizontal" className="gap-[10px]">
          <div className="flex h-5 w-11 shrink-0 items-center justify-center">
            <Checkbox id="cb-sheet" defaultChecked />
          </div>
          <FieldContent>
            <FieldLabel htmlFor="cb-sheet">Include sprite sheet</FieldLabel>
            <FieldDescription>
              Packs Idle, Walk and Attack into one PNG next to the frames.
            </FieldDescription>
          </FieldContent>
        </Field>
      </div>
    </StorySection>
  ),
};

export const Interaction: Story = {
  render: () => (
    <StorySection title="Interaction (unchecked · checked)">
      <div className="flex flex-col gap-6">
        {[false, true].map((checked) => (
          <StateGrid
            key={String(checked)}
            states={["default", "focus", "disabled"]}
          >
            {(state) => (
              <Checkbox
                aria-label={state}
                defaultChecked={checked}
                disabled={state === "disabled"}
              />
            )}
          </StateGrid>
        ))}
      </div>
    </StorySection>
  ),
};
