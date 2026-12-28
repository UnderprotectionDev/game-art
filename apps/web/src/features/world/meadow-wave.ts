import type { Due, Spot } from "./meadow-veil";

/** Blocks that open one after the other, away from a point. */
export class Wave {
  private readonly dues: Due[];
  private readonly since: number;
  private readonly pace: number;
  private next = 0;

  /** `pace` in map pixels per second. */
  public constructor(dues: Due[], since: number, pace: number) {
    this.dues = dues;
    this.since = since;
    this.pace = pace;
  }

  public get isOver() {
    return this.next >= this.dues.length;
  }

  /** The blocks it has reached since the last time. */
  public step(time: number): Spot[] {
    const reach = ((time - this.since) / 1000) * this.pace;
    const from = this.next;
    while ((this.dues[this.next]?.away ?? Infinity) <= reach) {
      this.next += 1;
    }
    return this.dues.slice(from, this.next).map(({ spot }) => spot);
  }
}
