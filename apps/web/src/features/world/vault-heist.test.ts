import { describe, expect, it } from "vitest";

import { Heist } from "./vault-heist";

const TICK = 16;
const PLACES = [300, 180, 240];

/** Plays the heist until `until` holds and gives the time it stopped at. */
function play(
  heist: Heist,
  from: number,
  isEyeOpen: boolean,
  until: (kinds: string[]) => boolean
) {
  for (let time = from; time < from + 60_000; time += TICK) {
    const events = heist.update(time, TICK, isEyeOpen);
    if (until(events.map(({ kind }) => kind))) {
      return time;
    }
  }
  throw new Error("It never came to that.");
}

const acts = (heist: Heist) => heist.thieves.map(({ act }) => act);
const spots = (heist: Heist) => heist.thieves.map(({ x }) => x);

describe("the heist in the dragon's hall", () => {
  it("freezes every thief while the dragon looks", () => {
    const heist = new Heist();
    heist.start(0, PLACES);
    const peek = play(heist, 0, false, (kinds) => kinds.includes("peek"));
    expect(acts(heist)).toStrictEqual(["fill", "fill", "fill"]);
    // The slowest of them needs a moment to notice.
    const stiff = play(heist, peek, true, () =>
      acts(heist).every((act) => act === "freeze")
    );
    expect(stiff - peek).toBeLessThan(500);
    const before = spots(heist);
    let time = stiff;
    for (; time < stiff + 2000; time += TICK) {
      heist.update(time, TICK, true);
      expect(acts(heist)).toStrictEqual(["freeze", "freeze", "freeze"]);
    }
    expect(spots(heist)).toStrictEqual(before);
    // The eye closes and they go on as if nothing had happened.
    play(heist, time, false, () => acts(heist).every((act) => act === "fill"));
  });

  it("stops a thief on the way as well", () => {
    const heist = new Heist();
    heist.start(0, PLACES);
    const seen = play(heist, 0, false, () => (spots(heist)[1] ?? 0) > 40);
    play(heist, seen, true, () => acts(heist)[1] === "freeze");
    const [, held] = spots(heist);
    heist.update(seen + 900, TICK, true);
    expect(spots(heist)[1]).toBe(held);
  });

  it("ends with a dropped coin, an angry dragon and an empty hall", () => {
    const heist = new Heist();
    heist.start(0, PLACES);
    const peek = play(heist, 0, false, (kinds) => kinds.includes("peek"));
    const woken = play(heist, peek, false, (kinds) => kinds.includes("wake"));
    play(heist, woken, false, () => heist.isOver);
    expect(acts(heist)).toStrictEqual(["gone", "gone", "gone"]);
  });

  it("takes the sack from a thief who is hit", () => {
    const heist = new Heist();
    heist.start(0, PLACES);
    const seen = play(heist, 0, false, () => acts(heist)[0] === "fill");
    expect(heist.hit(0, seen)).toBeTruthy();
    expect(heist.hit(0, seen)).toBeFalsy();
    const events = heist.update(seen + TICK, TICK, false);
    expect(events.map(({ kind }) => kind)).toContain("sack");
    play(heist, seen, false, () => acts(heist)[0] === "bare");
  });
});
