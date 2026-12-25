import type { SlotState } from "./choices";
import { createState } from "./state";

/** Hues of the four hatchlings; the first keeps the drawn blue. */
export const HATCHLINGS = [null, 352, 128, 44];

/** Slot under the pointer, in the panel or on the map. */
export const pointed = createState<number | null>(null);
/** The town bakes a batch of its own: its first run, or S4 once more. */
export const replay = createState<"off" | "first" | "again">("off");
/** The pointer is over something in the town that answers a click. */
export const isTouchable = createState<boolean>(false);
/** When the visitor last sent the failed slot back. */
export const sentBack = createState(-Infinity);

/** The new batch waits until everyone has seen the last one. */
const REST = 8500;
/** When each slot of a batch goes in, once the cart is over its kiln. */
const STARTS = [4300, 5300, 7500, 8500];
const BAKE = 5200;
/** The town waits this long for the visitor before it retries by itself. */
const PATIENCE = 6500;
export const REFIRE = 3600;

/** State of each slot, from the scroll and the retry clock. */
export function slotStates(
  progress: number,
  isRetried: boolean,
  refire: number
) {
  return [0, 1, 2, 3].map((index): SlotState => {
    if (progress < 0.06 + index * 0.05) {
      return "Waiting";
    }
    if (index < 3) {
      return progress < 0.36 + index * 0.05 ? "Running" : "Verified";
    }
    if (progress < 0.5) {
      return "Running";
    }
    if (!isRetried) {
      return "Failed";
    }
    return refire < 1 ? "Running" : "Verified";
  });
}

/** After a rest the town bakes another batch, on the clock. */
export class Batch {
  private restedAt = Infinity;
  private startedAt = Infinity;
  private refiredAt = Infinity;

  public get phase() {
    if (this.startedAt === Infinity) {
      return "off";
    }
    return this.refiredAt === Infinity ? "first" : "again";
  }

  public stop() {
    this.restedAt = Infinity;
    this.startedAt = Infinity;
    this.refiredAt = Infinity;
  }

  /** What the slots hold now; `base` is what the scroll and the visitor ask. */
  public next(base: SlotState[], time: number): SlotState[] {
    if (base.some((state) => state !== "Verified")) {
      this.stop();
      return base;
    }
    this.restedAt = Math.min(this.restedAt, time);
    if (this.startedAt === Infinity) {
      if (time - this.restedAt < REST) {
        return base;
      }
      this.startedAt = time;
    }
    const age = time - this.startedAt;
    const failedAt = this.startedAt + (STARTS[3] ?? 0) + BAKE;
    if (
      this.refiredAt === Infinity &&
      (time - failedAt > PATIENCE || sentBack.state > failedAt)
    ) {
      this.refiredAt = time;
    }
    if (time - this.refiredAt > REFIRE) {
      this.stop();
      return base;
    }
    return STARTS.map((start, index) => {
      if (age < start) {
        return "Waiting";
      }
      if (age < start + BAKE) {
        return "Running";
      }
      if (index < 3) {
        return "Verified";
      }
      return this.refiredAt === Infinity ? "Failed" : "Running";
    });
  }
}
