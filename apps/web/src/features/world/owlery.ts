import { disc, noise } from "./draw";
import type { View } from "./draw";
import type { Picture } from "./images";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** Pieces of `owlery.webp`: the tree, its rails, and what grows around it. */
const TREE = { w: 264, h: 240 };
const RAILS = { u: 264, w: 200, h: 224, x: 32 };
const GRASS = { u: 0, v: 240, w: 264, h: 64, y: 176 };
const SOIL = { u: 264, v: 240, w: 264, h: 72, y: 168 };
const BITS = 312;
const BIRD = 64;
const BIT = 32;
/** Where the tree stands, and its parts inside its own frame. */
const PLACE = { x: 293, y: 1202 };
/** Row of the frame the door step lies on. */
const STEP = 222;
const LANTERNS: Point[] = [
  [114, 63],
  [187, 65],
  [116, 119],
  [185, 120],
];
const HOOK: Point = [134, 92];
/** A courier brings a letter this often. */
const POST = 2300;
const FLIGHT = 3000;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
function settle(t: number) {
  return 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
}

interface Visit {
  tree: Picture;
  acts: Picture;
  owls: Picture;
  view: View;
  time: number;
  still: boolean;
  /** Height the tree still has to fall. */
  lift: number;
  /** 0 empty hollows, 1 everyone awake and one owl chosen. */
  hatch: number;
  /** 1 once the visitor has left with the chosen owl. */
  gone: number;
  kept: number;
  /** The one chosen before, still on its way back to its hollow. */
  late: number | null;
  /** Dyed feathers have no drawings of their own at work. */
  isDyed: boolean;
  hover: Point | null;
}

/** The owl post: a tree with four hollows, and someone at work in each. */
export class Owlery {
  /** Ground line of the tree. */
  public readonly base = PLACE.y + STEP;
  private readonly perches: Point[];

  public constructor(perches: Point[]) {
    this.perches = perches;
  }

  public static isOutside(view: View) {
    return (
      PLACE.y > view.y + view.height + 130 || PLACE.y + TREE.h + 20 < view.y
    );
  }

  /** The hollow at a point of the map. */
  public at(x: number, y: number) {
    const index = this.perches.findIndex(
      ([footX, footY]) =>
        Math.abs(x - footX) < 26 && y < footY + 6 && y > footY - 48
    );
    return index === -1 ? null : index;
  }

  public static drawShade(context: Context, tree: Picture, view: View) {
    if (Owlery.isOutside(view)) {
      return;
    }
    const { u, v, w, h, y } = SOIL;
    context.drawImage(
      tree,
      u,
      v,
      w,
      h,
      PLACE.x - view.x,
      PLACE.y + y - view.y,
      w,
      h
    );
  }

  /** The tree in two layers, so the owls sit between wall and rail. */
  public actors(visit: Visit) {
    const { view, lift } = visit;
    const left = PLACE.x - view.x;
    const top = PLACE.y - view.y - lift;
    return [
      {
        base: this.base,
        draw: (context: Context) => {
          const { w, h } = TREE;
          context.drawImage(visit.tree, 0, 0, w, h, left, top, w, h);
          if (lift === 0) {
            this.drawLight(context, visit);
            this.drawOwls(context, visit);
            this.drawDusk(context, visit);
          }
        },
      },
      {
        base: this.base + 2,
        draw: (context: Context) => {
          const { u, w, h, x } = RAILS;
          context.drawImage(visit.tree, u, 0, w, h, left + x, top, w, h);
          Owlery.drawGear(context, visit, left, top);
          context.drawImage(
            visit.tree,
            GRASS.u,
            GRASS.v,
            GRASS.w,
            GRASS.h,
            left,
            top + GRASS.y,
            GRASS.w,
            GRASS.h
          );
          if (lift === 0 && !visit.still && visit.hatch > 0.3) {
            this.drawPost(context, visit);
          }
        },
      },
    ];
  }

  private drawOwls(context: Context, visit: Visit) {
    const { view, time, still, hatch, gone, kept, late, hover } = visit;
    const pointed = hover && this.at(...hover);
    const turn = Math.floor(time / 2700) % this.perches.length;
    for (const [index, [x, y]] of this.perches.entries()) {
      const isKept = index === kept;
      const left = Math.round(x - view.x);
      const foot = Math.round(y - view.y);
      const born = clamp((hatch - index * 0.07) / 0.24);
      const share = still ? Math.ceil(born) : settle(born) * (1 - gone);
      const isOut = isKept || index === late;
      if (born === 0 || share <= 0 || (isOut && hatch > 0.72)) {
        continue;
      }
      const isActing =
        !visit.isDyed && !still && (index === pointed || index === turn);
      const frame = isActing
        ? Math.floor(time / 130) % 8
        : Math.floor(time / 240 + index * 1.3) % 4;
      context.save();
      context.beginPath();
      context.rect(left - 27, foot - 58, 54, 62);
      context.clip();
      context.drawImage(
        isActing ? visit.acts : visit.owls,
        (still ? 0 : frame) * BIRD,
        (isActing ? index : index * 2) * BIRD,
        BIRD,
        BIRD,
        left - 32,
        foot - 61 + Math.round((1 - share) * 48),
        BIRD,
        BIRD
      );
      context.restore();
    }
  }

  /** A lit hollow says who is coming along. */
  private drawLight(
    context: Context,
    { view, hatch, gone, kept, hover }: Visit
  ) {
    if (hatch <= 0.72 || gone >= 1) {
      return;
    }
    const pointed = hover && this.at(...hover);
    for (const [index, [x, y]] of this.perches.entries()) {
      if (index !== kept && index !== pointed) {
        continue;
      }
      for (const [radius, strength] of [
        [25, 0.2],
        [18, 0.24],
      ] as const) {
        context.fillStyle = `rgba(255, 206, 106, ${strength})`;
        disc(
          context,
          Math.round(x - view.x),
          Math.round(y - view.y) - 25,
          radius
        );
      }
    }
  }

  /** The others wait in the shade until someone points at them. */
  private drawDusk(
    context: Context,
    { view, hatch, gone, kept, late, hover }: Visit
  ) {
    if (hatch <= 0.72 || gone >= 1) {
      return;
    }
    const pointed = hover && this.at(...hover);
    context.fillStyle = "rgba(24, 12, 44, 0.42)";
    for (const [index, [x, y]] of this.perches.entries()) {
      if (index !== kept && index !== late && index !== pointed) {
        disc(context, Math.round(x - view.x), Math.round(y - view.y) - 25, 26);
      }
    }
  }

  private static bit(
    context: Context,
    sheet: Picture,
    column: number,
    row: number,
    x: number,
    y: number
  ) {
    context.drawImage(
      sheet,
      column * BIT,
      BITS + row * BIT,
      BIT,
      BIT,
      Math.round(x) - 16,
      Math.round(y),
      BIT,
      BIT
    );
  }

  /** Lanterns in the draught, and the basket on its rope. */
  private static drawGear(
    context: Context,
    { tree, time, still }: Visit,
    left: number,
    top: number
  ) {
    const clock = still ? 0 : time;
    for (const [index, [x, y]] of LANTERNS.entries()) {
      const swing = Math.floor(clock / 330 + index * 1.3) % 4;
      Owlery.bit(context, tree, still ? 1 : swing, 0, left + x, top + y);
    }
    const ride = (clock / 5200) % 2;
    const isDown = ride < 1;
    const drop = Math.round(
      (1 - Math.cos((isDown ? ride : 2 - ride) * Math.PI)) * 17
    );
    const [x, y] = HOOK;
    context.fillStyle = "#3b1f2a";
    context.fillRect(left + x - 1, top + y - 4, 3, drop + 6);
    context.fillStyle = "#d9a055";
    context.fillRect(left + x, top + y - 4, 1, drop + 6);
    Owlery.bit(context, tree, isDown ? 2 : 0, 2, left + x, top + y + drop);
  }

  /** Letters sail in over the village, each to one of the hollows. */
  private drawPost(context: Context, { tree, view, time, gone }: Visit) {
    const latest = Math.floor(time / POST);
    for (let back = 0; back < 3; back += 1) {
      const letter = latest - back;
      const age = time - letter * POST;
      const goal = this.perches[Math.floor(noise(letter, 21) * 4)];
      if (goal === undefined || gone > 0) {
        continue;
      }
      const t = age / FLIGHT;
      const endX = goal[0] - view.x + 18;
      const endY = goal[1] - view.y - 16;
      if (t < 1) {
        const fromX = noise(letter, 22) > 0.5 ? -30 : view.width + 30;
        const fromY = noise(letter, 23) * 150;
        const eased = 1 - (1 - t) ** 1.8;
        const x = fromX + (endX - fromX) * eased;
        const y =
          fromY +
          (endY - fromY) * eased -
          Math.sin(t * Math.PI) * 60 +
          Math.sin(t * 15) * 7;
        const turn = Math.floor(age / 120) % 4;
        Owlery.bit(context, tree, turn, 1, x, y - 16);
      } else if (age - FLIGHT < 440) {
        const puff = Math.floor((age - FLIGHT) / 110);
        Owlery.bit(context, tree, puff, 3, endX, endY - 16);
      }
    }
  }
}
