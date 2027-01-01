import type { KeyboardEvent } from "react";

const tiles = ".library-tile, .library-clip:enabled";

interface Spot {
  tile: HTMLButtonElement;
  x: number;
  y: number;
}

/** Each arrow as the way it moves on the screen. */
const arrows = new Map([
  ["ArrowLeft", { x: -1, y: 0 }],
  ["ArrowRight", { x: 1, y: 0 }],
  ["ArrowUp", { x: 0, y: -1 }],
  ["ArrowDown", { x: 0, y: 1 }],
]);

function spot(tile: HTMLButtonElement): Spot {
  const box = tile.getBoundingClientRect();
  return { tile, x: box.left + box.width / 2, y: box.top };
}

/** The tile an arrow key leads to: sideways along a row and on to the next
 * one, or up and down to the nearest tile of the next row. */
function neighbour(
  from: HTMLButtonElement,
  all: readonly HTMLButtonElement[],
  { x, y }: { x: number; y: number }
) {
  if (x !== 0) {
    return all[all.indexOf(from) + x];
  }
  const start = spot(from);
  const ahead = all
    .map(spot)
    // Tiles of one row can differ by a pixel.
    .filter((other) => (other.y - start.y) * y > 8);
  const row = Math.min(...ahead.map((other) => (other.y - start.y) * y));
  return ahead
    .filter((other) => (other.y - start.y) * y < row + 8)
    .toSorted((a, b) => Math.abs(a.x - start.x) - Math.abs(b.x - start.x))
    .at(0)?.tile;
}

/** Moves the selection between the tiles of every shelf with the arrow keys. */
export function navigateTiles(event: KeyboardEvent<HTMLButtonElement>) {
  const step = arrows.get(event.key);
  const { currentTarget: tile } = event;
  const gallery = tile.closest(".library-gallery");
  if (
    step === undefined ||
    gallery === null ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey
  ) {
    return;
  }
  event.preventDefault();
  const next = neighbour(
    tile,
    [...gallery.querySelectorAll<HTMLButtonElement>(tiles)],
    step
  );
  next?.focus();
  next?.click();
}
