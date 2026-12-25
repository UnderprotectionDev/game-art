import { coinsAhead, isGap, SLOTS } from "./harbour-course";
import { REST } from "./harbour-game";
import type { Game, Stick } from "./harbour-game";

export type Key = "left" | "right" | "up" | "down" | "a";

/** Milliseconds without a key until the wizard runs on by itself. */
export const PATIENCE = 6000;

/** The hands of the visitor on the game. */
export interface Pad {
  held: Set<Key>;
  /** Keys that went down since the game looked last. */
  fresh: Key[];
  touchedAt: number;
}
export const newPad = (): Pad => ({
  held: new Set(),
  fresh: [],
  touchedAt: -Infinity,
});

export function press(pad: Pad, key: Key, now: number) {
  if (!pad.held.has(key)) {
    pad.held.add(key);
    pad.fresh.push(key);
  }
  pad.touchedAt = now;
}
export function release(pad: Pad, key: Key, now: number) {
  if (pad.held.delete(key)) {
    pad.touchedAt = now;
  }
}
/** Lets go of everything, and of the game too. */
export function drop(pad: Pad) {
  pad.held.clear();
  pad.fresh = [];
  pad.touchedAt = -Infinity;
}

/** Whether the visitor plays; the demo waits a while before it takes over. */
export const isManual = ({ held, touchedAt }: Pad, now: number) =>
  held.size > 0 || now - touchedAt < PATIENCE;

export function stickOf({ held, fresh }: Pad): Stick {
  const has = (key: Key) => held.has(key) || fresh.includes(key);
  return {
    x: Number(has("right")) - Number(has("left")),
    isJumping: has("up"),
    isFalling: has("down"),
    isCasting: has("a"),
  };
}

/** The demo: runs for the flag, over gaps and slimes, and up to the coins. */
export function pilot(game: Game): Stick {
  const { hero, slimes, goalAt } = game;
  if (goalAt !== null) {
    return REST;
  }
  const slime = slimes.find(
    ({ x, hitAt }) => hitAt === null && x > hero.x && x < hero.x + 96
  );
  const ahead = slime ? slime.x - hero.x : Infinity;
  // The first one gets the boots, the others get the staff.
  const isFirst = slime !== undefined && slime === slimes[0];
  const isLeaping =
    (isFirst && ahead < 38) ||
    isGap(hero.x + 13) ||
    SLOTS.some((x) => hero.x > x - 40 && hero.x < x - 30) ||
    coinsAhead(game, 30);
  return {
    x: 1,
    // Held on the way up, so every jump is a high one.
    isJumping: hero.up > 0 ? hero.vy > 0 : isLeaping,
    isFalling: false,
    isCasting: !isFirst && ahead < 84,
  };
}
