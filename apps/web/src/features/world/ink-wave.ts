import { hex } from "./colour";
import type { View } from "./draw";
import { noise } from "./draw";
import type { Effects } from "./effects";
import { palettes } from "./palettes";
import type { PaletteId } from "./palettes";
import type { Rows } from "./repaint";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** World pixels per millisecond that a new palette travels. */
const SPEED = 0.42;
/** Time a house or tree needs for the hop the ink gives it. */
const HOP = 300;
/** Height of one row of the edge. */
const ROW = 3;

/** The ink that runs over the village from the bottle at the shop. */
export class InkWave {
  private readonly well: Point;
  private startedAt = -Infinity;
  /** Places the ink has yet to reach. */
  private ahead: Point[] = [];

  public constructor(well: Point) {
    this.well = well;
  }

  public start(time: number, places: Point[], view: View) {
    this.startedAt = time;
    this.ahead = places.filter(
      ([x, y]) =>
        x > view.x &&
        x < view.x + view.width &&
        y > view.y &&
        y < view.y + view.height + 40
    );
  }

  /** Every place is painted at once. */
  public skip() {
    this.startedAt = -Infinity;
    this.ahead = [];
  }

  private radius(time: number) {
    return (time - this.startedAt) * SPEED;
  }

  public isOver(time: number, reach: number) {
    return this.radius(time) > reach;
  }

  /** Whether the ink has already run over a place. */
  public has([x, y]: Point, time: number) {
    const [wellX, wellY] = this.well;
    return Math.hypot(x - wellX, y - wellY) < this.radius(time);
  }

  /** Whole pixels a piece jumps up as the ink runs under it. */
  public hop([x, y]: Point, time: number) {
    const [wellX, wellY] = this.well;
    const away = Math.hypot(x - wellX, y - wellY);
    const age = (this.radius(time) - away) / SPEED / HOP;
    return age > 0 && age < 1 ? Math.round(Math.sin(age * Math.PI) * 7) : 0;
  }

  /** Drops fly up where the ink meets a house or a tree. */
  public splash(effects: Effects, id: PaletteId, time: number) {
    if (this.ahead.length === 0) {
      return;
    }
    const { ramps } = palettes[id];
    const colours = [
      ramps.roof[4],
      ramps.tree[4],
      ramps.light[4],
      ramps.shop[4],
    ];
    this.ahead = this.ahead.filter((place) => {
      if (!this.has(place, time)) {
        return true;
      }
      effects.burst(place[0], place[1] - 10, time, {
        count: 14,
        colours: colours.map((colour) => hex(colour ?? 0)),
        speed: 58,
        lift: 74,
        pull: 260,
        life: 760,
        size: 3,
        spread: [26, 6],
      });
      return false;
    });
  }

  /** Half the width of the pool in one row, with a wavering edge. */
  private static half(row: number, radius: number, side: number, time: number) {
    const lump = Math.sin(row / 13 + side * 2 + time / 170) * 6;
    const grain = noise(Math.floor(row / 9), side + 90) * 9;
    const flat = Math.sqrt(Math.max(0, radius ** 2 - row ** 2));
    return flat === 0
      ? 0
      : Math.max(0, Math.round((flat + lump - grain) / 3) * 3);
  }

  /** Clips to the pool; what is painted next shows only inside. */
  public clip(context: Context, view: View, time: number) {
    const radius = this.radius(time);
    const [wellX, wellY] = this.well;
    const left = Math.round(wellX - view.x);
    const top = Math.round(wellY - view.y);
    context.beginPath();
    this.eachRow(view, time, (row) => {
      const from = InkWave.half(row, radius, 0, time);
      const to = InkWave.half(row, radius, 1, time);
      context.rect(left - from, top + row, from + to, ROW);
    });
    context.clip();
  }

  /** The wet rim: dark ink outside, then the new colours one by one. */
  public drawRim(
    context: Context,
    id: PaletteId,
    { view, band }: { view: View; band: Rows },
    time: number
  ) {
    const radius = this.radius(time);
    const { ramps, ink } = palettes[id];
    const bands: [number | undefined, number][] = [
      [ink[0], 3],
      [ramps.roof[3], 9],
      [ramps.light[4], 3],
      [ramps.grass[5], 6],
    ];
    const [wellX, wellY] = this.well;
    const left = Math.round(wellX - view.x);
    const top = Math.round(wellY - view.y);
    this.eachRow(view, time, (row) => {
      const y = top + row + view.y - band.top;
      if (y < 0 || y > band.height) {
        return;
      }
      const slope = Math.min(4, radius / Math.max(30, radius - Math.abs(row)));
      for (const side of [0, 1]) {
        const half = InkWave.half(row, radius, side, time);
        let at = half;
        for (const [colour, wide] of bands) {
          const long = Math.min(at, Math.round((wide * slope) / 3) * 3);
          context.fillStyle = hex(colour ?? 0);
          const x = side === 0 ? left - at : left + at - long;
          context.fillRect(x, top + row, long, ROW);
          at -= long;
        }
      }
    });
  }

  private eachRow(view: View, time: number, draw: (row: number) => void) {
    const radius = this.radius(time);
    const top = Math.round(this.well[1] - view.y);
    const first = Math.max(-radius, -top - ROW);
    const last = Math.min(radius, view.height - top);
    for (let row = Math.floor(first / ROW) * ROW; row < last; row += ROW) {
      draw(row);
    }
  }
}
