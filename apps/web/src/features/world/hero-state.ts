import {
  items,
  levelAt,
  newHero,
  noRanks,
  numbersOf,
  place,
  take,
  learn,
  wear,
} from "./hero";
import type { AttributeId, Hero, Spot, Stats, TalentId } from "./hero";
import { createState } from "./state";

export const hero = createState<Hero>(newHero());
/** Furthest point of the road the visitor has seen, in stops. */
export const road = createState(0);

export type Mood = "calm" | "wince" | "grin" | "cast";
/** What the portrait feels, and until when. */
export const mood = createState<{ is: Mood; until: number }>({
  is: "calm",
  until: 0,
});
/** A skill that was pressed before it was ready. */
export const refused = createState<{ spell: number; at: number }>({
  spell: -1,
  at: 0,
});
/** A talent that wants to be seen on the map. */
export const demo = createState<{ id: number; talent: TalentId | null }>({
  id: 0,
  talent: null,
});

/** How long a potion works. */
const BREW = 20_000;
const BREWS: Record<string, Partial<Stats>> = {
  life: { vit: 8 },
  mind: { int: 10 },
  mana: { int: 3 },
};

export function feel(is: Mood, span: number) {
  mood.setState(() => ({ is, until: performance.now() + span }));
}

export const numbersNow = () => numbersOf(hero.state);
export const levelNow = () => levelAt(road.state, hero.state.earned).level;

export function roam(passed: number) {
  if (passed > road.state) {
    road.setState(() => passed);
  }
}

export function earn(amount: number) {
  hero.setState((now) => ({ ...now, earned: now.earned + amount }));
}

/** Starts a potion, or starts it over, and ends it on its own. */
export function brew(item: string, kind: string) {
  const from = performance.now();
  const until = from + BREW;
  const stats = BREWS[kind] ?? {};
  hero.setState((now) => ({
    ...now,
    buffs: [
      ...now.buffs.filter((buff) => buff.item !== item),
      { item, stats, from, until },
    ],
  }));
  setTimeout(() => {
    hero.setState((now) => ({
      ...now,
      buffs: now.buffs.filter(
        (buff) => buff.until > until || buff.item !== item
      ),
    }));
  }, BREW);
}

export function placePoint(id: AttributeId, step: 1 | -1) {
  hero.setState((now) => place(now, id, step, levelNow()));
}

export function tryTalent(talent: TalentId) {
  demo.setState(({ id }) => ({ id: id + 1, talent }));
}

/** Learns a node and shows at once what it does. */
export function learnTalent(id: TalentId) {
  const next = learn(hero.state, id, levelNow());
  if (next !== hero.state) {
    hero.setState(() => next);
    tryTalent(id);
  }
}

export function forgetTalents() {
  hero.setState((now) => ({ ...now, ranks: noRanks() }));
}

/** Second press on a piece: it is worn, taken off or used up. */
export function workOn(spot: Spot) {
  const { pockets } = hero.state;
  const id = typeof spot === "number" ? pockets[spot]?.id : undefined;
  const use = id === undefined ? undefined : items[id]?.use;
  if (id === undefined || use === undefined || typeof spot !== "number") {
    hero.setState((now) => wear(now, spot));
    return use;
  }
  hero.setState((now) => take(now, spot));
  if (use === "talent") {
    hero.setState((now) => ({ ...now, read: now.read + 1 }));
  } else {
    brew(id, use);
  }
  feel("grin", 900);
  return use;
}
