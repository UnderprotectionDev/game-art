import type { Meta, StoryObj } from "@storybook/react-vite";
import { CopyIcon, SearchIcon } from "lucide-react";

import { StateGrid, StorySection } from "../storybook/state-grid";
import { Field, FieldDescription, FieldLabel } from "./field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "./input-group";
import { Kbd } from "./kbd";

/* Paper: Components · Forms + inputs › Card · Input Group. */
const meta = {
  title: "Components/Input Group",
  component: InputGroup,
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <InputGroup className="w-[372px]">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        aria-label="Search"
        placeholder="Search assets, Revisions…"
      />
    </InputGroup>
  ),
};

export const IconKbdAddon: Story = {
  render: () => (
    <StorySection title="Icon + kbd addon">
      <InputGroup className="w-[372px]">
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
          aria-label="Search"
          placeholder="Search assets, Revisions…"
        />
        <InputGroupAddon align="inline-end">
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </InputGroupAddon>
      </InputGroup>
    </StorySection>
  ),
};

function UnitField({
  label,
  autoFocus,
}: {
  label: string;
  autoFocus?: boolean;
}) {
  return (
    <Field className="min-w-0 flex-1">
      <FieldLabel htmlFor={`unit-${label}`}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupInput
          id={`unit-${label}`}
          defaultValue="64"
          autoFocus={autoFocus}
          className="font-mono"
        />
        <InputGroupAddon align="inline-end">px</InputGroupAddon>
      </InputGroup>
    </Field>
  );
}

export const UnitAddon: Story = {
  render: () => (
    <StorySection title="Unit addon">
      <div className="flex w-[372px] flex-col gap-3">
        <div className="flex gap-3">
          <UnitField label="Width" />
          <UnitField label="Height" autoFocus />
        </div>
        <FieldDescription>
          Focus rings the whole group, not the inner text.
        </FieldDescription>
      </div>
    </StorySection>
  ),
};

export const TextButtonAddon: Story = {
  render: () => (
    <StorySection title="Text + button addon">
      <InputGroup className="w-[372px]">
        <InputGroupAddon>review/</InputGroupAddon>
        <InputGroupInput
          aria-label="Branch"
          defaultValue="night-market-v3"
          className="text-label font-mono leading-[18px]"
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton>
            <CopyIcon />
            Copy
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </StorySection>
  ),
};

export const States: Story = {
  render: () => (
    <div className="flex flex-col gap-8">
      <StorySection title="States (inherited from Input)">
        <StateGrid states={["default", "disabled"]}>
          {(state) => (
            <InputGroup className="w-48">
              <InputGroupInput
                aria-label={state}
                defaultValue="64"
                disabled={state === "disabled"}
                className="font-mono"
              />
              <InputGroupAddon align="inline-end">px</InputGroupAddon>
            </InputGroup>
          )}
        </StateGrid>
      </StorySection>
      <StorySection title="Invalid">
        <InputGroup className="w-48">
          <InputGroupInput
            aria-label="Invalid"
            aria-invalid
            defaultValue="65"
            className="font-mono"
          />
          <InputGroupAddon align="inline-end">px</InputGroupAddon>
        </InputGroup>
      </StorySection>
    </div>
  ),
};
