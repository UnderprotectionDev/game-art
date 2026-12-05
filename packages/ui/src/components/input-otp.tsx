import { OTPInput, OTPInputContext } from "input-otp";
import { MinusIcon } from "lucide-react";
import * as React from "react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Forms + inputs › Card · Input OTP (parked, out of
 * MVP). Separate 40 × 44 recessed slots (Input well, radius 8) with 12px
 * gaps inside a group and a 16px minus separator lane 14px from each group.
 * Active slots take the focus ring; invalid slots the danger ring.
 */
function InputOTP({
  className,
  containerClassName,
  ...props
}: React.ComponentProps<typeof OTPInput> & {
  containerClassName?: string;
}) {
  return (
    <OTPInput
      data-slot="input-otp"
      containerClassName={cn(
        "cn-input-otp group/input-otp flex items-center gap-[14px]",
        containerClassName
      )}
      spellCheck={false}
      className={cn("disabled:cursor-not-allowed", className)}
      {...props}
    />
  );
}

function InputOTPGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-otp-group"
      className={cn("flex items-center gap-3", className)}
      {...props}
    />
  );
}

function InputOTPSlot({
  index,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  index: number;
}) {
  const inputOTPContext = React.useContext(OTPInputContext);
  const { char, hasFakeCaret, isActive } = inputOTPContext?.slots[index] ?? {};

  return (
    <div
      data-slot="input-otp-slot"
      data-active={isActive}
      className={cn(
        "rounded-card border-workbench-well-edge bg-workbench-preview text-subhead text-workbench-text shadow-well aria-invalid:ring-workbench-danger aria-invalid:ring-offset-workbench-background data-[active=true]:ring-workbench-focus data-[active=true]:ring-offset-workbench-background data-[active=true]:aria-invalid:ring-workbench-danger group-has-disabled/input-otp:border-workbench-disabled-edge group-has-disabled/input-otp:bg-workbench-disabled group-has-disabled/input-otp:text-workbench-utility-disabled-text relative flex h-11 w-10 shrink-0 items-center justify-center border font-mono leading-5 outline-none group-has-disabled/input-otp:shadow-none aria-invalid:ring-2 aria-invalid:ring-offset-2 data-[active=true]:z-10 data-[active=true]:ring-2 data-[active=true]:ring-offset-2",
        className
      )}
      {...props}
    >
      {char}
      {hasFakeCaret && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="animate-caret-blink bg-workbench-text h-[18px] w-px duration-1000" />
        </div>
      )}
    </div>
  );
}

function InputOTPSeparator({ ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-otp-separator"
      className="text-workbench-faint-text flex items-center [&_svg:not([class*='size-'])]:size-4"
      role="separator"
      {...props}
    >
      <MinusIcon />
    </div>
  );
}

export { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator };
