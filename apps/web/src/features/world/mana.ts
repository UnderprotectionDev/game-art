import { casts, SPELLS } from "./choices";
import { BRIM } from "./hero";
import { brew, feel, numbersNow, refused } from "./hero-state";

/** Mana one spell takes. */
export const COST = 16;
/** Mana that comes back every millisecond. */
const REGROWTH = 0.0125;
let mana = { level: 100, at: 0 };
/** Spells the wizard practised himself; they never keep the visitor waiting. */
const practised = new Set<number>();

/** Mana left at a moment. */
export function manaAt(time: number) {
  const grown = Math.max(0, time - mana.at) * REGROWTH;
  return Math.min(numbersNow().mana, mana.level + grown);
}

/** How full the blue orb is, 0–1. */
export const manaShare = (time: number) =>
  Math.min(1, manaAt(time) / BRIM.mana);

export function regain(amount: number, time: number) {
  mana = { level: manaAt(time) + amount, at: time };
}

function startCooldown(slot: number, time: number) {
  casts.setState((current) =>
    current.map((at, index) => (index === slot ? time : at))
  );
}

/** Casts when the spell is ready and paid for, and starts its cooldown. */
export function spend(spell: number, time: number, isPractice = false) {
  const level = manaAt(time);
  const isReady =
    time - (casts.state[spell] ?? 0) >= numbersNow().cooldown ||
    (!isPractice && practised.has(spell));
  if (!isReady || level < COST) {
    if (!isPractice) {
      refused.setState(() => ({ spell, at: time }));
      feel("wince", 700);
    }
    return false;
  }
  mana = { level: level - COST, at: time };
  startCooldown(spell, time);
  if (isPractice) {
    practised.add(spell);
  } else {
    practised.delete(spell);
  }
  feel("cast", 520);
  return true;
}

/** The potion fills the blue orb again and clears the mind. */
export function drink(time: number) {
  brew("potion-blue", "mana");
  mana = { level: numbersNow().mana, at: time };
  startCooldown(SPELLS, time);
}
