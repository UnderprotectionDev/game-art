import {
  clamp,
  drawBurst,
  drawOwl,
  drawPennant,
  loop,
  mix,
  OWL_ROW,
  put,
  putFlipped,
  settle,
  tile,
  widthOf,
  write,
} from "./harbour-art";
import type { Box, Context, HarbourArt } from "./harbour-art";
import { PROPS, slimeWays, WATER } from "./harbour-course";
import type { Prop } from "./harbour-course";
import { CAST, MERCY, POP } from "./harbour-game";
import type { Game } from "./harbour-game";
import type { Picture } from "./images";
import { FRAMES, PACE } from "./owl-clips";

/** The view through the gate. */
export interface Pane {
  w: number;
  h: number;
  /** Rows of earth at its foot. */
  ground: number;
}

/** Cuts of `harbour-game.webp`. */
const SKY: Box = { u: 512, v: 376, w: 384, h: 136 };
const HILLS: Box = { u: 0, v: 768, w: 384, h: 80 };
const EARTH = { u: 832, v: 0, w: 80, h: 32 };
const SHELF_CUT: Box = { u: 912, v: 0, w: 48, h: 16 };
const WATER_CUT: Box = { u: 256, v: 112, w: 16, h: 16 };
const PLANT: Box = { u: 912, v: 16, w: 16, h: 16 };
/** Props by their cell, all standing on its last row; `x` is their middle. */
const CUTS: Record<Exclude<Prop["kind"], "shelf">, Box & { x: number }> = {
  bridge: { u: 256, v: 40, w: 48, h: 24, x: 24 },
  spring: { u: 384, v: 48, w: 16, h: 16, x: 7 },
  bush: { u: 448, v: 48, w: 24, h: 16, x: 12 },
  apple: { u: 0, v: 64, w: 48, h: 64, x: 24 },
  blossom: { u: 64, v: 64, w: 48, h: 64, x: 22 },
  castle: { u: 128, v: 64, w: 56, h: 64, x: 26 },
  house: { u: 192, v: 64, w: 48, h: 64, x: 22 },
  mill: { u: 0, v: 128, w: 64, h: 64, x: 32 },
  chest: { u: 0, v: 192, w: 64, h: 64, x: 32 },
  flag: { u: 0, v: 256, w: 64, h: 64, x: 32 },
};
const SLIME: Box = { u: 0, v: 320, w: 64, h: 64 };
const BEE: Box = { u: 0, v: 384, w: 64, h: 64 };
const COIN: Box = { u: 0, v: 448, w: 64, h: 64 };
const HERO = { u: 512, w: 40, h: 48 };
const HERO_ROW = { idle: 0, run: 1, jump: 2, cast: 3, cheer: 4 };

export function drawSky(
  context: Context,
  { game }: HarbourArt,
  { w, h, ground }: Pane,
  shift: number,
  time: number
) {
  // Rows over the picture of the sky carry its first colour on.
  context.fillStyle = "#04cfd9";
  context.fillRect(0, 0, w, h);
  tile(context, game, SKY, w, h - ground - 118, shift * 0.1 + time / 420 + 20);
  tile(context, game, HILLS, w, h - ground - 62, shift * 0.32 + 30);
}

export function drawEarth(
  context: Context,
  { game }: HarbourArt,
  { w, h, ground }: Pane,
  shift: number
) {
  tile(context, game, { ...EARTH }, w, h - ground - 2, shift);
}

function drawHero(
  context: Context,
  { game }: HarbourArt,
  row: number,
  frame: number,
  x: number,
  y: number,
  isLeft = false
) {
  const cut = { ...HERO, v: row * HERO.h };
  const draw = isLeft ? putFlipped : put;
  draw(context, game, cut, x - 20, y - 47, frame);
}
export function drawSlime(
  context: Context,
  { game }: HarbourArt,
  frame: number,
  x: number,
  y: number
) {
  put(context, game, SLIME, x - 32, y - 64, frame);
}
export function drawBee(
  context: Context,
  { game }: HarbourArt,
  time: number,
  x: number,
  y: number
) {
  put(context, game, BEE, x - 32, y - 55, loop(time, 70, 4));
}

/** How the parts of the game come out of the crates. */
interface Building {
  /** Seconds since the crates opened. */
  age: number;
  /** Where they opened, in the pane. */
  from: readonly (readonly [number, number])[];
  /** A ship sweeps this game away; the score goes first. */
  isLeaving: boolean;
}
/** Seconds until everything stands. */
const BUILD = 2.7;
const TRIP = 0.46;

/** Where a part is on its way; null as long as it is packed. */
function trip(
  { age, from }: Building,
  wait: number,
  x: number,
  y: number,
  crate: number
) {
  const share = (age - wait) / TRIP;
  if (share <= 0) {
    return null;
  }
  if (share >= 1) {
    return [x, y] as const;
  }
  const [fromX, fromY] = from[crate % from.length] ?? [x, -40];
  const turn = settle(share);
  return [
    mix(fromX, x, turn),
    mix(fromY, y, turn) - Math.sin(share * Math.PI) * 16,
  ] as const;
}

const COLUMN = 16;
function drawGround(
  context: Context,
  { game: sheet }: HarbourArt,
  { camera, time }: Game,
  { w, h, ground }: Pane,
  building: Building
) {
  const top = h - ground;
  const first = Math.floor(camera / COLUMN);
  for (let column = first; column * COLUMN < camera + w; column += 1) {
    const x = column * COLUMN - camera;
    const middle = column * COLUMN + COLUMN / 2;
    const wait = 0.05 + ((column - first) / (w / COLUMN)) * 0.95;
    const isWet = WATER.some(({ from, to }) => middle > from && middle < to);
    const at = trip(building, wait, x, top - 2, column);
    if (!at) {
      continue;
    }
    if (isWet) {
      const wave = loop(time * 1000 + column * 90, 160, 4) * 4;
      const cut = { ...WATER_CUT, u: WATER_CUT.u + wave * COLUMN };
      put(context, sheet, cut, at[0], at[1] + 9);
      put(context, sheet, { ...cut, v: cut.v + 8, h: 8 }, at[0], at[1] + 25);
      continue;
    }
    const cut = { ...EARTH, u: EARTH.u + (column % 5) * COLUMN, w: COLUMN };
    put(context, sheet, cut, at[0], at[1]);
    if (column % 7 === 3) {
      put(context, sheet, PLANT, at[0], at[1] - 13, column % 3);
    }
  }
}

function frameOf({ kind }: Prop, { time, chestAt, goalAt }: Game) {
  const ms = time * 1000;
  if (kind === "mill") {
    return loop(ms, 130, 6);
  }
  if (kind === "flag") {
    return loop(ms, goalAt === null ? 140 : 80, 6);
  }
  if (kind === "chest" && chestAt !== null) {
    return Math.min(5, Math.floor((time - chestAt) / 0.09));
  }
  return 0;
}

function drawProp(
  context: Context,
  { game: sheet }: HarbourArt,
  prop: Prop,
  game: Game,
  { h, ground }: Pane,
  building: Building,
  index: number
) {
  const left = prop.x - game.camera;
  const foot = h - ground - prop.up;
  const at = trip(building, 0.75 + index * 0.17, left, foot, index);
  if (!at) {
    return;
  }
  const [x, y] = at;
  if (prop.kind === "shelf") {
    put(context, sheet, SHELF_CUT, x - SHELF_CUT.w / 2, y - 2);
    return;
  }
  const cut = CUTS[prop.kind];
  if (prop.kind === "spring") {
    const press = game.time - game.springAt;
    const dip = press < 0.12 ? 4 : 0;
    put(context, sheet, { ...cut, h: cut.h - dip }, x - cut.x, y - 14 + dip);
    return;
  }
  const depth = prop.kind === "bridge" ? 17 : -1;
  const frame = frameOf(prop, game);
  put(
    context,
    sheet,
    cut,
    x - cut.x,
    y - cut.h - depth + (depth > 0 ? 24 : 0) + 1,
    frame
  );
}

function drawSlimes(
  context: Context,
  art: HarbourArt,
  { slimes, camera, time }: Game,
  { h, ground }: Pane,
  building: Building
) {
  for (const [index, { x, hitAt }] of slimes.entries()) {
    const age = hitAt === null ? 0 : time - hitAt;
    const way = slimeWays[index];
    if (way === undefined || age > 0.5 || building.age < BUILD - 0.4) {
      continue;
    }
    const left = x - camera;
    if (hitAt === null) {
      const frame = loop(time * 1000 + index * 200, 140, 6);
      drawSlime(context, art, frame, left, h - ground + 1);
    } else if (Math.floor(age / 0.06) % 2 === 0) {
      drawSlime(context, art, 1, left, h - ground + 2 + age * 18);
    }
  }
}

function drawCoins(
  context: Context,
  { game: sheet }: HarbourArt,
  { coins, camera, time }: Game,
  { h, ground, w }: Pane,
  building: Building
) {
  for (const [index, { x, up, takenAt }] of coins.entries()) {
    const age = takenAt === null ? 0 : time - takenAt;
    const left = x - camera;
    if (age > 0.3 || left < -20 || left > w + 20) {
      continue;
    }
    const place = h - ground - up - age * 90;
    const at = trip(building, 1.55 + index * 0.09, left, place, index);
    if (at) {
      const pace = takenAt === null ? 105 : 40;
      const frame = loop(time * 1000 + index * 80, pace, 8);
      put(context, sheet, COIN, at[0] - 32, at[1] - 56, frame);
    }
  }
}

function drawWizard(
  context: Context,
  art: HarbourArt,
  { hero, time, camera, goalAt }: Game,
  { h, ground }: Pane,
  { age, from }: Building
) {
  const ms = time * 1000;
  const x = hero.x - camera;
  const y = h - ground - hero.up + 1;
  const isLeft = hero.face < 0;
  const drop = (age - 2) / 0.5;
  if (drop < 1) {
    // He comes last, with a leap out of the first crate.
    if (drop > 0) {
      const [fromX, fromY] = from[0] ?? [x, 0];
      const lift = Math.sin(drop * Math.PI) * 12;
      const height = mix(fromY + 10, y, drop * drop) - lift;
      drawHero(context, art, HERO_ROW.jump, 1, mix(fromX, x, drop), height);
    }
    return;
  }
  const since = time - hero.hurtAt;
  if (since < MERCY && Math.floor(since / 0.08) % 2 === 1) {
    return;
  }
  const isCasting = time - hero.castAt < CAST;
  if (isCasting) {
    const frame = Math.min(5, 1 + Math.floor((time - hero.castAt) / 0.085));
    drawHero(context, art, HERO_ROW.cast, frame, x, y, isLeft);
  } else if (hero.vy !== 0) {
    // The drawn jump lifts him too; the game does that by itself.
    const frame = hero.vy > 60 ? 1 : 2;
    const sink = frame === 1 ? 5 : 13;
    drawHero(context, art, HERO_ROW.jump, frame, x, y + sink, isLeft);
  } else if (goalAt !== null && Math.abs(hero.vx) < 20) {
    drawHero(context, art, HERO_ROW.cheer, loop(ms, 115, 8), x, y);
  } else if (Math.abs(hero.vx) > 12) {
    drawHero(context, art, HERO_ROW.run, loop(ms, 80, 8), x, y, isLeft);
  } else {
    drawHero(context, art, HERO_ROW.idle, loop(ms, 160, 6), x, y, isLeft);
  }
}

function drawBolts(
  context: Context,
  { game: sheet }: HarbourArt,
  { bolts, camera, time }: Game,
  { h, ground }: Pane
) {
  for (const { x, up, way, born } of bolts) {
    if (time >= born) {
      // The drawn spell, without the wizard who throws it.
      const cut = { u: 701, v: 162, w: 11, h: 11 };
      const draw = way < 0 ? putFlipped : put;
      draw(context, sheet, cut, x - camera - 6, h - ground - up - 6);
    }
  }
}

/** Paints the delivered game; the pane clips it. */
export function drawGame(
  context: Context,
  art: HarbourArt,
  owl: Picture,
  isOld: boolean,
  game: Game,
  pane: Pane,
  building: Building
) {
  const { time, camera, pops, score, owl: bird } = game;
  const { w, h, ground } = pane;
  const isIn = (x: number) => x > camera - 40 && x < camera + w + 40;
  const props = PROPS.filter(({ x }) => isIn(x));
  const draw = (kinds: (kind: Prop["kind"]) => boolean) => {
    for (const [index, prop] of props.entries()) {
      if (kinds(prop.kind)) {
        drawProp(context, art, prop, game, pane, building, index);
      }
    }
  };
  draw((kind) => kind !== "bridge" && kind !== "chest" && kind !== "spring");
  drawGround(context, art, game, pane, building);
  draw((kind) => kind === "bridge" || kind === "chest" || kind === "spring");
  if (building.age > BUILD) {
    const way = 430 + Math.sin(time * 0.5) * 60 - camera;
    const height = h - ground - 62 + Math.sin(time * 2.3) * 7;
    drawBee(context, art, time * 1000, way, height);
  }
  const [fromX, fromY] = building.from[1] ?? [0, 0];
  const out = clamp((building.age - 1.7) / 0.8);
  if (out > 0) {
    const turn = settle(out);
    // Under a small arch it flies lower, so its head stays in the opening.
    const height = Math.min(bird.up, h - ground - 29);
    const x = mix(fromX, Math.max(46, bird.x - camera), turn);
    const y = mix(fromY, h - ground - height, turn);
    if (isOld) {
      drawPennant(context, art, x - 5, y - 4, time * 1000);
    }
    drawOwl(
      context,
      owl,
      OWL_ROW.fly,
      loop(time * 1000, PACE.fly, FRAMES),
      x,
      y
    );
  }
  drawCoins(context, art, game, pane, building);
  drawSlimes(context, art, game, pane, building);
  drawWizard(context, art, game, pane, building);
  drawBolts(context, art, game, pane);
  for (const { kind, x, up, born } of pops) {
    const share = (time - born) / POP;
    drawBurst(context, art, kind, x - camera, h - ground - up, share);
  }
  if (building.age > BUILD && !building.isLeaving) {
    const total = String(score);
    const room = w - widthOf(total) - 18;
    // The owl fills the left of a small arch.
    const left = Math.round(w < 180 ? room - 24 : room / 2);
    put(context, art.game, { ...COIN, u: 24, v: 496, w: 16, h: 16 }, left, 5);
    write(context, art, total, left + 18, 7);
  }
}
