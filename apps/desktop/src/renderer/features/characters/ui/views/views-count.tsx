import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";

import type { DirectionCount } from "./view-words";

const counts = [4, 8] as const satisfies readonly DirectionCount[];

export function DirectionCountChoice({
  count,
  onCount,
}: {
  count: DirectionCount;
  onCount: (count: DirectionCount) => void;
}) {
  return (
    <ToggleGroup
      aria-label="Number of directions"
      value={[`${count}`]}
      onValueChange={(next: unknown[]) => {
        const wanted = counts.find((option) => `${option}` === next[0]);
        if (wanted !== undefined) {
          onCount(wanted);
        }
      }}
    >
      {counts.map((option) => (
        <ToggleGroupItem key={option} value={`${option}`}>
          {option} directions
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
