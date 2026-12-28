import { FRAMES, PACE } from "./owl-clips";
import type { Clip } from "./owl-clips";

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Claws are drawn this much higher in flight than when it sits. */
export const CLAWS = 10;
export interface Pose {
  clip: Clip;
  frame: number;
  /** Art pixels it is drawn lower, so its claws reach the ground. */
  drop: number;
}
const landing = (share: number): Pose => ({
  clip: "land",
  frame: Math.min(FRAMES - 1, Math.floor(share * FRAMES)),
  drop: Math.round(CLAWS * smooth(clamp(share))),
});
/** The first drawings only crouch, which a leaving owl has no time for. */
const CROUCH = 2;
const leaving = (share: number): Pose => ({
  clip: "takeoff",
  frame: Math.min(FRAMES - 1, CROUCH + Math.floor(share * (FRAMES - CROUCH))),
  drop: Math.round(CLAWS * (1 - smooth(clamp(share * 2.4)))),
});
/** Follows on the last drawing of the takeoff, with the wings down. */
const flapping = (age: number): Pose => ({
  clip: "fly",
  frame: (8 + Math.floor(age / PACE.fly)) % FRAMES,
  drop: 0,
});

/** A flight of known length between two places it sits on. */
export function crossing(age: number, span: number): Pose {
  const off = Math.min(600, span * 0.34);
  const down = Math.min(720, span * 0.42);
  if (age < off) {
    return leaving(age / off);
  }
  return age > span - down
    ? landing((age - span + down) / down)
    : flapping(age - off);
}

const LEAVE = 560;
const ARRIVE = 700;
/** Art pixels from its place at which it spreads its wings to brake. */
const NEAR = 40;

/** Frames of `flapping` with the level wings a landing starts with. */
const LEVEL = new Set([2, 3, 10, 11]);

/** The owl beside the wizard: it takes off, flies and lands by itself. */
export class Wings {
  private state: "rest" | "leave" | "fly" | "land" = "rest";
  private since = 0;

  /** It arrived by other means and simply sits. */
  public settle() {
    this.state = "rest";
  }

  /** `gap` is the way to its place, which is a seat when it `isBound`. */
  public follow(time: number, isBound: boolean, gap: number): Pose {
    const isNear = isBound && gap < NEAR;
    const go = (state: Wings["state"]) => {
      this.state = state;
      this.since = time;
    };
    let age = time - this.since;
    if (this.state === "rest" && !(isBound && gap < 14)) {
      go("leave");
    } else if (this.state === "leave" && age >= LEAVE) {
      go("fly");
    } else if (this.state === "fly" && isNear) {
      // The wings are level here, as in the first drawing of the landing.
      const { frame } = flapping(age);
      if (LEVEL.has(frame)) {
        go("land");
      }
    } else if (this.state === "land" && !isNear) {
      go("fly");
    } else if (this.state === "land" && age >= ARRIVE && gap < 5) {
      go("rest");
    }
    age = Math.max(0, time - this.since);
    if (this.state === "leave") {
      return leaving(age / LEAVE);
    }
    if (this.state === "land") {
      return landing(age / ARRIVE);
    }
    if (this.state === "fly") {
      return flapping(age);
    }
    const frame = Math.floor(time / PACE.rest) % 4;
    return { clip: "rest", frame, drop: 0 };
  }
}
