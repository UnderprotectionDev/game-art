import { noise } from "./draw";
import type { Point } from "./route";

/** Edge of the blocks in which the world opens, in map pixels. */
export const BLOCK = 8;
/** The rows that open end ragged, over this many map pixels. */
const FRINGE = 64;

/** A block, by column and row. */
export type Spot = readonly [column: number, row: number];

/** A block with its way from the middle of a wave. */
export interface Due {
  spot: Spot;
  away: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Range {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** How many blocks over one box of the map there are, and still closed. */
export interface Pane {
  total: number;
  closed: number;
}

/** At least one block of it is open. */
export const isMet = ({ total, closed }: Pane) => closed < total;

/** Remembers which blocks of the meadow have opened. They never close again. */
export class Veil {
  private readonly columns: number;
  private readonly rows: number;
  private readonly opened: Uint8Array;
  /** Whether a block can open at all: the last rows end ragged. */
  private readonly isPart: Uint8Array;
  private readonly grain: Float32Array;
  private readonly panes: (Pane[] | undefined)[] = [];
  /** The box `share` was asked for last, so it only counts once. */
  private window: { range: Range; pane: Pane } | null = null;

  public constructor(width: number, height: number) {
    this.columns = Math.ceil(width / BLOCK);
    this.rows = Math.ceil(height / BLOCK);
    const size = this.columns * this.rows;
    this.opened = new Uint8Array(size);
    this.isPart = new Uint8Array(size);
    this.grain = new Float32Array(size);
    for (let index = 0; index < size; index += 1) {
      const column = index % this.columns;
      const row = Math.floor(index / this.columns);
      const fringe = noise(Math.floor(column / 2), Math.floor(row / 2) + 31);
      this.grain[index] = noise(column, row + 77);
      this.isPart[index] = row * BLOCK + fringe * FRINGE < height ? 1 : 0;
    }
  }

  private rangeOf({ x, y, width, height }: Box): Range {
    return {
      left: Math.max(0, Math.floor(x / BLOCK)),
      top: Math.max(0, Math.floor(y / BLOCK)),
      right: Math.min(this.columns, Math.ceil((x + width) / BLOCK)),
      bottom: Math.min(this.rows, Math.ceil((y + height) / BLOCK)),
    };
  }

  /**
   * Every block of a range that can open.
   * @yields {object} Its place on the map and in the lists.
   */
  private *partsOf({ left, top, right, bottom }: Range) {
    for (let row = top; row < bottom; row += 1) {
      for (let column = left; column < right; column += 1) {
        const index = row * this.columns + column;
        if (this.isPart[index] === 1) {
          yield { column, row, index };
        }
      }
    }
  }

  private count(range: Range) {
    const pane: Pane = { total: 0, closed: 0 };
    for (const { index } of this.partsOf(range)) {
      pane.total += 1;
      pane.closed += this.opened[index] === 1 ? 0 : 1;
    }
    return pane;
  }

  public isOpenAt(x: number, y: number) {
    const column = Math.floor(x / BLOCK);
    const isInside = column >= 0 && column < this.columns && y >= 0;
    const index = Math.floor(y / BLOCK) * this.columns + column;
    return isInside && this.opened[index] === 1;
  }

  /** Opens one block; false when it was open, or can never open. */
  public open([column, row]: Spot) {
    const index = row * this.columns + column;
    if (this.isPart[index] !== 1 || this.opened[index] === 1) {
      return false;
    }
    this.opened[index] = 1;
    for (const pane of this.panes[index] ?? []) {
      pane.closed -= 1;
    }
    if (this.window) {
      const { range, pane } = this.window;
      const isAcross = column >= range.left && column < range.right;
      if (isAcross && row >= range.top && row < range.bottom) {
        pane.closed -= 1;
      }
    }
    return true;
  }

  /**
   * One pull of the brush. Everything within its reach of the whole line
   * opens, so a fast pull leaves no gaps. Answers with the new blocks.
   */
  public stroke([fromX, fromY]: Point, [toX, toY]: Point, radius: number) {
    const range = this.rangeOf({
      x: Math.min(fromX, toX) - radius * 1.3,
      y: Math.min(fromY, toY) - radius * 1.3,
      width: Math.abs(toX - fromX) + radius * 2.6,
      height: Math.abs(toY - fromY) + radius * 2.6,
    });
    const wayX = toX - fromX;
    const wayY = toY - fromY;
    const long = wayX ** 2 + wayY ** 2;
    const fresh: Spot[] = [];
    for (const { column, row, index } of this.partsOf(range)) {
      if (this.opened[index] === 1) {
        continue;
      }
      const x = (column + 0.5) * BLOCK - fromX;
      const y = (row + 0.5) * BLOCK - fromY;
      const along = long === 0 ? 0 : (x * wayX + y * wayY) / long;
      const share = Math.min(1, Math.max(0, along));
      const away = Math.hypot(x - wayX * share, y - wayY * share);
      if (away < radius * (0.74 + (this.grain[index] ?? 0) * 0.52)) {
        this.open([column, row]);
        fresh.push([column, row]);
      }
    }
    return fresh;
  }

  /** The closed blocks around a point, the nearest first, with a rough rim. */
  public around([x, y]: Point, reach: number): Due[] {
    const box = { x: x - reach, y: y - reach };
    const range = this.rangeOf({ ...box, width: reach * 2, height: reach * 2 });
    const found: Due[] = [];
    for (const { column, row, index } of this.partsOf(range)) {
      const away =
        Math.hypot((column + 0.5) * BLOCK - x, (row + 0.5) * BLOCK - y) +
        (this.grain[index] ?? 0) * 22;
      if (this.opened[index] !== 1 && away < reach) {
        found.push({ spot: [column, row], away });
      }
    }
    return found.toSorted((one, other) => one.away - other.away);
  }

  /** The closed blocks of a box. */
  public closedIn(box: Box): Spot[] {
    return [...this.partsOf(this.rangeOf(box))]
      .filter(({ index }) => this.opened[index] !== 1)
      .map(({ column, row }) => [column, row] as const);
  }

  /** Share of a box that is open. */
  public share(box: Box) {
    const range = this.rangeOf(box);
    const known = this.window?.range;
    const isSame =
      known?.left === range.left &&
      known.top === range.top &&
      known.right === range.right &&
      known.bottom === range.bottom;
    if (!this.window || !isSame) {
      this.window = { range, pane: this.count(range) };
    }
    const { total, closed } = this.window.pane;
    return total === 0 ? 1 : 1 - closed / total;
  }

  /** The state of a small box right now, for what moves about. */
  public look(box: Box) {
    return this.count(this.rangeOf(box));
  }

  /** Keeps count of a box for good, for what stands on one place. */
  public watch(box: Box) {
    const range = this.rangeOf(box);
    const pane = this.count(range);
    for (const { index } of this.partsOf(range)) {
      (this.panes[index] ??= []).push(pane);
    }
    return pane;
  }
}
