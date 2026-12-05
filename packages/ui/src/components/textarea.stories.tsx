import type { Meta, StoryObj } from "@storybook/react-vite";

import { StateGrid, StorySection } from "../storybook/state-grid";
import { Field, FieldDescription, FieldLabel } from "./field";
import { Textarea } from "./textarea";

/* Paper: Components · Forms + inputs › Card · Textarea. */
const meta = {
  title: "Components/Textarea",
  component: Textarea,
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Field className="w-[372px]">
      <FieldLabel htmlFor="review-note">Review note</FieldLabel>
      <Textarea
        id="review-note"
        defaultValue="Walk frame 4 drops the lantern glow by one shade. Match the Idle palette before approving Candidate C-104."
      />
      <div className="flex items-baseline justify-between">
        <FieldDescription>Visible to project reviewers.</FieldDescription>
        <FieldDescription className="font-mono">106 / 280</FieldDescription>
      </div>
    </Field>
  ),
};

export const DisabledCompact: Story = {
  render: () => (
    <StorySection title="Disabled · compact">
      <Textarea
        aria-label="Locked note"
        size="compact"
        disabled
        defaultValue="Notes lock once the Candidate is approved."
        className="w-[372px]"
      />
    </StorySection>
  ),
};

export const States: Story = {
  render: () => (
    <div className="flex flex-col gap-8">
      <StorySection title="States (shared with Input)">
        <StateGrid states={["default", "hover", "focus", "disabled"]}>
          {(state) => (
            <Textarea
              aria-label={state}
              size="compact"
              disabled={state === "disabled"}
              placeholder="Review note"
              className="w-48"
            />
          )}
        </StateGrid>
      </StorySection>
      <StorySection title="Invalid">
        <Textarea
          aria-label="Invalid"
          size="compact"
          aria-invalid
          defaultValue="Review note"
          className="w-48"
        />
      </StorySection>
    </div>
  ),
};
