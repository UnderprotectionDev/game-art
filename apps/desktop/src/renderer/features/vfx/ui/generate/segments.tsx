import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@gameartcraft/ui/components/tooltip";
import { cn } from "@gameartcraft/ui/lib/utils";
import { useId } from "react";

interface Option<Value> {
  value: Value;
  label: string;
  /** Why it can't be chosen. It stays in the arrow key order to say so. */
  unavailable?: string;
}

export function Segments<Value extends string | number>({
  label,
  options,
  value,
  wide = false,
  small = false,
  disabled,
  onChange,
}: {
  label: string;
  options: readonly Option<Value>[];
  value: Value;
  /** Fills the rail instead of sitting beside its label. */
  wide?: boolean;
  small?: boolean;
  disabled: boolean;
  onChange: (value: Value) => void;
}) {
  const reasonId = useId();
  const item = cn(
    "gap-1.5 px-[9px] pb-0 font-normal data-pressed:px-2.5 data-pressed:font-semibold",
    wide ? "h-7 flex-1 shrink" : "h-6 font-mono",
    wide && !small ? "text-label" : "text-caption leading-4"
  );
  return (
    <ToggleGroup
      aria-label={label}
      className={cn("shrink-0 p-[3px]", wide && "w-full")}
      disabled={disabled}
      value={[String(value)]}
      onValueChange={([next]) => {
        const option = options.find((entry) => String(entry.value) === next);
        if (option && option.unavailable === undefined) {
          onChange(option.value);
        }
      }}
    >
      {options.map((option) =>
        option.unavailable === undefined ? (
          <ToggleGroupItem
            key={option.value}
            value={String(option.value)}
            className={item}
          >
            {option.label}
          </ToggleGroupItem>
        ) : (
          <Tooltip key={option.value}>
            <TooltipTrigger
              render={
                <ToggleGroupItem
                  value={String(option.value)}
                  aria-disabled="true"
                  aria-describedby={reasonId}
                  className={cn(item, "cursor-not-allowed")}
                />
              }
            >
              {option.label}
              <span id={reasonId} hidden>
                {option.unavailable}
              </span>
            </TooltipTrigger>
            <TooltipContent>{option.unavailable}</TooltipContent>
          </Tooltip>
        )
      )}
    </ToggleGroup>
  );
}
