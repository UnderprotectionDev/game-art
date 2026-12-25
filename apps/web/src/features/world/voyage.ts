import { drawAir } from "./ambient";
import type { Look, Play } from "./choices";
import { disc, noise } from "./draw";
import type { View } from "./draw";
import { Effects } from "./effects";
import { Festival } from "./festival";
import { layoutOf, under } from "./festival-course";
import { Programme } from "./festival-programme";
import { loadImage } from "./images";
import type { Picture } from "./images";
import { drawDressed, trail } from "./outfits";
import { BIRD } from "./owl-clips";
import { placeOwl, skyPlace } from "./owl-flight";
import type { OwlNow } from "./owl-flight";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

const SHEETS = ["sky", "far", "mid", "near", "flyers"] as const;
type Art = Record<(typeof SHEETS)[number], Picture>;

interface Cut {
  u: number;
  v: number;
  w: number;
  h: number;
}

/** Pieces of `flyers.webp`. */
const CLOUDS: Cut[] = [
  { u: 0, v: 0, w: 220, h: 70 },
  { u: 0, v: 74, w: 110, h: 40 },
  { u: 224, v: 0, w: 160, h: 54 },
  { u: 114, v: 74, w: 80, h: 30 },
];
const FLOCK = { u: 0, v: 114 };
const WEDGE: Point[] = [
  [0, 0],
  [-34, -16],
  [-36, 17],
  [-68, -30],
  [-72, 32],
];
const RIDERS = { u: 0, v: 218 };
const RIDER = 96;
/** The lands below, each up to a share of the way. */
const LANDS = [
  { zone: "court", air: "court", until: 0.27 },
  { zone: "snow", air: "snow", until: 0.52 },
  { zone: "sands", air: "sands", until: 0.76 },
  { zone: "marsh", air: "marsh", until: 2 },
] as const;

export const landAt = (progress: number) =>
  LANDS.find(({ until }) => progress < until) ?? LANDS[3];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;
const wrap = (value: number, size: number) => ((value % size) + size) % size;

/** What the map knows when it hands the owl over to the sky. */
export interface Leg {
  /** 0 map, 1 nothing but sky. */
  amount: number;
  /** Share of the way over the four lands. */
  progress: number;
  /** The owl on the map, in screen pixels. */
  from: Point;
  pointer: Point | null;
  play: Play;
  look: Look;
  /** What the owl does; see `owl-flight.ts`. */
  now: OwlNow;
  owls: Picture;
}

/** The world from the side: a flight over four lands, drawn by the scroll. */
export class Voyage {
  private art: Art | null = null;
  private isLoading = false;
  private readonly effects = new Effects();
  private readonly festival = new Festival();
  private readonly programme = new Programme();
  private steer = 0;
  private sway = 0;
  private last = 0;
  private ran = 0;
  private spot: Point = [0, 0];
  /** The front of the broom. */
  private perch: Point = [0, 0];
  private rider: Point = [0, 0];
  private isAshore = false;

  public get isReady() {
    return this.art !== null;
  }

  public load() {
    if (this.isLoading) {
      return;
    }
    this.isLoading = true;
    this.festival.load();
    const run = async () => {
      const sheets = await Promise.all(
        SHEETS.map(async (name) => await loadImage(`voyage/${name}`))
      );
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One image per name, in the same order.
      this.art = Object.fromEntries(
        SHEETS.map((name, index) => [name, sheets[index]])
      ) as Art;
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The owl stays over the court.
    run().catch(() => null);
  }

  /**
   * Whatever is touched in the sky answers. A click on nothing leaves stars,
   * and is the owl's to answer: then this is false.
   */
  public cheer(x: number, y: number, time: number) {
    if (this.festival.poke([x, y])) {
      return true;
    }
    this.effects.ring(x, y, time, "#fff6c8", 40);
    this.effects.burst(x, y, time, {
      count: 26,
      colours: ["#ffffff", "#ffe08a", "#ff9fc0", "#8fe4ff"],
      speed: 90,
      lift: 40,
    });
    return false;
  }

  public draw(
    context: Context,
    { width, height }: View,
    leg: Leg,
    time: number,
    still: boolean
  ) {
    if (!this.art || leg.amount === 0) {
      return;
    }
    const past = Math.min(100, Math.max(0, time - this.last));
    this.last = time;
    this.ran += (past / 1000) * (0.4 + leg.play.speed / 14);
    const { home } = skyPlace(width, height);
    const reach = leg.pointer
      ? clamp((leg.pointer[1] / height - 0.12) / 0.6) - 0.5
      : 0;
    this.steer = still
      ? 0
      : mix(this.steer, reach * height * 0.2, 1 - Math.exp(-past / 420));
    this.sway = still
      ? leg.progress
      : mix(this.sway, leg.progress, 1 - Math.exp(-past / 300));
    const spot: Point = [home[0], home[1] + this.steer];
    const middle: Point = [
      mix(leg.from[0], spot[0], leg.amount),
      mix(leg.from[1], spot[1], leg.amount),
    ];
    this.spot = middle;
    const radius = leg.amount ** 1.7 * Math.hypot(width, height) * 1.02;
    const isOpen = leg.amount < 1;
    context.save();
    if (isOpen) {
      context.beginPath();
      for (let row = -Math.floor(radius); row < radius; row += 4) {
        const half = Math.round(Math.sqrt(radius ** 2 - row ** 2) / 4) * 4;
        context.rect(
          Math.round(middle[0]) - half,
          Math.round(middle[1]) + row,
          half * 2,
          4
        );
      }
      context.clip();
    }
    this.gather(width, height, leg, { past, time, still });
    this.drawLands(context, width, height, leg, still ? 0 : time);
    context.restore();
    if (isOpen) {
      Voyage.drawRim(context, middle, radius, still ? 0 : time);
    }
    const isShown = leg.amount > 0.9;
    if (isShown) {
      this.festival.drawBehindOwl(context);
    }
    this.drawRider(context, leg, still ? 0 : time);
    this.drawOwl(context, leg, still ? 0 : time);
    if (isShown) {
      this.festival.drawBeforeOwl(context);
    }
    if (leg.amount > 0.9 && !still) {
      const { air } = landAt(leg.progress);
      const drift = { width, height, x: this.ran * 90, y: 0 };
      drawAir(context, air, 0.8, drift, time);
      Voyage.drawWind(context, width, height, this.ran);
      this.effects.draw(context, { x: 0, y: 0, width, height }, time);
    }
  }

  /** Moves the wizard and the festival on before anything is drawn. */
  private gather(
    width: number,
    height: number,
    leg: Leg,
    { past, time, still }: { past: number; time: number; still: boolean }
  ) {
    const { amount, now, play, progress, pointer } = leg;
    if (amount === 1 && !still) {
      this.programme.run(time);
    } else if (amount < 0.5) {
      this.programme.stop();
    }
    const isNarrow = width < 300;
    const eased = 1 - (1 - clamp((amount - 0.55) / 0.45)) ** 3;
    this.rider = [
      mix(-90, width * (isNarrow ? 0.02 : 0.27), eased),
      height * (isNarrow ? 0.46 : 0.44) +
        this.steer * 0.55 +
        Math.sin(still ? 0 : time / 620) * 6,
    ];
    const { room } = skyPlace(width, height);
    const far = { x: now.x * amount, y: now.y * amount };
    this.festival.update(
      {
        at: placeOwl({ ...now, ...far }, this.spot, this.perch),
        home: this.spot,
        leap: [this.spot[0] + room.right, this.spot[1] - Math.min(30, room.up)],
        radius: Math.min(38, room.up / 2),
        picked: play.clip,
        clip: now.clip,
        frame: now.frame,
        isHeld: play.frame !== null,
      },
      {
        width,
        height,
        progress,
        time,
        past,
        still,
        pointer,
        effects: this.effects,
      }
    );
    const island = this.festival.perch;
    // It changes its seat in the air only, never while it sits.
    if (now.perch < 0.03 || still) {
      this.isAshore = island !== null;
    }
    this.perch =
      this.isAshore && island
        ? island
        : [this.rider[0] + 86, this.rider[1] + 1];
  }

  /** The map opens like a hole in the clouds. */
  private static drawRim(
    context: Context,
    [x, y]: Point,
    radius: number,
    time: number
  ) {
    const count = Math.max(18, Math.round(radius / 2));
    for (const [colour, grow, shift] of [
      ["#e9b7a6", 3, 3],
      ["#fff8ec", 0, 0],
    ] as const) {
      context.fillStyle = colour;
      for (let index = 0; index < count; index += 1) {
        const angle = (index / count) * Math.PI * 2 + time / 9000;
        const size =
          (6 + noise(index, 8) ** 2 * 22) * clamp(radius / 60) +
          grow +
          Math.sin(time / 300 + index) * 1.5;
        disc(
          context,
          x + Math.cos(angle) * radius,
          y + Math.sin(angle) * radius + shift,
          size
        );
      }
    }
  }

  private drawLands(
    context: Context,
    width: number,
    height: number,
    leg: Leg,
    time: number
  ) {
    const { art } = this;
    if (!art) {
      return;
    }
    const { progress } = leg;
    // The panel covers the foot of a wide screen, so the ground stands higher.
    // A low screen gives up some of the land to keep a sky to fly in.
    const sunk = Math.min(90, Math.max(0, 400 - height) * 0.9);
    const ground = height - (width < 300 ? 150 : 26 - sunk);
    const strip = (image: Picture, bottom: number) => {
      const left = Math.round(progress * Math.max(0, image.width - width));
      const top = Math.round(bottom - image.height);
      const across = Math.min(width, image.width);
      context.drawImage(
        image,
        left,
        0,
        across,
        image.height,
        0,
        top,
        width,
        image.height
      );
      if (bottom < height) {
        context.drawImage(
          image,
          left,
          image.height - 1,
          across,
          1,
          0,
          Math.round(bottom),
          width,
          height - bottom + 1
        );
      }
    };
    const skyBottom = ground + 50;
    // A window taller than the picture sees its top again, upside down.
    const missing = Math.ceil(skyBottom - art.sky.height);
    if (missing > 0) {
      context.save();
      context.translate(0, missing * 2);
      context.scale(1, -1);
      strip(art.sky, missing + art.sky.height);
      context.restore();
    }
    strip(art.sky, skyBottom);
    this.drawClouds(context, width, 0, time);
    this.festival.drawFar(context);
    strip(art.far, ground - 34);
    this.festival.drawDragon(context);
    this.drawClouds(context, width, 1, time);
    this.festival.drawLights(context);
    strip(art.mid, ground);
    this.drawFlyers(context, width, height, time);
    this.festival.drawNear(context);
    strip(art.near, width < 300 ? ground + 40 : height);
  }

  private stamp(context: Context, { u, v, w, h }: Cut, x: number, y: number) {
    if (this.art) {
      context.drawImage(
        this.art.flyers,
        u,
        v,
        w,
        h,
        Math.round(x),
        Math.round(y),
        w,
        h
      );
    }
  }

  private drawClouds(
    context: Context,
    width: number,
    layer: number,
    time: number
  ) {
    const count = layer === 0 ? 4 : 3;
    for (let index = 0; index < count; index += 1) {
      const cut = CLOUDS[(index + layer * 2) % CLOUDS.length];
      if (cut === undefined) {
        continue;
      }
      const span = width + 460;
      const pace = layer === 0 ? 9 : 26;
      const start = (index / count + noise(index, layer + 60) * 0.2) * span;
      const x =
        wrap(
          start - (time === 0 ? 0 : this.ran) * pace - this.sway * 600,
          span
        ) - 230;
      const y = 26 + noise(index, layer + 70) * 84 + layer * 34;
      this.stamp(context, cut, x, y);
    }
  }

  private drawFlyers(
    context: Context,
    width: number,
    height: number,
    time: number
  ) {
    if (!this.art) {
      return;
    }
    const layout = layoutOf(width, height);
    // Geese in a wedge high up, bluebirds low over the land, with long gaps.
    const lead = wrap(time / 24 + 300 - this.sway * 260, width * 2 + 420) - 110;
    // A very low sky is full with the dragon alone.
    const wedge = height < 260 ? [] : WEDGE;
    for (const [index, [dx, dy]] of wedge.entries()) {
      const frame = Math.floor(time / 95 + index * 1.7) % 6;
      const x = lead + dx;
      const high = under(layout, x, [30, 26], 34) + dy * 0.7;
      this.stamp(
        context,
        { u: FLOCK.u + frame * 40, v: FLOCK.v, w: 40, h: 32 },
        x - 20,
        high - 16 + Math.sin(time / 600 + index) * 3
      );
    }
    for (let index = 0; index < 4; index += 1) {
      const frame = Math.floor(time / 70 + index * 2) % 6;
      this.stamp(
        context,
        { u: FLOCK.u + frame * 40, v: FLOCK.v + 32, w: 40, h: 32 },
        wrap(time / 17 + index * 57, width * 4 + 300) - 90,
        layout.lane -
          62 +
          noise(index, 90) * 40 +
          Math.sin(time / 240 + index) * 6
      );
    }
  }

  /** The wizard is late, and hurries after his own owl. */
  private drawRider(context: Context, leg: Leg, time: number) {
    if (leg.amount <= 0.55) {
      return;
    }
    const [x, y] = this.rider;
    const lean = this.steer * 0.55;
    let frame = Math.floor(time / 120) % 4;
    if (lean > 16) {
      frame = 4 + (Math.floor(time / 160) % 2);
    } else if (lean < -16) {
      frame = 6 + (Math.floor(time / 160) % 2);
    }
    this.stamp(
      context,
      { u: RIDERS.u + frame * RIDER, v: RIDERS.v, w: RIDER, h: RIDER },
      x,
      y - 48
    );
  }

  private drawOwl(context: Context, leg: Leg, time: number) {
    const { look, now, owls, amount } = leg;
    // On the way in, the map still has a part in where it is.
    const share = {
      ...now,
      x: now.x * amount,
      y: now.y * amount,
      perch: now.perch * amount,
    };
    const [x, y] = placeOwl(share, this.spot, this.perch);
    const { owl, outfit } = look;
    const { clip, frame } = now;
    const left = Math.round(x) - BIRD / 2;
    const top = Math.round(y) - BIRD / 2;
    const dressed = { owl, clip, frame, outfit, clock: time };
    drawDressed(context, owls, dressed, left, top);
    if (time > 0 && amount === 1) {
      trail(this.effects, outfit, [x, y - 8], time);
    }
  }

  private static drawWind(
    context: Context,
    width: number,
    height: number,
    ran: number
  ) {
    for (let index = 0; index < 9; index += 1) {
      const pace = 260 + noise(index, 80) * 240;
      const x = width - wrap(ran * pace + noise(index, 81) * 900, width + 260);
      const y = Math.round(noise(index, 82) * height * 0.62) + 20;
      context.fillStyle = "rgba(255, 255, 255, 0.4)";
      context.fillRect(
        Math.round(x),
        y,
        22 + Math.round(noise(index, 83) * 34),
        1
      );
    }
  }
}
