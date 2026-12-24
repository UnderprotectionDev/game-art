import type { View } from "./draw";
import { loadImage } from "./images";
import type { Picture } from "./images";

export interface Stage {
  back: CanvasRenderingContext2D;
  front: CanvasRenderingContext2D;
  view: View;
  /** 0 map, 1 the sky harbour alone. */
  amount: number;
  time: number;
  still: boolean;
  hover: readonly [number, number] | null;
  /** Deliveries so far; every new one makes the fleet hurry. */
  sent: number;
}

/** A cut of a sheet. */
interface Box {
  u: number;
  v: number;
  w: number;
  h: number;
}
/** One load, with the tight box of its art inside the cell. */
interface Load {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
/** A load with its place on the screen, for the tag. */
interface Held {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
/** A ship in two layers; its loads stand between them. */
interface Craft {
  back: Box;
  front: Box;
  frames: number;
  /** Milliseconds per frame. */
  pace: number;
  deck: number;
  slots: readonly number[];
  /** Height that flies through the middle of the gate. */
  middle: number;
}
interface Sailing {
  craft: Craft;
  /** Rows of `LOADS`, one for each slot. */
  loads: number[];
  /** Left edge, from the tail of the fleet. */
  x: number;
  isHigh: boolean;
}
interface Fleet {
  ships: Sailing[];
  length: number;
}
interface Layout {
  isWide: boolean;
  horizon: number;
  gateX: number;
  gateY: number;
  /** Where the sky starts; its top is dark enough for the title. */
  skyY: number;
  /** Heights of the two lanes before they turn to the gate. */
  high: number;
  low: number;
}
interface Art {
  dusk: Picture;
  harbour: Picture;
  cargo: Picture;
  /** The light of the gate again, thin at its left: ships dissolve in it. */
  veil: Picture;
}

/** Cuts of `dusk.webp`; every strip repeats sideways. */
const SKY: Box = { u: 0, v: 0, w: 768, h: 400 };
const FAR: Box = { u: 0, v: 400, w: 768, h: 190 };
const MID: Box = { u: 0, v: 590, w: 768, h: 120 };
const NEAR: Box = { u: 0, v: 710, w: 768, h: 96 };
/** Cuts of `harbour.webp`. */
const PORTAL = { u: 0, v: 452, w: 180, h: 250, frames: 6 };
const GATE_BACK: Box = { u: 1080, v: 452, w: 180, h: 250 };
const GATE_FRONT: Box = { u: 1260, v: 452, w: 180, h: 250 };
const VILLAGE: Box = { u: 0, v: 1644, w: 200, h: 210 };
const WINDMILL = { u: 200, v: 1644, w: 120, h: 110, frames: 4, pace: 170 };
const LANTERN: Box = { u: 680, v: 1644, w: 64, h: 60 };
const RUIN: Box = { u: 750, v: 1644, w: 90, h: 90 };
const MOON: Box = { u: 1610, v: 542, w: 96, h: 96 };
/** Middle of the light in the gate; ships end there. */
const MOUTH = { x: 84, y: 112 };

const GALLEON: Craft = {
  back: { u: 0, v: 0, w: 230, h: 172 },
  front: { u: 920, v: 0, w: 230, h: 172 },
  frames: 4,
  pace: 100,
  deck: 133,
  slots: [79, 152],
  middle: 88,
};
const WHALE: Craft = {
  back: { u: 0, v: 172, w: 220, h: 140 },
  front: { u: 0, v: 312, w: 220, h: 140 },
  frames: 8,
  pace: 180,
  deck: 37,
  slots: [115],
  middle: 52,
};
const BALLOON: Craft = {
  back: { u: 0, v: 702, w: 94, h: 162 },
  front: { u: 376, v: 702, w: 94, h: 162 },
  frames: 4,
  pace: 140,
  deck: 146,
  slots: [46],
  middle: 82,
};
const SKIFF: Craft = {
  back: { u: 752, v: 702, w: 122, h: 84 },
  front: { u: 1240, v: 702, w: 122, h: 84 },
  frames: 4,
  pace: 90,
  deck: 60,
  slots: [81],
  middle: 42,
};

const TURTLE: Craft = {
  back: { u: 0, v: 1144, w: 200, h: 130 },
  front: { u: 0, v: 1274, w: 200, h: 130 },
  frames: 8,
  pace: 160,
  deck: 44,
  slots: [91],
  middle: 60,
};
const CRANE: Craft = {
  back: { u: 0, v: 1404, w: 170, h: 120 },
  front: { u: 0, v: 1524, w: 170, h: 120 },
  frames: 6,
  pace: 150,
  deck: 65,
  slots: [90],
  middle: 66,
};

/** Cells of `cargo.webp`: a row per load, four frames each. */
const CARGO = { w: 64, h: 60, foot: 58, frames: 4, pace: 190 };
const LOADS: Load[] = [
  { name: "Sleeping dragonet", x: 4, y: 10, w: 56, h: 48 },
  { name: "Mimic chest", x: 6, y: 5, w: 52, h: 53 },
  { name: "Storm in a bottle", x: 10, y: 4, w: 44, h: 54 },
  { name: "Clockwork fox", x: 2, y: 8, w: 56, h: 50 },
  { name: "Mushroom cottage", x: 8, y: 3, w: 48, h: 55 },
  { name: "Phoenix chick", x: 13, y: 5, w: 49, h: 53 },
  { name: "Frozen sword", x: 10, y: 3, w: 44, h: 55 },
  { name: "Moon tree", x: 7, y: 5, w: 54, h: 53 },
  { name: "Star telescope", x: 7, y: 3, w: 54, h: 55 },
  { name: "Knight’s armour", x: 9, y: 4, w: 46, h: 54 },
  { name: "Bard cat", x: 3, y: 6, w: 57, h: 52 },
  { name: "Sea-glass lantern", x: 10, y: 3, w: 44, h: 55 },
];

const SPEED = 46;
/** How long a delivery keeps the fleet in a hurry. */
const RUSH = 1500;
const SPARKS = ["#d8fff0", "#5cf0d8", "#fff0a0"];
/** Low ships and high ships take turns, half a step apart. */
const STEP = 300;
const LOW_LANE = [GALLEON, TURTLE, GALLEON, WHALE, TURTLE];
const HIGH_LANE = [BALLOON, CRANE, SKIFF, BALLOON, CRANE];
/** A phone has room for one lane of the smaller ones. */
const NARROW_STEP = 212;
const NARROW_LANE = [CRANE, WHALE, SKIFF, TURTLE];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const smooth = (t: number) => t * t * (3 - 2 * t);
const wrap = (value: number, size: number) => ((value % size) + size) % size;

function wideFleet(): Fleet {
  let next = 0;
  const load = (craft: Craft) =>
    craft.slots.map(() => {
      next += 1;
      return (next - 1) % LOADS.length;
    });
  const ships = LOW_LANE.flatMap((craft, index): Sailing[] => {
    const high = HIGH_LANE[index] ?? SKIFF;
    const x = index * STEP;
    return [
      // The high one is drawn first: it flies further away.
      { craft: high, loads: load(high), x: x + STEP * 0.6, isHigh: true },
      { craft, loads: load(craft), x, isHigh: false },
    ];
  });
  return { ships, length: LOW_LANE.length * STEP };
}

function narrowFleet(): Fleet {
  const ships = LOADS.map((_, index) => ({
    craft: NARROW_LANE[index % NARROW_LANE.length] ?? SKIFF,
    loads: [index],
    x: index * NARROW_STEP,
    isHigh: false,
  }));
  return { ships, length: LOADS.length * NARROW_STEP };
}

function plan({ width, height }: View): Layout {
  if (width <= 300) {
    // Between the title and the panel, with the gate half off the edge.
    const middle = Math.round(height * 0.3);
    const lane = Math.round(height * 0.385);
    return {
      isWide: false,
      horizon: Math.round(height * 0.44),
      gateX: width - 112,
      gateY: middle - MOUTH.y,
      skyY: -90,
      high: lane,
      low: lane,
    };
  }
  const horizon = Math.round(height * 0.72);
  // Clear of the page header, and left of the mini map.
  const gateY = Math.max(20, horizon - 213);
  const middle = gateY + MOUTH.y;
  return {
    isWide: true,
    horizon,
    gateX: width - 212,
    gateY,
    skyY: Math.max(-140, horizon - 340),
    high: Math.max(76, middle - 66),
    low: Math.min(height - 84, middle + 40),
  };
}

function put(
  context: CanvasRenderingContext2D,
  image: Picture,
  { u, v, w, h }: Box,
  x: number,
  y: number,
  frame = 0
) {
  const left = Math.round(x);
  const top = Math.round(y);
  context.drawImage(image, u + frame * w, v, w, h, left, top, w, h);
}

/** Repeats a strip across the screen. */
function tile(
  context: CanvasRenderingContext2D,
  image: Picture,
  strip: Box,
  width: number,
  y: number,
  shift: number
) {
  for (let x = -wrap(Math.round(shift), strip.w); x < width; x += strip.w) {
    put(context, image, strip, x, y);
  }
}

/** Threshold of each pixel in a block of four by four. */
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Columns over which a ship turns into light. */
const MELT = 38;

/** Cuts the light of the gate into a dither that closes at its middle. */
function veilOf(harbour: Picture) {
  const canvas = document.createElement("canvas");
  canvas.width = PORTAL.w * PORTAL.frames;
  canvas.height = PORTAL.h;
  const context = canvas.getContext("2d");
  if (!context) {
    return canvas;
  }
  const { u, v } = PORTAL;
  const { width, height } = canvas;
  context.drawImage(harbour, u, v, width, height, 0, 0, width, height);
  for (let frame = 0; frame < PORTAL.frames; frame += 1) {
    const left = frame * PORTAL.w;
    context.clearRect(left, 0, MOUTH.x - MELT, height);
    for (let x = MOUTH.x - MELT; x < MOUTH.x; x += 1) {
      const share = (x - MOUTH.x + MELT) / MELT;
      for (let y = 0; y < height; y += 1) {
        const step = DITHER[(y % 4) * 4 + (x % 4)] ?? 0;
        if (share * 17 <= step) {
          context.clearRect(left + x, y, 1, 1);
        }
      }
    }
  }
  return canvas;
}

/** Finished art sails from the sky harbour through a gate of light. */
export class Showcase {
  private art: Art | null = null;
  private readonly wide = wideFleet();
  private readonly narrow = narrowFleet();
  /** Art pixels the fleet has sailed. */
  private sailed = 0;
  private pace = 1;
  private last = 0;
  private sent = 0;
  private sentAt = -1e6;

  /** Fetches the scenery while the visitor is still far up the road. */
  public load() {
    const fetchAll = async () => {
      const [dusk, harbour, cargo] = await Promise.all([
        loadImage("dusk"),
        loadImage("harbour"),
        loadImage("cargo"),
      ]);
      this.art = { dusk, harbour, cargo, veil: veilOf(harbour) };
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The sky stays empty.
    fetchAll().catch(() => null);
  }

  /** Draws the harbour and answers with the load under the pointer. */
  public draw(stage: Stage): Held | null {
    const { back, front, view, amount, time, still, sent } = stage;
    const past = Math.min(60, Math.max(0, time - this.last)) / 1000;
    this.last = time;
    if (sent !== this.sent) {
      this.sent = sent;
      this.sentAt = time;
    }
    const layout = plan(view);
    const clock = still ? 0 : time;
    // The sky opens first; then the gate rises and the ships come in.
    this.drawSky(back, view, layout, clamp(amount * 2), clock);
    const open = easeOut(clamp(amount * 2 - 1));
    const { art } = this;
    if (open === 0 || !art) {
      return null;
    }
    const rush = still ? 0 : clamp(1 - (time - this.sentAt) / RUSH);
    const gate = {
      x: layout.gateX,
      y: layout.gateY + Math.round((1 - open) * 140 + Math.sin(clock / 1500)),
    };
    front.globalAlpha = open;
    put(front, art.harbour, GATE_BACK, gate.x, gate.y);
    const turn = Math.floor(clock / (rush > 0 ? 60 : 125)) % PORTAL.frames;
    put(front, art.harbour, PORTAL, gate.x, gate.y, turn);
    const held = this.drawFleet(stage, art, layout, open);
    put(front, art.veil, { ...PORTAL, v: 0 }, gate.x, gate.y, turn);
    put(front, art.harbour, GATE_FRONT, gate.x, gate.y);
    if (rush > 0) {
      Showcase.drawBurst(front, gate, 1 - rush);
    }
    const sea = view.height - 64 + Math.round((1 - open) * 70);
    tile(front, art.dusk, NEAR, view.width, sea, clock / 110);
    front.globalAlpha = 1;
    // The fleet slows down while someone looks at what it carries.
    this.pace += ((held ? 0.12 : 1) - this.pace) * Math.min(1, past * 5);
    if (!still) {
      this.sailed += SPEED * (this.pace + rush * 2) * past;
    }
    return held;
  }

  private drawSky(
    context: CanvasRenderingContext2D,
    view: View,
    { isWide, horizon, gateX, skyY }: Layout,
    open: number,
    time: number
  ) {
    const { width, height } = view;
    context.globalAlpha = open;
    context.fillStyle = "#0e0b44";
    context.fillRect(0, 0, width, height);
    const { art } = this;
    if (art) {
      const { dusk, harbour } = art;
      const float = (phase: number) => Math.sin(time / 1700 + phase) * 1.6;
      tile(context, dusk, SKY, width, skyY, 0);
      const moonX = isWide ? Math.min(gateX - 90, width * 0.46) : width * 0.42;
      put(context, harbour, MOON, moonX, isWide ? 22 : 18);
      tile(context, dusk, FAR, width, horizon - 106, time / 700);
      if (isWide) {
        const mill = horizon - 160 + float(0);
        // A low screen has the title in that place.
        if (mill > 96) {
          const turn = Math.floor(time / WINDMILL.pace) % WINDMILL.frames;
          put(context, harbour, WINDMILL, width * 0.03, mill, turn);
        }
        // Only a wide sky has a free place for the ruin.
        if (width > 520) {
          const ruin = horizon - 118 + float(3);
          put(context, harbour, RUIN, gateX - 128, ruin);
        }
        put(context, harbour, LANTERN, gateX - 62, horizon - 44 + float(2));
      }
      tile(context, dusk, MID, width, horizon - 23, time / 260);
      const below = horizon - 23 + MID.h;
      context.fillStyle = "#5a3395";
      context.fillRect(0, below, width, Math.max(0, height - below));
      if (isWide) {
        const isle = horizon - 116 + float(4);
        put(context, harbour, VILLAGE, width * 0.27, isle);
      }
    }
    context.globalAlpha = 1;
  }

  private drawFleet(stage: Stage, art: Art, layout: Layout, open: number) {
    const { front, view, time, still } = stage;
    const { ships, length } = layout.isWide ? this.wide : this.narrow;
    const mouthX = layout.gateX + MOUTH.x;
    const mouthY = layout.gateY + MOUTH.y;
    const slide = Math.round((1 - open) * view.width);
    const start = wrap(this.sailed + view.width * 0.52, length) - length;
    let held: Held | null = null;
    front.save();
    front.beginPath();
    front.rect(0, 0, mouthX, view.height);
    front.clip();
    for (const isHigh of [true, false]) {
      for (let lap = start; lap < mouthX; lap += length) {
        for (const [index, ship] of ships.entries()) {
          const { craft } = ship;
          const x = Math.round(lap + ship.x) - slide;
          if (ship.isHigh !== isHigh || x > mouthX || x < -craft.back.w - 8) {
            continue;
          }
          // Every ship leaves its lane and lines up with the gate.
          const nose = x + craft.back.w;
          const turn = smooth(clamp((nose - mouthX + 200) / 200));
          // High ones pass under the title before they climb.
          const climb = smooth(clamp((nose - 230) / 170));
          const lane = isHigh ? layout.high + 62 * (1 - climb) : layout.low;
          const bob = still ? 0 : Math.sin(time / 900 + index * 1.9) * 3;
          // On a phone the decks line up, so the loads clear the title.
          const y = Math.round(
            layout.isWide
              ? lane + (mouthY - lane) * turn + bob * (1 - turn) - craft.middle
              : lane + bob - craft.deck
          );
          const found = this.drawShip(stage, art, ship, x, y);
          if (
            found !== null &&
            open === 1 &&
            found.x > 0 &&
            found.x + found.w < mouthX
          ) {
            held = found;
          }
          if (!still && nose > mouthX) {
            Showcase.drawSparks(front, mouthX, y + craft.middle, time);
          }
        }
      }
    }
    front.restore();
    return held;
  }

  private drawShip(
    { front, time, still, hover }: Stage,
    { harbour, cargo }: Art,
    { craft, loads }: Sailing,
    x: number,
    y: number
  ) {
    const frame = still ? 0 : Math.floor(time / craft.pace) % craft.frames;
    let held: Held | null = null;
    put(front, harbour, craft.back, x, y, frame);
    for (const [slot, row] of loads.entries()) {
      const load = LOADS[row];
      const middle = craft.slots[slot];
      if (load === undefined || middle === undefined) {
        continue;
      }
      const left = x + middle - CARGO.w / 2;
      const top = y + craft.deck - CARGO.foot;
      const isUnder =
        hover !== null &&
        hover[0] >= x + middle - 34 &&
        hover[0] < x + middle + 34 &&
        hover[1] >= top - 6 &&
        hover[1] < y + craft.deck + 24;
      // A delivery makes the loads hop, one ship after another.
      const wave = (time - this.sentAt - left * 1.1) / 460;
      const hop =
        wave > 0 && wave < 1 && !still ? Math.sin(wave * Math.PI) * 5 : 0;
      const lift = Math.round(hop) + (isUnder ? 3 : 0);
      const cell = { u: 0, v: row * CARGO.h, w: CARGO.w, h: CARGO.h };
      const pose = still
        ? 0
        : Math.floor(time / CARGO.pace + row) % CARGO.frames;
      put(front, cargo, cell, left, top - lift, pose);
      if (isUnder) {
        held = {
          name: load.name,
          x: left + load.x,
          y: top + load.y - lift,
          w: load.w,
          h: load.h,
        };
      }
    }
    put(front, harbour, craft.front, x, y, frame);
    return held;
  }

  /** Light flies off where a ship melts into the gate. */
  private static drawSparks(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number
  ) {
    for (let spark = 0; spark < 16; spark += 1) {
      const age = (time / 900 + spark * 0.37) % 1;
      const size = age < 0.5 ? 2 : 1;
      context.fillStyle = SPARKS[spark % SPARKS.length] ?? "#d8fff0";
      context.fillRect(
        Math.round(x - 2 - age * (12 + (spark % 5) * 7)),
        Math.round(y + ((spark * 29) % 120) - 60 - age * 10),
        size,
        size
      );
    }
  }

  /** A delivery makes the gate throw a ring of stars. */
  private static drawBurst(
    context: CanvasRenderingContext2D,
    gate: { x: number; y: number },
    age: number
  ) {
    const reach = easeOut(age);
    const size = age < 0.35 ? 3 : 2;
    if (age > 0.8) {
      return;
    }
    for (let star = 0; star < 44; star += 1) {
      const angle = (star / 44) * Math.PI * 2;
      const wide = 60 + reach * (70 + (star % 4) * 14);
      const x = Math.round(gate.x + MOUTH.x + Math.cos(angle) * wide);
      const y = Math.round(
        gate.y + MOUTH.y + Math.sin(angle) * (wide + 34) + reach * 8
      );
      context.fillStyle = SPARKS[star % SPARKS.length] ?? "#d8fff0";
      context.fillRect(x - size, y, size * 2 + 1, 1);
      context.fillRect(x, y - size, 1, size * 2 + 1);
    }
  }
}
