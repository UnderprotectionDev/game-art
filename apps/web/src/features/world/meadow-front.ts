import { CELL, noise } from "./draw";
import { BLOCK } from "./meadow-veil";
import type { Spot, Veil } from "./meadow-veil";

/** How far a cell of the walk front may lag behind it; as `drawGround`. */
const LAG = 110;
/** First map row under the painted picture. */
export const SEAM = 480;
/** The picture ends ragged over this many rows below the seam. */
const FRINGE = 80;

const lagOf = (column: number, row: number) =>
  noise(Math.floor((column * BLOCK) / CELL), Math.floor((row * BLOCK) / CELL));

/** Opens the meadow for good where the walk front passes. */
export class Front {
  private readonly veil: Veil;
  /** The furthest it has ever been. */
  private passed = -Infinity;

  public constructor(veil: Veil) {
    this.veil = veil;
  }

  /** Whether a block belongs to the picture that ends at a row. */
  public static isWithin([column, row]: Spot, bottom: number) {
    return row * BLOCK < bottom + lagOf(column, row) * FRINGE;
  }

  /** Every closed block of the picture. */
  public static picture(veil: Veil, bottom: number) {
    const box = { x: 0, y: 0, width: Infinity, height: bottom + FRINGE };
    return veil.closedIn(box).filter((spot) => Front.isWithin(spot, bottom));
  }

  /** The blocks the front has come over since it was furthest. */
  public pass(front: number): Spot[] {
    if (front <= this.passed) {
      return [];
    }
    const from = Math.max(0, this.passed - LAG - CELL);
    this.passed = front;
    if (from > SEAM + FRINGE) {
      return [];
    }
    const box = { x: 0, y: from, width: Infinity, height: front - from };
    return this.veil
      .closedIn(box)
      .filter(
        ([column, row]) =>
          Math.floor((row * BLOCK) / CELL) * CELL + lagOf(column, row) * LAG <
            front && Front.isWithin([column, row], SEAM)
      );
  }
}
