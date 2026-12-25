import { disc } from "./draw";
import type { View } from "./draw";
import type { Picture } from "./images";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** The moon bridge over the marsh, from `bridge.webp`. */
const DECK = { x: 178, y: 3600, w: 184, h: 320 };
const POST = { u: 224, v: 0, w: 40, h: 72, foot: 71 };
const RUNE = { u: 184, v: 72, size: 24, frames: 8 };
const RIPPLE = { u: 184, v: 96, w: 46, h: 32, frames: 6 };
/** Water along both sides: left edge, first and last row on the deck. */
const BANKS = [
  { x: -22, from: 120, to: 250 },
  { x: 157, from: 66, to: 250 },
];
/** Feet of the four stone owls. */
const POSTS: Point[] = [
  [201, 3622],
  [339, 3622],
  [201, 3915],
  [339, 3915],
];
/** The moons inlaid down the middle of the deck. */
const MOONS: Point[] = [73, 102, 128, 155, 182, 209, 239].map((y) => [92, y]);

export class Bridge {
  /** When the wizard last stepped on each moon. */
  private readonly lit = MOONS.map(() => -Infinity);
  private walked = 0;

  public static isOutside(view: View) {
    return view.y > DECK.y + DECK.h + 20 || view.y + view.height < DECK.y - 60;
  }

  /** The deck lies on the ground; its moons wake under the wizard's boots. */
  public drawDeck(
    context: Context,
    sheet: Picture,
    view: View,
    walkY: number,
    time: number,
    still: boolean
  ) {
    const left = DECK.x - view.x;
    const top = DECK.y - view.y;
    const wave = still ? 0 : Math.floor(time / 155);
    for (const [side, { x, from, to }] of BANKS.entries()) {
      for (let y = from; y < to; y += RIPPLE.h) {
        const frame = (wave + y / RIPPLE.h + side * 3) % RIPPLE.frames;
        context.drawImage(
          sheet,
          RIPPLE.u + (Math.floor(frame) % 4) * RIPPLE.w,
          RIPPLE.v + Math.floor(frame / 4) * RIPPLE.h,
          RIPPLE.w,
          RIPPLE.h,
          left + x,
          top + y,
          RIPPLE.w,
          RIPPLE.h
        );
      }
    }
    // The last step throws a short shadow on the road.
    context.fillStyle = "rgba(24, 14, 48, 0.42)";
    context.fillRect(left + 4, top + DECK.h - 7, DECK.w - 6, 2);
    context.fillStyle = "rgba(24, 14, 48, 0.22)";
    context.fillRect(left + 8, top + DECK.h - 5, DECK.w - 12, 3);
    context.drawImage(sheet, 0, 0, DECK.w, DECK.h, left, top, DECK.w, DECK.h);
    this.drawMoons(context, sheet, left, top, walkY, time, still);
  }

  private drawMoons(
    context: Context,
    sheet: Picture,
    left: number,
    top: number,
    walkY: number,
    time: number,
    still: boolean
  ) {
    const last = this.walked;
    this.walked = walkY;
    for (const [index, [x, y]] of MOONS.entries()) {
      const place = DECK.y + y;
      const isUnder = Math.abs(place - walkY) < 14;
      const isPassed = (place - last) * (place - walkY) < 0;
      if (isUnder || (isPassed && Math.abs(walkY - last) < 200)) {
        // A moon that already glows stays at its peak.
        const age = time - (this.lit[index] ?? -Infinity);
        this.lit[index] = age < 900 ? time - 280 : time;
      }
      const age = time - (this.lit[index] ?? -Infinity);
      let frame = Math.floor(age / 70);
      if (frame > 4) {
        frame = 4 + Math.floor((age - 350) / 260);
      }
      if (still ? !isUnder : frame >= RUNE.frames) {
        continue;
      }
      const middleX = left + x;
      const middleY = top + y;
      const power = still ? 1 : 1 - Math.abs(frame - 4) / 5;
      for (const [radius, strength] of [
        [32, 0.12],
        [21, 0.16],
      ] as const) {
        context.fillStyle = `rgba(150, 214, 255, ${strength * power})`;
        disc(context, middleX, middleY, radius);
      }
      context.drawImage(
        sheet,
        RUNE.u + (still ? 4 : frame) * RUNE.size,
        RUNE.v,
        RUNE.size,
        RUNE.size,
        middleX - RUNE.size / 2,
        middleY - RUNE.size / 2,
        RUNE.size,
        RUNE.size
      );
    }
  }

  /** Stone owls with a lantern; the wizard passes in front or behind. */
  public static actors(sheet: Picture, view: View, time: number) {
    return POSTS.map(([x, y], index) => ({
      base: y,
      draw: (context: Context) => {
        const left = Math.round(x - view.x);
        const foot = Math.round(y - view.y);
        const frame = Math.floor(time / 165 + index * 2) % 4;
        for (const [radius, strength] of [
          [44, 0.05],
          [30, 0.08],
          [18, 0.12],
        ] as const) {
          context.fillStyle = `rgba(255, 206, 110, ${strength})`;
          disc(context, left, foot - 38, radius + (frame % 2));
        }
        context.drawImage(
          sheet,
          POST.u + frame * POST.w,
          POST.v,
          POST.w,
          POST.h,
          left - POST.w / 2,
          foot - POST.foot,
          POST.w,
          POST.h
        );
      },
    }));
  }
}
