import { dyes } from "./colour";
import { disc } from "./draw";
import type { View } from "./draw";
import type { Effects } from "./effects";
import { loadImage } from "./images";
import type { Picture } from "./images";
import { ACT_TIME, GLOW } from "./outfits";
import type { OutfitId } from "./outfits";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

const BIRD = 64;
const STAND = { w: 52, h: 34, top: 8 };
const BOTTLE = { w: 32, h: 34 };
/** Where an owl stands on each stand: as drawn on the left, yours right. */
const PLACES: [Point, Point] = [
  [356, 2622],
  [508, 2622],
];
const WARDROBE = { x: 372, y: 2508, w: 120, h: 124 };
/** The bottle tips, pours and goes; the dye reaches the owl in between. */
const POUR = { tip: 170, run: 320, end: 900 };
/** Colour a landing outfit throws up. */
const SPLASH: Record<OutfitId, string[]> = {
  hat: ["#ffd65a", "#fff6c8", "#5a78e0"],
  crown: ["#ff9fc0", "#fff1d6", "#8fc75a", "#ffd65a"],
  goggles: ["#aef2ff", "#ffffff", "#e2a544"],
  scarf: ["#d8434e", "#fff1d6"],
  cape: ["#d8344e", "#ffd65a", "#fff6c8"],
  lantern: ["#ffbe3e", "#ff8a3c", "#fff0a0"],
};

export interface Dressing {
  view: View;
  time: number;
  still: boolean;
  /** The approved owl as drawn. */
  owls: Picture;
  owl: number;
  feather: number | null;
  /** When the feathers changed last. */
  dyedAt: number;
  /** 0 before the road reaches the place, 1 when it stands. */
  arrived: number;
}

/** Two stands in the garden: the owl as drawn, and the visitor's own. */
export class Dresser {
  private art: { stands: Picture; wardrobe: Picture; bottles: Picture } | null =
    null;
  private isLoading = false;
  /** Feet of the visitor's owl. */
  public readonly spot = PLACES[1];

  public load() {
    if (this.isLoading) {
      return;
    }
    this.isLoading = true;
    const run = async () => {
      const [stands, wardrobe, bottles] = await Promise.all([
        loadImage("garden/stands"),
        loadImage("garden/wardrobe"),
        loadImage("bottles"),
      ]);
      this.art = { stands, wardrobe, bottles };
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The garden stays without its stands.
    run().catch(() => null);
  }

  public static isOutside({ y, height }: View) {
    return WARDROBE.y - 60 > y + height || PLACES[0][1] + 60 < y;
  }

  /** Share of the owl the running dye has covered, from the brows down. */
  public static soak(time: number, dyedAt: number) {
    return Math.min(1, Math.max(0, (time - dyedAt - POUR.run) / 420));
  }

  /** An outfit lands with a burst in its own colours. */
  public static land(
    effects: Effects,
    outfit: OutfitId,
    [x, y]: Point,
    time: number
  ) {
    effects.ring(x, y - 34, time, SPLASH[outfit][0] ?? "#ffffff", 42);
    effects.burst(x, y - 40, time, {
      count: 34,
      colours: SPLASH[outfit],
      speed: 74,
      lift: 40,
      pull: 120,
      life: 1100,
      size: 3,
      spread: [16, 6],
    });
  }

  /** Time an outfit falls before it touches the owl. */
  public static readonly landing = 300;

  public static isDressing(time: number, wornAt: number) {
    return time - wornAt < ACT_TIME;
  }

  public actors(dressing: Dressing) {
    const { art } = this;
    if (!art || dressing.arrived === 0) {
      return [];
    }
    const { view, arrived } = dressing;
    const lift = Math.round((1 - arrived) ** 2 * 90);
    const stand = (index: 0 | 1) => {
      const [x, y] = PLACES[index];
      return {
        base: y,
        draw: (context: Context) => {
          const left = Math.round(x - view.x) - STAND.w / 2;
          const top = Math.round(y - view.y) - STAND.top - lift;
          context.fillStyle = "rgba(28, 14, 26, 0.36)";
          context.fillRect(left + 4, top + STAND.h - 5, STAND.w, 5);
          context.fillRect(left + 10, top + STAND.h - 7, STAND.w, 9);
          context.drawImage(
            art.stands,
            index * 60,
            0,
            STAND.w,
            STAND.h,
            left,
            top,
            STAND.w,
            STAND.h
          );
          if (index === 0) {
            Dresser.drawOriginal(context, dressing, x, y - lift);
          }
        },
      };
    };
    return [
      {
        base: WARDROBE.y + WARDROBE.h,
        draw: (context: Context) => {
          const { x, y, w, h } = WARDROBE;
          const left = Math.round(x - view.x);
          const top = Math.round(y - view.y);
          context.fillStyle = "rgba(28, 14, 26, 0.34)";
          context.fillRect(left + 12, top + h - 5, w, 6);
          context.fillRect(left + 24, top + h - 8, w - 4, 12);
          context.drawImage(art.wardrobe, left, top - lift);
        },
      },
      stand(0),
      stand(1),
      {
        base: PLACES[1][1] + 140,
        draw: (context: Context) => {
          Dresser.drawPour(context, art.bottles, dressing);
        },
      },
    ];
  }

  /** The owl nobody has touched, breathing next to the changed one. */
  private static drawOriginal(
    context: Context,
    { view, time, still, owls, owl }: Dressing,
    x: number,
    y: number
  ) {
    const frame = still ? 0 : Math.floor(time / 240 + 1.5) % 4;
    context.drawImage(
      owls,
      frame * BIRD,
      owl * 2 * BIRD,
      BIRD,
      BIRD,
      Math.round(x - view.x) - 32,
      Math.round(y - view.y) - 62,
      BIRD,
      BIRD
    );
  }

  /** The bottle of the picked dye tips over the owl's head. */
  private static drawPour(
    context: Context,
    bottles: Picture,
    { view, time, still, feather, dyedAt }: Dressing
  ) {
    const past = time - dyedAt;
    if (still || past < 0 || past > POUR.end) {
      return;
    }
    const index = dyes.findIndex(({ hue }) => hue === feather);
    const x = Math.round(PLACES[1][0] - view.x);
    const y = Math.round(PLACES[1][1] - view.y) - 78;
    const isTipped = past > POUR.tip && past < POUR.end - 140;
    if (isTipped) {
      const length = Math.min(34, Math.round((past - POUR.tip) / 5));
      const thin = past > POUR.end - 330 ? 2 : 6;
      context.fillStyle = "#14101e";
      context.fillRect(x - thin / 2 - 1, y, thin + 2, length);
      context.fillStyle = dyes[index]?.ink ?? "#ffffff";
      context.fillRect(x - thin / 2, y, thin, length);
      context.fillStyle = "#ffffff";
      context.fillRect(x - thin / 2, y, 1, length);
      for (let drop = 0; drop < 7; drop += 1) {
        const t = ((past / 420 + drop / 7) % 1) * 1.2;
        const reach = (drop - 3) * 9;
        context.fillStyle = dyes[index]?.ink ?? "#ffffff";
        context.fillRect(
          Math.round(x + reach * t),
          Math.round(y + 32 - 26 * t + 52 * t * t),
          3,
          3
        );
      }
    }
    context.save();
    // Quarter turns only, so the glass keeps its pixels.
    context.translate(x + (isTipped ? 17 : 24), y - (isTipped ? 4 : 14));
    if (isTipped) {
      context.rotate(-Math.PI / 2);
    }
    context.drawImage(
      bottles,
      index * BOTTLE.w,
      0,
      BOTTLE.w,
      BOTTLE.h,
      -BOTTLE.w / 2,
      -BOTTLE.h / 2,
      BOTTLE.w,
      BOTTLE.h
    );
    context.restore();
  }
}

/** Warm steps of light round a lantern, brighter in the dark. */
export function drawGlow(
  context: Context,
  x: number,
  y: number,
  time: number,
  power: number
) {
  const flicker = Math.sin(time / 190) > 0.4 ? 2 : 0;
  for (const [radius, strength] of GLOW) {
    context.fillStyle = `rgba(255, 178, 74, ${strength * power})`;
    disc(context, x, y, radius + flicker);
  }
}
