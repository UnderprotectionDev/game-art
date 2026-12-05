import type { Meta, StoryObj } from "@storybook/react-vite";
import { EyeIcon } from "lucide-react";

import { StateGrid, StorySection } from "../storybook/state-grid";
import type { PreviewState } from "../storybook/state-grid";
import { Field, FieldDescription, FieldLabel } from "./field";
import { Input } from "./input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "./input-group";

/*
 * Paper: Components · Forms + inputs › Card · Input (States, Types,
 * Horizontal field). Sizes come from the card text (40 · 36 compact · 44 in
 * dialogs); 44 is drawn in Composed › New project.
 */
const meta = { title: "Components/Input", component: Input } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Input
      aria-label="Search assets"
      placeholder="Search assets"
      className="w-72"
    />
  ),
};

function StateInput({ state }: { state: PreviewState }) {
  if (state === "focus") {
    return (
      <Input aria-label="Focus" defaultValue="Forge Tiles" className="w-40" />
    );
  }
  if (state === "disabled") {
    return (
      <Input
        aria-label="Disabled"
        disabled
        defaultValue="Knight idle"
        className="w-40"
      />
    );
  }
  return (
    <Input aria-label={state} placeholder="Search assets" className="w-40" />
  );
}

export const States: Story = {
  render: () => (
    <div className="flex flex-col gap-8">
      <StorySection title="States">
        <StateGrid states={["default", "hover", "focus", "disabled"]}>
          {(state) => <StateInput state={state} />}
        </StateGrid>
      </StorySection>
      <StorySection title="Invalid · name taken">
        <Input
          aria-label="Invalid"
          aria-invalid
          defaultValue="Idle 02"
          className="w-40"
        />
      </StorySection>
    </div>
  ),
};

export const Types: Story = {
  render: () => (
    <StorySection title="Types">
      <div className="flex w-[820px] gap-4">
        <Input
          aria-label="Choose file"
          type="file"
          className="text-label text-workbench-muted-text min-w-0 flex-1 font-mono leading-[18px]"
        />
        <InputGroup className="w-[180px] shrink-0">
          <InputGroupInput
            aria-label="fps"
            type="number"
            defaultValue={12}
            className="font-mono"
          />
          <InputGroupAddon align="inline-end" className="font-sans">
            fps · number
          </InputGroupAddon>
        </InputGroup>
        <InputGroup className="w-[240px] shrink-0">
          <InputGroupInput
            aria-label="Password"
            type="password"
            defaultValue="lanternkey"
            className="font-mono tracking-[0.12em]"
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              variant="ghost"
              size="icon-xs"
              aria-label="Show password"
              className="text-workbench-faint-text size-4 p-0"
            >
              <EyeIcon />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </div>
    </StorySection>
  ),
};

export const HorizontalField: Story = {
  render: () => (
    <StorySection title="Horizontal field">
      <div className="flex w-[820px] flex-col gap-3">
        {[
          ["File prefix", "fox_tinkerer_", "Prepended to every exported PNG."],
          ["Sheet padding", "2", "Pixels between sprite sheet frames."],
        ].map(([label, value, help]) => (
          <Field key={label} orientation="horizontal" className="gap-4">
            <FieldLabel htmlFor={label} className="w-[180px] shrink-0">
              {label}
            </FieldLabel>
            <Input
              id={label}
              defaultValue={value}
              className="flex-1 font-mono"
            />
            <FieldDescription className="w-[240px] shrink-0">
              {help}
            </FieldDescription>
          </Field>
        ))}
      </div>
    </StorySection>
  ),
};

export const Sizes: Story = {
  render: () => (
    <StorySection title="Sizes · compact 36 · default 40 · dialog 44">
      <div className="flex items-center gap-4">
        <Input
          aria-label="Compact"
          size="compact"
          placeholder="Compact"
          className="w-40"
        />
        <Input aria-label="Default" placeholder="Default" className="w-40" />
        <Input
          aria-label="Dialog"
          size="dialog"
          placeholder="Dialog"
          className="w-40"
        />
      </div>
    </StorySection>
  ),
};
