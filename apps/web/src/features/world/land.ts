import { drawCell, noise, outline } from "./draw";
import type { View } from "./draw";
import type { Picture } from "./images";
import type { Point } from "./route";
import { createState } from "./state";

/** Rows of the land sheet: the same shapes in four terrains. */
export const TERRAINS = ["Meadow", "Snow", "Dunes", "Moonmarsh"];
const TILE = 32;
/** Corners along the width of the map. */
const WIDE = 21;
/** Map row of the first corners. */
const TOP = 3616;
/** Open water, in corners from left to right and top to bottom. */
const LAKES = [
  { left: 13, right: 20, top: 1, bottom: 7 },
  { left: 12, right: 12, top: 2, bottom: 7 },
  { left: 0, right: 5, top: 4, bottom: 8 },
];
/** Cuts of `land.webp`. */
const FOAM = 128;
const DECOR = { v: 384, w: 64, h: 72, foot: 66 };
const BRUSH = { u: 384, v: 384, size: 24 };
/** Time a new terrain needs from one column to the next. */
const WAVE = 70;
const POP = 420;
/** Shifts what grows from row to row, so neighbours differ. */
const GROWTH = [0, 2, 2, 0];

export interface Land {
  erasing: boolean;
  terrain: number;
  corners: ReadonlySet<number>;
}

/** What the visitor painted on the lake, as raised corners of tiles. */
export const land = createState<Land>({
  erasing: false,
  terrain: 0,
  corners: new Set(),
});

/** The visitor's brush on the screen, in art pixels. */
export const brush = createState<Point | null>(null);

export const corner = (column: number, row: number) => row * WIDE + column;

const isWater = (column: number, row: number) =>
  LAKES.some(
    ({ left, right, top, bottom }) =>
      column >= left && column <= right && row >= top && row <= bottom
  );

/** The corner under a place on the map, or `null` away from the lake. */
export function cornerAt(x: number, y: number) {
  const column = Math.round(x / TILE);
  const row = Math.round((y - TOP) / TILE);
  return isWater(column, row) ? corner(column, row) : null;
}

export function raise(spot: number, isUp: boolean) {
  land.setState((current) => {
    if (current.corners.has(spot) === isUp) {
      return current;
    }
    const corners = new Set(current.corners);
    if (isUp) {
      corners.add(spot);
    } else {
      corners.delete(spot);
    }
    return { ...current, corners };
  });
}

/** Tiles that show some land, for the count in the panel. */
export function tilesOf(corners: ReadonlySet<number>) {
  const tiles = new Set<number>();
  for (const spot of corners) {
    for (const step of [0, 1, WIDE, WIDE + 1]) {
      tiles.add(spot - step);
    }
  }
  return tiles.size;
}

interface Growth {
  cell: number;
  x: number;
  y: number;
  born: number;
}

/** Draws the painted land; every tile looks at its four corners. */
export class Lake {
  private corners: ReadonlySet<number> = new Set();
  private readonly born = new Map<number, number>();
  private terrain = 0;
  private before = 0;
  private turnedAt = -1e6;

  /** Notes what changed; answers with the corners that rose or sank. */
  private follow({ terrain, corners }: Land, time: number): Point[] {
    if (terrain !== this.terrain) {
      this.before = this.terrain;
      this.terrain = terrain;
      this.turnedAt = time;
    }
    if (corners === this.corners) {
      return [];
    }
    const changed: Point[] = [];
    const note = (spot: number) => {
      changed.push([
        (spot % WIDE) * TILE,
        TOP + Math.floor(spot / WIDE) * TILE,
      ]);
    };
    for (const spot of corners) {
      if (!this.corners.has(spot)) {
        this.born.set(spot, time);
        note(spot);
      }
    }
    for (const spot of this.corners) {
      if (!corners.has(spot)) {
        this.born.delete(spot);
        note(spot);
      }
    }
    this.corners = corners;
    return changed;
  }

  /** The new terrain runs over the land from the left. */
  private turnsAt(column: number) {
    return this.turnedAt + column * WAVE;
  }

  /** Whether a tile is all land. */
  private isFull(column: number, row: number) {
    return [0, 1, WIDE, WIDE + 1].every((step) =>
      this.corners.has(corner(column, row) + step)
    );
  }

  /** What grows on a tile. Every other tile stays free, so each has room. */
  private growth(column: number, row: number, terrain: number) {
    if ((column + row) % 2 === 0 || !this.isFull(column, row)) {
      return null;
    }
    const pair = Math.floor(column / 2);
    const isRoomy =
      this.isFull(column - 1, row) && this.isFull(column + 1, row);
    // Houses and landmarks take turns with plants and animals.
    return isRoomy && (pair + row) % 2 === 0
      ? 4 + ((pair + terrain) % 2)
      : (pair + (GROWTH[row % 4] ?? 0)) % 4;
  }

  public draw(
    context: CanvasRenderingContext2D,
    sheet: Picture,
    view: View,
    next: Land,
    time: number,
    still: boolean
  ) {
    if (view.y > TOP + 340 || view.y + view.height < TOP - 20) {
      return [];
    }
    const changed = this.follow(next, time);
    const foam = FOAM * (still ? 1 : 1 + (Math.floor(time / 520) % 2));
    const things: Growth[] = [];
    for (let row = 0; row <= 9; row += 1) {
      for (let column = -1; column < WIDE; column += 1) {
        const at = (x: number, y: number) =>
          // The land runs on past the edge of the map.
          this.corners.has(
            corner(Math.min(WIDE - 1, Math.max(0, column + x)), row + y)
          );
        const mask =
          (at(0, 0) ? 1 : 0) +
          (at(1, 0) ? 2 : 0) +
          (at(1, 1) ? 4 : 0) +
          (at(0, 1) ? 8 : 0);
        if (mask === 0) {
          continue;
        }
        const isTurned = still || time >= this.turnsAt(column);
        const terrain = isTurned ? this.terrain : this.before;
        const plain = [15, 16, 17, 18][
          Math.floor(noise(column + 3, row + 8) * 4)
        ];
        const cell = (mask === 15 ? plain : mask) ?? 15;
        const x = column * TILE - view.x;
        const y = TOP + row * TILE - view.y;
        drawCell(context, sheet, TILE, cell, terrain, x, y);
        context.drawImage(
          sheet,
          cell * TILE,
          foam + terrain * TILE,
          TILE,
          TILE,
          x,
          y,
          TILE,
          TILE
        );
        const thing = this.growth(column, row, terrain);
        if (thing !== null) {
          const youngest = Math.max(
            ...[0, 1, WIDE, WIDE + 1].map(
              (step) => this.born.get(corner(column, row) + step) ?? 0
            ),
            isTurned ? this.turnsAt(column) : 0
          );
          things.push({
            cell: terrain * 6 + thing,
            x: x + TILE / 2,
            y: y + TILE / 2 + 8,
            born: youngest + 120 + noise(column, row) * 260,
          });
        }
      }
    }
    for (const thing of things) {
      Lake.drawThing(context, sheet, thing, still ? POP : time - thing.born);
    }
    return changed;
  }

  /** Things spring up from their feet. */
  private static drawThing(
    context: CanvasRenderingContext2D,
    sheet: Picture,
    { cell, x, y }: Growth,
    past: number
  ) {
    if (past <= 0) {
      return;
    }
    const t = Math.min(1, past / POP) - 1;
    const grown = 1 + 2.7 * t ** 3 + 1.7 * t ** 2;
    const { v, w, h, foot } = DECOR;
    const tall = Math.max(1, Math.round(foot * grown));
    const left = Math.round(x - w / 2);
    const u = (cell % 6) * w;
    const top = v + Math.floor(cell / 6) * h;
    context.drawImage(sheet, u, top, w, foot, left, y - tall, w, tall);
    if (past >= POP) {
      const rest = h - foot;
      context.drawImage(sheet, u, top + foot, w, rest, left, y, w, rest);
    }
  }

  /** The brush in the visitor's hand, with the tile it would raise. */
  public static drawBrush(
    context: CanvasRenderingContext2D,
    sheet: Picture,
    view: View,
    [x, y]: Point
  ) {
    const spot = cornerAt(x + view.x, y + view.y);
    if (spot === null) {
      return;
    }
    const left = (spot % WIDE) * TILE - TILE / 2 - view.x;
    const top = TOP + Math.floor(spot / WIDE) * TILE - TILE / 2 - view.y;
    if (land.state.erasing) {
      outline(context, left, top, TILE, TILE, "#ff9e9a");
      context.fillStyle = "#661934";
      context.fillRect(left + 8, top + 13, 16, 6);
      context.fillStyle = "#fff2cf";
      context.fillRect(left + 9, top + 14, 14, 3);
      return;
    }
    outline(context, left, top, TILE, TILE, "#fff0a0");
    const { u, v, size } = BRUSH;
    context.drawImage(
      sheet,
      u,
      v,
      size,
      size,
      Math.round(x),
      Math.round(y) - size,
      size,
      size
    );
  }
}
