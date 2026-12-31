import type { VfxPartRole } from "@gameartcraft/contracts";
import { cn } from "@gameartcraft/ui/lib/utils";

export const partRoles: Record<
  VfxPartRole,
  { label: string; gives: string; swatch: string; edge: string }
> = {
  glow: {
    label: "Glow",
    gives: "Gives the soft falloff",
    swatch: "bg-orange-300",
    edge: "border-t-orange-300",
  },
  ring: {
    label: "Ring",
    gives: "Gives its shape and colour",
    swatch: "bg-cyan-400",
    edge: "border-t-cyan-400",
  },
  sparks: {
    label: "Sparks",
    gives: "Gives colour only",
    swatch: "bg-lavender-300",
    edge: "border-t-lavender-300",
  },
  smoke: {
    label: "Smoke",
    gives: "Gives its shape and colour",
    swatch: "bg-[#9AA0A8]",
    edge: "border-t-[#9AA0A8]",
  },
};

export function RoleSwatch({
  role,
  className,
}: {
  role: VfxPartRole;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-2 shrink-0 rounded-[2px]",
        partRoles[role].swatch,
        className
      )}
    />
  );
}
