import type { ReferencePurpose } from "@gameartcraft/contracts";
import { cn } from "@gameartcraft/ui/lib/utils";

/** Each purpose in the order a request sends its pictures. */
export const purposes: Record<
  ReferencePurpose,
  {
    label: string;
    takes: string;
    gives: string;
    short: string;
    swatch: string;
    edge: string;
  }
> = {
  character: {
    label: "Character",
    takes: "Face, armour and colours",
    gives: "Gives face, armour and colours",
    short: "Face, armour, colours",
    swatch: "bg-label-orange",
    edge: "border-t-label-orange",
  },
  pose: {
    label: "Pose",
    takes: "Body position only",
    gives: "Gives the body position only",
    short: "Body position",
    swatch: "bg-steel-400",
    edge: "border-t-steel-400",
  },
  style: {
    label: "Style",
    takes: "Line, shading and mood",
    gives: "Gives line, shading and mood",
    short: "Line, shading, mood",
    swatch: "bg-label-violet-text",
    edge: "border-t-label-violet-text",
  },
};
export const purposeOrder: readonly ReferencePurpose[] = [
  "character",
  "pose",
  "style",
];

export function PurposeSwatch({
  purpose,
  className,
}: {
  purpose: ReferencePurpose;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-2 shrink-0 rounded-[2px]",
        purposes[purpose].swatch,
        className
      )}
    />
  );
}
