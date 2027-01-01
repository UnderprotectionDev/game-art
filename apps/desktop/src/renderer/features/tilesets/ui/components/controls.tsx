import { Button } from "@gameartcraft/ui/components/button";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useId } from "react";
import type { ReactNode, Ref } from "react";

/** The buttons of this area: Paper's two sizes with their 2px bevel. */
export function TilesetsButton({
  tone = "utility",
  size = "large",
  disabledReason,
  pending = false,
  ref,
  onClick,
  children,
}: {
  tone?: "action" | "utility";
  size?: "large" | "small";
  /** Keeps the button in the Tab order and says why it is off. */
  disabledReason?: string;
  pending?: boolean;
  ref?: Ref<HTMLButtonElement>;
  onClick?: () => void;
  children: ReactNode;
}) {
  const reasonId = useId();
  const off = disabledReason !== undefined;
  return (
    <>
      <Button
        ref={ref}
        type="button"
        variant={tone === "action" ? "default" : "secondary"}
        size={size === "small" ? "sm" : "default"}
        className="tilesets-button"
        disabled={off || pending}
        focusableWhenDisabled
        aria-describedby={off ? reasonId : undefined}
        aria-busy={pending || undefined}
        title={disabledReason}
        onClick={onClick}
      >
        {pending && <Spinner aria-hidden="true" />}
        {children}
      </Button>
      {off && (
        <span id={reasonId} hidden>
          {disabledReason}
        </span>
      )}
    </>
  );
}

/** Choices in a well. `nav` is the bright chip of a view switch. */
export function StageSegments<T extends string>({
  label,
  value,
  options,
  tone = "quiet",
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  tone?: "nav" | "quiet";
  onChange: (value: T) => void;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      className="tilesets-segments"
      data-tone={tone}
      value={[value]}
      onValueChange={(next: unknown[]) => {
        const picked = options.find(([option]) => option === next[0]);
        if (picked !== undefined) {
          onChange(picked[0]);
        }
      }}
    >
      {options.map(([option, name]) => (
        <ToggleGroupItem key={option} value={option}>
          {name}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export type Tone = "text" | "success" | "warning" | "danger" | "review";

/** Title row above a stage. */
export function ReviewHeader({
  trail,
  title,
  children,
}: {
  trail: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="tilesets-review-header">
      <div>
        <p title={trail}>{trail}</p>
        <h2 title={title}>{title}</h2>
      </div>
      {children}
    </header>
  );
}

export const reviewModes = [
  ["single", "Single"],
  ["compare", "Compare"],
] as const;
