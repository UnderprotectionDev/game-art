import { noise } from "./draw";
import type { View } from "./draw";
import type { Effects } from "./effects";
import { loadImage } from "./images";
import type { Picture } from "./images";
import { drawDressed } from "./outfits";
import { crossing } from "./owl-wings";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** Rows of `chosen.webp`. */
const CIRCLE = { v: 0, w: 96, h: 48, frames: 8, pace: 110 };
const OPENING = { v: 48, frames: 6, pace: 70 };
const MEDAL = { v: 96, size: 32, frames: 8, pace: 110 };
const FEATHER = { v: 128, size: 16, frames: 8, pace: 90 };

/** The paving beside the wizard, where the chosen owl comes down. */
const SPOT: Point = [320, 1362];
/** Map pixels a screen needs to show the tree and the paving together. */
const WIDE = 230;
/** The flight between a hollow and the circle. */
const FLIGHT = 1300;
const FEATHERS = 7;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Between two points, highest in the middle. */
function arc([ax, ay]: Point, [bx, by]: Point, t: number, rise: number): Point {
  const s = smooth(t);
  return [
    ax + (bx - ax) * s,
    ay + (by - ay) * s - Math.sin(t * Math.PI) * rise,
  ];
}

interface Visit {
  view: View;
  time: number;
  still: boolean;
  /** 1 while the choice is open, 0 once the wizard has walked on. */
  stays: number;
  /** Ground line in front of the tree, for what hangs in the air there. */
  above: number;
  /** The sheet of one owl as it was drawn. */
  plain: (owl: number) => Picture;
}

/**
 * The choice of the courier. The chosen owl leaves its hollow and comes down in
 * a circle of light beside the wizard; the one before it flies home.
 */
export class Chosen {
  private readonly perches: Point[];
  private art: Picture | null = null;
  private owl: number | null = null;
  private last: number | null = null;
  private at = -Infinity;
  private isWide = true;
  private isDown = false;

  public constructor(perches: Point[]) {
    this.perches = perches;
  }

  public load() {
    const load = async () => {
      this.art = await loadImage("chosen");
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The owl lands without its circle.
    load().catch(() => null);
  }

  /** Takes up a new choice; true in the frame an owl leaves its hollow. */
  public follow(owl: number, isOpen: boolean, width: number, time: number) {
    this.isWide = width >= WIDE;
    if (!isOpen) {
      this.owl = null;
      this.last = null;
      this.at = -Infinity;
      return false;
    }
    if (this.owl === owl) {
      return false;
    }
    this.last = this.owl;
    this.owl = owl;
    this.at = time;
    this.isDown = false;
    return this.isWide;
  }

  /** Where the chosen owl belongs while the choice is open. */
  public home(owl: number): Point {
    return this.isWide ? SPOT : (this.perches.at(owl) ?? SPOT);
  }

  /** The owl on its way down, or nothing once it has landed. */
  public swoop(time: number) {
    const age = time - this.at;
    const from = this.owl === null ? undefined : this.perches.at(this.owl);
    return this.isWide && from && age < FLIGHT
      ? {
          at: arc(from, SPOT, clamp(age / FLIGHT), 46),
          pose: crossing(age, FLIGHT),
        }
      : null;
  }

  /** The owl that is still on its way back to its hollow. */
  public returning(time: number) {
    return this.isWide && time - this.at < FLIGHT ? this.last : null;
  }

  /** Dust, light and feathers as the claws touch the stones. */
  public land(effects: Effects, time: number) {
    if (this.isDown || !this.isWide || time - this.at < FLIGHT) {
      return;
    }
    this.isDown = true;
    // Coming back to a hidden tab must not celebrate late.
    if (time - this.at > FLIGHT + 400) {
      return;
    }
    const [x, y] = SPOT;
    effects.ring(x, y - 6, time, "#ffe08a", 74);
    effects.burst(x, y - 8, time, {
      count: 46,
      colours: ["#fff6d8", "#ffce6a", "#ff9d3c"],
      speed: 92,
      lift: 70,
      pull: 130,
      life: 1100,
      size: 2,
      spread: [26, 6],
    });
  }

  public actors({ view, time, still, stays, above, plain }: Visit) {
    const { art, owl } = this;
    if (!art || owl === null || stays <= 0) {
      return [];
    }
    const age = still ? Infinity : time - this.at;
    const clock = still ? 0 : time;
    const actors = [
      {
        base: above + 3,
        draw: (context: Context) => {
          this.drawBack(context, plain, view, time, still);
          this.drawMedal(context, art, owl, view, clock, age, stays);
        },
      },
    ];
    if (this.isWide) {
      actors.push({
        // On the ground, below everything that stands there.
        base: SPOT[1] - 40,
        draw: (context: Context) => {
          Chosen.drawCircle(context, art, view, clock, age, stays);
        },
      });
    }
    return actors;
  }

  private static drawCircle(
    context: Context,
    art: Picture,
    view: View,
    clock: number,
    age: number,
    stays: number
  ) {
    const left = SPOT[0] - view.x;
    const foot = SPOT[1] - view.y;
    const { w, h } = CIRCLE;
    // It opens under the owl on its way down, and closes when it leaves.
    const opened = Math.floor((age - FLIGHT * 0.45) / OPENING.pace);
    const step = Math.min(opened, Math.floor(stays * 2 * OPENING.frames));
    if (step >= 0) {
      const isOpen = step >= OPENING.frames;
      const frame = isOpen
        ? Math.floor(clock / CIRCLE.pace) % CIRCLE.frames
        : step;
      context.drawImage(
        art,
        frame * w,
        isOpen ? CIRCLE.v : OPENING.v,
        w,
        h,
        left - w / 2,
        foot - h / 2 - 2,
        w,
        h
      );
    }
  }

  /** The one that was chosen before, on its way home. */
  private drawBack(
    context: Context,
    plain: Visit["plain"],
    view: View,
    time: number,
    still: boolean
  ) {
    const owl = this.returning(time);
    const perch = owl === null ? undefined : this.perches.at(owl);
    if (owl === null || !perch || still) {
      return;
    }
    const t = clamp((time - this.at) / FLIGHT);
    const [x, y] = arc(SPOT, perch, t, 70);
    const { clip, frame, drop } = crossing(time - this.at, FLIGHT);
    drawDressed(
      context,
      plain(owl),
      { owl, clip, frame, outfit: null },
      Math.round(x - view.x) - 32,
      Math.round(y - view.y) - 62 + drop
    );
  }

  /** A turning medal over the chosen one, and its feathers in the air. */
  private drawMedal(
    context: Context,
    art: Picture,
    owl: number,
    view: View,
    clock: number,
    age: number,
    stays: number
  ) {
    const perch = this.perches.at(owl);
    if (perch && this.isWide && age < 2600) {
      const { v, size, frames, pace } = FEATHER;
      for (let index = 0; index < FEATHERS; index += 1) {
        const born = index * 60;
        const past = age - born;
        if (past < 0 || past > 2000) {
          continue;
        }
        const drift = Math.sin(past / 260 + index) * 8;
        const x = perch[0] + (noise(index, 61) - 0.7) * 60 + drift;
        const y = perch[1] - 34 + noise(index, 62) * 18 + past / 46;
        context.drawImage(
          art,
          (Math.floor(past / pace + index) % frames) * size,
          v,
          size,
          size,
          Math.round(x - view.x) - size / 2,
          Math.round(y - view.y) - size / 2,
          size,
          size
        );
      }
    }
    const wait = this.isWide ? FLIGHT + 160 : 160;
    if (age < wait || stays < 0.8) {
      return;
    }
    const { v, size, frames, pace } = MEDAL;
    const drop = clamp((age - wait) / 260);
    const [x, y] = this.home(owl);
    const bob = Math.round(Math.sin(clock / 380) * 2);
    context.drawImage(
      art,
      (Math.floor(clock / pace) % frames) * size,
      v,
      size,
      size,
      Math.round(x - view.x) - size / 2 + (this.isWide ? 0 : -20),
      Math.round(y - view.y) -
        (this.isWide ? 82 : 62) +
        bob -
        Math.round((1 - drop) * 16),
      size,
      size
    );
  }
}
