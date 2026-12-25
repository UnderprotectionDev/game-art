import { describe, expect, it } from "vitest";

import { CHEST, GOAL, SHELF, SLOTS, SPRING, WATER } from "./harbour-course";
import { advance, newGame, REST } from "./harbour-game";
import type { Game, Stick } from "./harbour-game";
import {
  drop,
  isManual,
  newPad,
  PATIENCE,
  pilot,
  press,
  release,
  stickOf,
} from "./harbour-pilot";

const WIDTH = 197;
const STEP = 1 / 60;

function run(
  game: Game,
  seconds: number,
  stick: Stick | ((game: Game) => Stick) = REST
) {
  for (let left = seconds; left > 0; left -= STEP) {
    const next = typeof stick === "function" ? stick(game) : stick;
    advance(game, next, WIDTH, STEP);
  }
  return game;
}
/** A wizard who already stands at a place, with nothing else to pick up. */
function standingAt(x: number, up = 0) {
  const game = newGame();
  game.hero.x = x;
  game.hero.up = up;
  game.coins = [];
  game.slimes = [];
  return game;
}
/** How high he gets with one stick. */
function highest(game: Game, stick: Stick) {
  let top = 0;
  run(game, 1.2, () => {
    top = Math.max(top, game.hero.up);
    return stick;
  });
  return top;
}
/** A wizard above, or right at, a slime. */
function meeting(up: number) {
  const game = standingAt(280, up);
  game.slimes = [{ x: 280, way: 1, hitAt: null }];
  return game;
}

describe("the way to the flag", () => {
  it("a coin counts once", () => {
    const game = standingAt(300);
    game.coins = [{ x: 310, up: 14, takenAt: null }];
    run(game, 1, { ...REST, x: 1 });
    expect(game.score).toBe(1);
    expect(game.coins[0]?.takenAt).not.toBeNull();
  });

  it("a ledge carries the wizard, open water does not", () => {
    const shelf = run(standingAt(SLOTS[0], SHELF.up + 20), 1);
    expect(shelf.hero.up).toBe(SHELF.up);
    const [bridge, water] = WATER;
    const dry = run(standingAt((bridge.from + bridge.to) / 2), 0.5);
    expect(dry.hero.up).toBe(0);
    // Out of the water he comes back in front of it, on the ground.
    const wet = run(standingAt((water.from + water.to) / 2), 1.5);
    expect(wet.hero.up).toBe(0);
    expect(wet.hero.x).toBeLessThan(water.from);
  });

  it("the spring throws higher than a jump", () => {
    const jump = highest(standingAt(300), { ...REST, isJumping: true });
    const spring = highest(standingAt(SPRING, 30), REST);
    expect(jump).toBeGreaterThan(SHELF.up);
    expect(spring).toBeGreaterThan(jump);
  });

  it("boots and spells burst a slime, a bump throws the wizard back", () => {
    const stomp = run(meeting(40), 0.6);
    expect(stomp.slimes[0]?.hitAt).not.toBeNull();
    const spell = meeting(0);
    spell.hero.x = 230;
    run(spell, 0.9, { ...REST, isCasting: true });
    expect(spell.slimes[0]?.hitAt).not.toBeNull();
    const bump = run(meeting(0), 0.1);
    expect(bump.slimes[0]?.hitAt).toBeNull();
    expect(bump.hero.hurtAt).toBeGreaterThanOrEqual(0);
  });

  it("the chest opens on touch, and the flag ends the run", () => {
    expect(run(standingAt(CHEST), 0.2).chestAt).not.toBeNull();
    const game = run(standingAt(GOAL - 20), 1, { ...REST, x: 1 });
    expect(game.goalAt).not.toBeNull();
  });

  it.each([197, 145])("the demo reaches the flag, %i wide", (width) => {
    const game = newGame();
    let seconds = 0;
    while (game.goalAt === null && seconds < 40) {
      advance(game, pilot(game), width, STEP);
      seconds += STEP;
    }
    expect(game.goalAt).not.toBeNull();
    // Short enough to be seen, and nearly everything is picked up.
    expect(seconds).toBeLessThan(20);
    expect(game.score).toBeGreaterThan(25);
    expect(game.slimes.every(({ hitAt }) => hitAt !== null)).toBeTruthy();
  });
});

describe("the hands on the game", () => {
  it("a key takes over, and the demo waits before it goes on", () => {
    const pad = newPad();
    expect(isManual(pad, 0)).toBeFalsy();
    press(pad, "up", 1000);
    press(pad, "a", 1000);
    expect(stickOf(pad)).toMatchObject({ isJumping: true, isCasting: true });
    // As long as a key is down, nobody else runs.
    expect(isManual(pad, 60_000)).toBeTruthy();
    release(pad, "up", 60_000);
    release(pad, "a", 60_000);
    expect(isManual(pad, 60_000 + PATIENCE - 1)).toBeTruthy();
    expect(isManual(pad, 60_000 + PATIENCE)).toBeFalsy();
  });

  it("leaving hands the game back at once", () => {
    const pad = newPad();
    press(pad, "left", 1000);
    drop(pad);
    expect(isManual(pad, 1001)).toBeFalsy();
    expect(stickOf(pad)).toStrictEqual(REST);
  });
});
