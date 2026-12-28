import type { BeatId } from "./beats";
import { disc, noise } from "./draw";
import type { View } from "./draw";
import type { Picture } from "./images";
import { drawDressed } from "./outfits";
import { FRAMES, PACE } from "./owl-clips";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

interface Piece {
  u: number;
  v: number;
  w: number;
  h: number;
  x: number;
  y: number;
}
/** The storyteller's camp by the first crossroads, from `camp.webp`. */
const TABLE: Piece = { u: 0, v: 0, w: 176, h: 120, x: 368, y: 472 };
const TENT: Piece = { u: 176, v: 0, w: 128, h: 116, x: 350, y: 322 };
const FIRE: Piece = { u: 0, v: 168, w: 48, h: 52, x: 430, y: 418 };
const BITS: Piece[] = [
  // Bench, maps, ink, cushions.
  { u: 0, v: 220, w: 64, h: 48, x: 360, y: 430 },
  { u: 64, v: 220, w: 64, h: 48, x: 516, y: 556 },
  { u: 128, v: 220, w: 64, h: 48, x: 344, y: 550 },
  { u: 192, v: 220, w: 64, h: 48, x: 446, y: 590 },
];
const MINI = { v: 120, w: 44, h: 48 };
/** What rises from the table, with its foot on the relief. */
const MODELS: { stop: BeatId; at: Point }[] = [
  { stop: "turns", at: [84, 58] },
  { stop: "familiar", at: [42, 46] },
  { stop: "flight", at: [130, 44] },
  { stop: "jobs", at: [50, 74] },
  { stop: "tiles", at: [90, 86] },
  { stop: "hud", at: [126, 72] },
  { stop: "effects", at: [92, 32] },
];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const settle = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const baseOf = ({ y, h }: Piece) => y + h - 3;

interface Visit {
  camp: Picture;
  owls: Picture;
  owl: number;
  view: View;
  time: number;
  still: boolean;
  /** Row the painted map has reached. */
  front: number;
  /** The wizard stands at the camp, so the models may rise. */
  isHere: boolean;
  /** Model the visitor points at, on the board or on the table. */
  plotted: BeatId | null;
}

/** A table whose little world grows with the story on the board. */
export class Camp {
  private readonly raised = MODELS.map(() => 0);
  private last = 0;
  private hereSince = 0;
  private wasHere = false;

  public get isRaised() {
    return this.raised.every((share) => share > 0.6);
  }

  /** Pieces of the baked map that this camp stands in for. */
  public static isMine(kind: string, y: number) {
    return (
      y < 700 && ["camp", "desk", "book-stack", "parcel-pile"].includes(kind)
    );
  }

  public static isOutside(view: View) {
    return view.y > 650 || view.y + view.height < 300;
  }

  /** The model at a point of the map. */
  public static at(x: number, y: number): BeatId | null {
    let best: BeatId | null = null;
    let near = 22;
    for (const { stop, at } of MODELS) {
      const away = Math.hypot(
        x - TABLE.x - at[0],
        (y - TABLE.y - at[1] + 16) * 0.8
      );
      if (away < near) {
        near = away;
        best = stop;
      }
    }
    return best;
  }

  /** Middle of a model, for the sparks of a click. */
  public static placeOf(stop: BeatId): Point | null {
    const model = MODELS.find((entry) => entry.stop === stop);
    return model ? [TABLE.x + model.at[0], TABLE.y + model.at[1] - 14] : null;
  }

  private grow({ time, still, isHere }: Visit) {
    const past = Math.min(100, Math.max(0, time - this.last));
    this.last = time;
    if (isHere !== this.wasHere) {
      this.wasHere = isHere;
      this.hereSince = time;
    }
    for (const index of MODELS.keys()) {
      const isDue = time - this.hereSince > 350 + index * 190;
      const goal = isHere && (still || isDue) ? 1 : 0;
      const step = still ? 1 : past / 420;
      const now = this.raised[index] ?? 0;
      this.raised[index] = now + Math.min(step, Math.max(-step, goal - now));
    }
  }

  public actors(visit: Visit) {
    this.grow(visit);
    const { view, still, front } = visit;
    const share = (piece: Piece, wait: number) =>
      still ? 1 : clamp((front - baseOf(piece) - wait) / 70);
    const stand = (piece: Piece, wait: number, frame = 0) => {
      const t = share(piece, wait);
      return {
        base: baseOf(piece),
        draw: (context: Context) => {
          if (t > 0) {
            Camp.shade(context, piece, view, t);
            Camp.stamp(
              context,
              visit.camp,
              { ...piece, u: piece.u + frame * piece.w },
              view,
              Math.round((1 - settle(t)) * 90)
            );
          }
        },
      };
    };
    const time = still ? 0 : visit.time;
    return [
      stand(TENT, 10),
      stand(FIRE, 30, Math.floor(time / 95) % 8),
      ...BITS.map((piece, index) => stand(piece, 20 + index * 12)),
      stand(TABLE, 0),
      {
        base: baseOf(TABLE) + 0.5,
        draw: (context: Context) => {
          if (share(TABLE, 0) === 1) {
            this.drawModels(context, visit);
          }
        },
      },
    ];
  }

  /** Contact shadow, thrown a little to the right like the rest. */
  private static shade(
    context: Context,
    piece: Piece,
    view: View,
    share: number
  ) {
    const middle = piece.x + piece.w / 2 - view.x + 3;
    const foot = baseOf(piece) - view.y;
    const wide = piece.w * (piece === TABLE || piece === TENT ? 0.46 : 0.34);
    for (const [grow, strength] of [
      [1.14, 0.16],
      [1, 0.24],
    ] as const) {
      context.fillStyle = `rgba(20, 30, 34, ${strength * share})`;
      const half = wide * grow;
      for (let row = -5; row <= 5; row += 1) {
        const run = Math.round(half * Math.sqrt(1 - (row / 6) ** 2));
        context.fillRect(Math.round(middle) - run, foot + row - 2, run * 2, 1);
      }
    }
  }

  private static stamp(
    context: Context,
    sheet: Picture,
    { u, v, w, h, x, y }: Piece,
    view: View,
    lift: number
  ) {
    context.drawImage(
      sheet,
      u,
      v,
      w,
      h,
      Math.round(x - view.x),
      Math.round(y - view.y) - lift,
      w,
      h
    );
  }

  private drawModels(context: Context, visit: Visit) {
    const { camp, view, still, plotted } = visit;
    const time = still ? 0 : visit.time;
    const left = TABLE.x - view.x;
    const top = TABLE.y - view.y;
    // The one in the light stands in front of the others.
    const depth = ({ stop, at }: (typeof MODELS)[number]) =>
      at[1] + (stop === plotted ? 200 : 0);
    const order = [...MODELS.entries()].toSorted(
      ([, a], [, b]) => depth(a) - depth(b)
    );
    for (const [index, { stop, at }] of order) {
      const grown = this.raised[index] ?? 0;
      if (grown === 0) {
        continue;
      }
      const isLit = plotted === stop;
      const x = Math.round(left + at[0]);
      const foot = Math.round(top + at[1]);
      // It comes up through the relief: only the part above the ground shows.
      const tall = Math.round(MINI.h * Math.min(1.12, settle(grown)));
      const shown = Math.min(MINI.h, tall);
      const hop = isLit
        ? Math.round(Math.abs(Math.sin(time / 170)) * 5) + 2
        : 0;
      context.fillStyle = "rgba(20, 30, 40, 0.34)";
      disc(context, x, foot - 1, isLit ? 9 : 11);
      if (isLit) {
        for (const [half, tallness, strength] of [
          [24, 104, 0.16],
          [18, 112, 0.2],
          [11, 120, 0.26],
        ] as const) {
          context.fillStyle = `rgba(255, 236, 160, ${strength})`;
          context.fillRect(x - half, foot - tallness, half * 2, tallness);
          disc(context, x, foot, half);
        }
      }
      context.drawImage(
        camp,
        index * MINI.w,
        MINI.v,
        MINI.w,
        shown,
        x - MINI.w / 2,
        foot - shown - hop,
        MINI.w,
        shown
      );
      if (isLit && !still) {
        for (let spark = 0; spark < 6; spark += 1) {
          const turn = time / 420 + spark * 1.05;
          const rise = (time / 26 + spark * 13) % 44;
          context.fillStyle = spark % 2 === 0 ? "#fff6c8" : "#ffcf5a";
          context.fillRect(
            x + Math.round(Math.cos(turn) * 19),
            foot - Math.round(rise),
            2,
            2
          );
        }
      }
    }
    if (!still) {
      Camp.drawCourier(context, visit, left, top);
    }
  }

  /** The courier circles over the table with its next parcel. */
  private static drawCourier(
    context: Context,
    { owls, owl, time }: Visit,
    left: number,
    top: number
  ) {
    const phase = time / 1700;
    const x = Math.round(left + 88 + Math.sin(phase) * 104);
    const y = Math.round(top - 14 + Math.sin(phase * 2) * 14);
    context.save();
    context.translate(x, y);
    if (Math.cos(phase) < 0) {
      context.scale(-1, 1);
    }
    const frame = Math.floor(time / PACE.carry) % FRAMES;
    const pose = { owl, clip: "carry", frame, outfit: null } as const;
    drawDressed(context, owls, pose, -32, -32);
    context.restore();
    for (let index = 0; index < 5; index += 1) {
      const age = (time / 900 + index / 5) % 1;
      const back = phase - age * 0.5;
      context.fillStyle = noise(index, 4) > 0.5 ? "#fff6c8" : "#ffd98a";
      context.fillRect(
        Math.round(left + 88 + Math.sin(back) * 104),
        Math.round(top - 10 + Math.sin(back * 2) * 14 + age * 18),
        2,
        2
      );
    }
  }
}
