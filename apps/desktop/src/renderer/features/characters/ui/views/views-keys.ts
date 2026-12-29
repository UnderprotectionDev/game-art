import type { Facing } from "@gameartcraft/contracts";

import { compassRows, facingRing } from "./view-words";

const arrows: Partial<Record<string, readonly [x: number, y: number]>> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
};

function place(facing: Facing): readonly [x: number, y: number] {
  const y = compassRows.findIndex((row) => row.includes(facing));
  return [compassRows[y]?.indexOf(facing) ?? 0, y];
}

/** The facing an arrow key leads to; the straightest way wins. */
export function facingAfterKey(
  from: Facing,
  key: string,
  shown: readonly Facing[] = facingRing
): Facing | undefined {
  const arrow = arrows[key];
  if (arrow === undefined) {
    return undefined;
  }
  const [arrowX, arrowY] = arrow;
  const [fromX, fromY] = place(from);
  return shown
    .map((facing) => {
      const [x, y] = place(facing);
      const ahead = (x - fromX) * arrowX + (y - fromY) * arrowY;
      const aside = Math.abs((x - fromX) * arrowY + (y - fromY) * arrowX);
      return { facing, ahead, cost: aside * 3 + ahead };
    })
    .filter(({ ahead }) => ahead > 0)
    .toSorted((a, b) => a.cost - b.cost)[0]?.facing;
}
