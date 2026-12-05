import type { Meta, StoryObj } from "@storybook/react-vite";

import { StorySection } from "../storybook/state-grid";
import { Field, FieldDescription, FieldError, FieldLabel } from "./field";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "./input-otp";

/* Paper: Components · Forms + inputs › Card · Input OTP (parked · out of MVP). */
const meta = {
  title: "Components/Input Otp",
  component: InputOTP,
} satisfies Meta;
export default meta;
type Story = StoryObj;

function Code({
  value,
  invalid,
  activeIndex,
}: {
  value: string;
  invalid?: boolean;
  activeIndex?: number;
}) {
  const slot = (index: number) => (
    <InputOTPSlot
      index={index}
      aria-invalid={invalid}
      {...(index === activeIndex ? { "data-active": true } : {})}
    />
  );
  return (
    <InputOTP
      maxLength={6}
      value={value}
      aria-label="Share code"
      containerClassName="w-fit"
    >
      <InputOTPGroup>
        {slot(0)}
        {slot(1)}
        {slot(2)}
      </InputOTPGroup>
      <InputOTPSeparator />
      <InputOTPGroup>
        {slot(3)}
        {slot(4)}
        {slot(5)}
      </InputOTPGroup>
    </InputOTP>
  );
}

export const Default: Story = {
  render: () => (
    <Field className="w-fit gap-[10px]">
      <FieldLabel>Share code</FieldLabel>
      <Code value="4827" activeIndex={4} />
      <FieldDescription>
        Ask the project owner for the 6-digit code.
      </FieldDescription>
    </Field>
  ),
};

export const Invalid: Story = {
  render: () => (
    <StorySection title="Share code · invalid">
      <Field className="w-fit gap-[10px]">
        <FieldLabel>Share code · invalid</FieldLabel>
        <Code value="482719" invalid />
        <FieldError>That code expired. Ask for a new one.</FieldError>
      </Field>
    </StorySection>
  ),
};
