import {
  CHEST,
  coins,
  END,
  GOAL,
  isGap,
  SHELF,
  slimeWays,
  SLOTS,
  SPRING,
  START,
} from "./harbour-course";
import type { Coin } from "./harbour-course";

/** What the visitor, or the demo, tells the wizard. */
export interface Stick {
  x: number;
  isJumping: boolean;
  isFalling: boolean;
  isCasting: boolean;
}
export const REST: Stick = {
  x: 0,
  isJumping: false,
  isFalling: false,
  isCasting: false,
};
interface Slime {
  x: number;
  way: number;
  /** When a boot or a spell got it. */
  hitAt: number | null;
}
interface Pop {
  x: number;
  up: number;
  kind: "star" | "dust" | "splash" | "confetti";
  born: number;
}

/**
 * One run through the delivered game. Lengths are art pixels, heights count up
 * from the ground, times are seconds.
 */
export interface Game {
  time: number;
  camera: number;
  hero: {
    x: number;
    up: number;
    vx: number;
    vy: number;
    /** The way it looks: 1 right, -1 left. */
    face: number;
    castAt: number;
    hurtAt: number;
    isJumpHeld: boolean;
  };
  owl: { x: number; up: number };
  coins: Coin[];
  slimes: Slime[];
  bolts: { x: number; up: number; way: number; born: number }[];
  pops: Pop[];
  score: number;
  springAt: number;
  chestAt: number | null;
  goalAt: number | null;
  /** Runs that ended at the flag. */
  rounds: number;
}

const FAR = -100;
const RUN = 64;
const LEAP = 205;
const BOUNCE = 245;
const PULL = 500;
const RELOAD = 0.5;
export const CAST = 0.42;
/** Seconds of joy at the flag. */
const PARTY = 3.4;
export const POP = 0.62;
export const MERCY = 1;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function newGame(): Game {
  return {
    time: 0,
    camera: 0,
    hero: {
      x: START,
      up: 0,
      vx: 0,
      vy: 0,
      face: 1,
      castAt: FAR,
      hurtAt: FAR,
      isJumpHeld: false,
    },
    owl: { x: START - 22, up: 72 },
    coins: coins(),
    slimes: slimeWays.map(({ to }) => ({ x: to, way: -1, hitAt: null })),
    bolts: [],
    pops: [],
    score: 0,
    springAt: FAR,
    chestAt: null,
    goalAt: null,
    rounds: 0,
  };
}

function pop(game: Game, kind: Pop["kind"], x: number, up: number, wait = 0) {
  game.pops.push({ kind, x, up, born: game.time + wait });
}

/** The height the wizard stands on: a ledge from above, or the ground. */
function floorAt({ x, up }: Game["hero"]) {
  const isOnShelf = SLOTS.some(
    (slot) => Math.abs(x - slot) < SHELF.w / 2 + 6 && up >= SHELF.up - 1
  );
  if (isOnShelf) {
    return SHELF.up;
  }
  return isGap(x) ? -60 : 0;
}

/** Out of the water, back on the last dry piece of ground. */
function rescue(game: Game) {
  const { hero } = game;
  pop(game, "splash", hero.x, 0);
  while (isGap(hero.x + 10)) {
    hero.x -= 6;
  }
  hero.x -= 16;
  hero.up = 30;
  hero.vx = 0;
  hero.vy = 0;
  hero.hurtAt = game.time;
}

function move(game: Game, stick: Stick, past: number) {
  const { hero, time } = game;
  const isStunned = time - hero.hurtAt < 0.35;
  const target = isStunned ? hero.vx : stick.x * RUN;
  hero.vx += (target - hero.vx) * Math.min(1, past * 12);
  if (stick.x !== 0) {
    hero.face = Math.sign(stick.x);
  }
  hero.x = clamp(hero.x + hero.vx * past, 14, END - 14);
  const floor = floorAt(hero);
  const isStanding = hero.up <= floor && hero.vy <= 0;
  if (isStanding && stick.isJumping && !hero.isJumpHeld) {
    hero.vy = LEAP;
    pop(game, "dust", hero.x, hero.up);
  } else if (isStanding && floor >= 0) {
    hero.vy = 0;
    hero.up = floor;
  }
  hero.isJumpHeld = stick.isJumping;
  const isRising = hero.vy > 0 && stick.isJumping;
  const pull = (isRising ? 1 : 1.25) * (stick.isFalling ? 2 : 1);
  if (hero.vy !== 0 || hero.up > floor) {
    hero.vy -= PULL * pull * past;
    const next = hero.up + hero.vy * past;
    const isLanding = hero.vy < 0 && hero.up >= floor && next <= floor;
    if (isLanding && floor >= 0) {
      hero.vy = 0;
      hero.up = floor;
    } else {
      hero.up = next;
    }
  }
  if (hero.up < -26) {
    rescue(game);
  }
}

function squash(game: Game, slime: Slime) {
  slime.hitAt = game.time;
  game.score += 3;
  pop(game, "star", slime.x, 12);
}

function cast(game: Game, stick: Stick, past: number) {
  const { hero, time } = game;
  if (stick.isCasting && time - hero.castAt > RELOAD) {
    hero.castAt = time;
    const from = { x: hero.x + hero.face * 20, up: hero.up + 20 };
    game.bolts.push({ ...from, way: hero.face, born: time + 0.18 });
  }
  game.bolts = game.bolts.filter((bolt) => {
    if (time < bolt.born) {
      return true;
    }
    bolt.x += bolt.way * 190 * past;
    const hit = game.slimes.find(
      ({ x, hitAt }) => hitAt === null && Math.abs(x - bolt.x) < 13
    );
    if (hit && bolt.up < 40) {
      squash(game, hit);
      return false;
    }
    return time - bolt.born < 0.8;
  });
}

function meetSlimes(game: Game, past: number) {
  const { hero, time } = game;
  for (const [index, slime] of game.slimes.entries()) {
    const way = slimeWays[index];
    if (way === undefined || slime.hitAt !== null) {
      continue;
    }
    slime.x += slime.way * 15 * past;
    if (slime.x < way.from || slime.x > way.to) {
      slime.way = slime.x < way.from ? 1 : -1;
    }
    if (Math.abs(slime.x - hero.x) > 17 || hero.up > 15) {
      continue;
    }
    if (hero.vy < 0) {
      squash(game, slime);
      hero.vy = LEAP * 0.75;
    } else if (time - hero.hurtAt > MERCY) {
      hero.hurtAt = time;
      hero.vx = -Math.sign(slime.x - hero.x) * 90;
      hero.vy = 90;
      game.score = Math.max(0, game.score - 1);
    }
  }
}

function collect(game: Game) {
  const { hero, owl, time } = game;
  for (const coin of game.coins) {
    if (coin.takenAt !== null) {
      continue;
    }
    const isHero =
      Math.abs(coin.x - hero.x) < 17 && Math.abs(coin.up - hero.up - 18) < 25;
    const isOwl =
      Math.abs(coin.x - owl.x) < 16 && Math.abs(coin.up - owl.up) < 13;
    if (isHero || isOwl) {
      coin.takenAt = time;
      game.score += 1;
    }
  }
}

/** The owl flies along, and picks up the coins that were left hanging. */
function follow(game: Game, past: number) {
  const { hero, owl, time } = game;
  const left = game.coins.find(
    ({ x, up, takenAt }) =>
      takenAt === null && up > 28 && x < hero.x - 12 && x > hero.x - 90
  );
  const x = left ? left.x : hero.x - 24 * hero.face;
  const up = left ? left.up : 74 + Math.sin(time * 1.7) * 6;
  const pace = Math.min(1, past * (left ? 5 : 2.6));
  owl.x += (x - owl.x) * pace;
  owl.up += (up - owl.up) * pace;
}

function touch(game: Game) {
  const { hero, time } = game;
  if (Math.abs(hero.x - SPRING) < 13 && hero.up <= 14 && hero.vy <= 0) {
    hero.vy = BOUNCE;
    game.springAt = time;
    pop(game, "dust", SPRING, 0);
  }
  if (game.chestAt === null && Math.abs(hero.x - CHEST) < 16 && hero.up < 20) {
    game.chestAt = time;
    game.score += 10;
    pop(game, "star", CHEST, 26, 0.3);
    pop(game, "confetti", CHEST, 34, 0.45);
  }
  if (game.goalAt === null && hero.x >= GOAL) {
    game.goalAt = time;
    for (let index = 0; index < 5; index += 1) {
      const x = GOAL - 60 + index * 34;
      pop(game, "confetti", x, 62 + (index % 2) * 14, 0.35 + index * 0.32);
    }
  }
}

/** One step of the game. Everything a visitor or the demo does comes in here. */
export function advance(game: Game, stick: Stick, width: number, past: number) {
  game.time += past;
  const { hero, goalAt } = game;
  game.pops = game.pops.filter(({ born }) => game.time - born < POP);
  const isDone = goalAt !== null;
  const walk = { ...REST, x: hero.x < GOAL + 26 ? 0.6 : 0 };
  move(game, isDone ? walk : stick, past);
  cast(game, isDone ? REST : stick, past);
  meetSlimes(game, past);
  touch(game);
  collect(game);
  follow(game, past);
  const aim = clamp(hero.x - width * 0.36, 0, END - width);
  game.camera += (aim - game.camera) * Math.min(1, past * 6);
  if (goalAt !== null && game.time - goalAt > PARTY) {
    const { rounds } = game;
    Object.assign(game, newGame(), { rounds: rounds + 1 });
  }
}
