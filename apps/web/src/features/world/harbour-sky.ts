import type { View } from "./draw";
import { drawBurst, loop, put, putFlipped, tile, wrap } from "./harbour-art";
import type { Box, Context, HarbourArt } from "./harbour-art";
import type { Layout, Rect } from "./harbour-layout";
import type { Picture } from "./images";

/** Cuts of `dusk.webp`; every strip repeats sideways. */
const SKY: Box = { u: 0, v: 0, w: 768, h: 400 };
const FAR: Box = { u: 0, v: 400, w: 768, h: 190 };
const MID: Box = { u: 0, v: 590, w: 768, h: 120 };
const NEAR: Box = { u: 0, v: 710, w: 768, h: 96 };
const MOON: Box = { u: 571, v: 0, w: 96, h: 96 };

/** Rows of cloud between two crests of the bank. */
const CREST = 42;
/** A bank of clouds that rises over the whole screen: the way up and down. */
export function drawBank(
  context: Context,
  dusk: Picture,
  { width, height }: View,
  cover: number,
  time: number
) {
  if (cover <= 0) {
    return;
  }
  const top = height - Math.round(cover * (height + 90));
  for (let row = 0; top + row * CREST < height; row += 1) {
    const strip = row % 2 === 0 ? MID : NEAR;
    // Closer rows start lower and drift faster.
    const y = top + row * CREST + Math.round((1 - cover) * row * 9);
    tile(context, dusk, strip, width, y, row * 211 + time / (130 - row * 6));
  }
}

/** The clouds that lie in front of everything. */
export function drawSea(
  context: Context,
  dusk: Picture,
  width: number,
  y: number,
  time: number
) {
  tile(context, dusk, NEAR, width, y, time / 110);
}

/** Ships far behind: row in the sheet, pace, height in their lane. */
const FLEET = [
  { name: "Whale ferry", row: 3, pace: 6.5, lane: 0.42, start: 150 },
  { name: "Sloop", row: 0, pace: 10, lane: 0, start: 420 },
  { name: "Airship", row: 2, pace: -7, lane: 0.86, start: 60 },
  { name: "Brig", row: 1, pace: 8, lane: 0.2, start: 640 },
] as const;
const FAR_SHIP = { u: 771, w: 80, h: 48 };
const JOY = 900;

/** The distant traffic; every ship answers a click with a salute. */
export class Fleet {
  private readonly greetedAt = FLEET.map(() => -1e6);

  private static boxOf(
    index: number,
    { width, height }: View,
    { dock, y }: Layout,
    time: number
  ): Rect {
    const ship = FLEET[index];
    const { pace, lane, start } = ship ?? FLEET[0];
    const way = width + 260;
    const x = wrap(start + (time / 1000) * pace, way) - 130;
    const top = height >= 400 ? 100 : 58;
    const foot = (dock?.y ?? y + 40) + 26;
    const room = Math.max(6, foot - top - 40);
    const swell = Math.sin(time / 1500 + index * 2) * 2;
    return {
      x: Math.round(x),
      y: Math.round(top + lane * room + swell),
      w: FAR_SHIP.w,
      h: FAR_SHIP.h,
    };
  }

  public draw(
    context: Context,
    art: HarbourArt,
    view: View,
    layout: Layout,
    time: number
  ) {
    for (const [index, { row, pace }] of FLEET.entries()) {
      const { x, y } = Fleet.boxOf(index, view, layout, time);
      const past = time - (this.greetedAt[index] ?? 0);
      const hop = past < JOY ? Math.sin((past / JOY) * Math.PI) * 9 : 0;
      const cut = { ...FAR_SHIP, v: 130 + row * 48 };
      const draw = pace < 0 ? putFlipped : put;
      draw(context, art.port, cut, x, y - hop, loop(time, 180, 4));
      const burst = row === 3 ? "splash" : "confetti";
      const middle = x + (row === 3 ? 58 : 40);
      drawBurst(context, art, burst, middle, y - hop + 12, past / JOY);
    }
  }

  /** The ship at a point, with its box. */
  public static under(
    [x, y]: readonly [number, number],
    view: View,
    layout: Layout,
    time: number
  ) {
    for (const [index, { name }] of FLEET.entries()) {
      const box = Fleet.boxOf(index, view, layout, time);
      const isIn =
        x > box.x + 6 && x < box.x + 74 && y > box.y && y < box.y + 48;
      if (isIn) {
        return { ...box, name, index };
      }
    }
    return null;
  }

  public greet(index: number, time: number) {
    this.greetedAt[index] = time;
  }
}

export function drawDusk(
  context: Context,
  { dusk, port }: HarbourArt,
  { width, height }: View,
  { horizon, skyY, moon }: Layout,
  time: number,
  drawTraffic: () => void
) {
  context.fillStyle = "#0e0b44";
  context.fillRect(0, 0, width, height);
  tile(context, dusk, SKY, width, skyY, 0);
  for (let star = 0; star < 45; star += 1) {
    const x = (star * 137) % width;
    const y = (star * 71) % Math.max(1, Math.floor(horizon * 0.6));
    const shine = Math.sin(time / 480 + star * 11);
    context.fillStyle = shine > 0.8 ? "#fffbc4" : "#aa90ef";
    context.fillRect(x, y, 1, 1);
    if (shine > 0.92) {
      context.fillRect(x - 1, y, 3, 1);
      context.fillRect(x, y - 2, 1, 5);
    }
  }
  put(context, port, MOON, moon.x, moon.y);
  tile(context, dusk, FAR, width, horizon - 106, time / 700);
  drawTraffic();
  tile(context, dusk, MID, width, horizon - 23, time / 260);
  for (let row = 1, y = horizon + 27; y < height; row += 1, y += 50) {
    const strip = row % 2 === 0 ? MID : NEAR;
    tile(context, dusk, strip, width, y, time / 190 + row * 300);
  }
}
