import type { Meta, StoryObj } from "@storybook/react-vite";

import { InputOTP, InputOTPGroup, InputOTPSlot } from "./input-otp";

const meta = {
  title: "Components/Input Otp",
  component: InputOTP,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <InputOTP maxLength={4} aria-label="Code">
      <InputOTPGroup>
        <InputOTPSlot index={0} />
        <InputOTPSlot index={1} />
        <InputOTPSlot index={2} />
        <InputOTPSlot index={3} />
      </InputOTPGroup>
    </InputOTP>
  ),
};
