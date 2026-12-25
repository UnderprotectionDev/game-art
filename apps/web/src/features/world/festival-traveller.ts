/** One entry of a figure that crosses the sky by itself. */
interface Passage {
  /** Share of the way during which it sets out. */
  home: readonly (readonly [number, number])[];
  /** Art pixels per second. */
  speed: number;
  /** Half its length. */
  half: number;
  /** How much of the scroll moves it. */
  depth: number;
  /** Milliseconds between two crossings. */
  rest: number;
  /** Where it already is when the visitor lands in the middle of its land. */
  seed: number;
}

export const isHome = ({ home }: Pick<Passage, "home">, progress: number) =>
  home.some(([from, to]) => progress >= from && progress < to);

/** Swims in at the left edge, out at the right one, and only there. */
export class Traveller {
  public x: number | null = null;
  private back = 0;
  private readonly way: Passage;

  public constructor(way: Passage) {
    this.way = way;
  }

  public seed(width: number, progress: number) {
    this.x = isHome(this.way, progress) ? width * this.way.seed : null;
  }

  public move(
    width: number,
    progress: number,
    step: { past: number; time: number; scrolled: number; haste: number }
  ) {
    const { speed, half, depth, rest } = this.way;
    const { past, time, scrolled, haste } = step;
    const isWanted = isHome(this.way, progress);
    if (this.x === null) {
      if (isWanted && time > this.back) {
        this.x = -half - 8;
      }
      return;
    }
    // Out of its land it hurries to leave the picture.
    const pace = speed * haste * (isWanted ? 1 : 5);
    this.x += (pace * past) / 1000 - scrolled * width * depth;
    if (this.x > width + half + 8) {
      this.x = null;
      this.back = time + rest;
    } else if (this.x < -half - 8) {
      this.x = isWanted ? -half - 8 : null;
    }
  }
}
