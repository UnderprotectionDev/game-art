import { describe, expect, it } from "vitest";

import { bounce, hops, idleCell, leaps, poseAt, trickCell } from "./crew-moves";
import { placesFor, SEATING, seatsFor } from "./crew-places";
import {
  BEAT,
  bayOf,
  bornBy,
  BOW,
  COUNT,
  doorAge,
  doorFrame,
  FINALE,
  isChased,
  nextOf,
  REST,
  RETURN,
  sentAt,
  WAVE,
  WAVE_TIME,
  wishesAt,
} from "./works-clock";
import { RECIPES } from "./works-state";

const moments = Array.from(
  { length: Math.ceil(FINALE / 20) },
  (_, i) => i * 20
);

describe("the clock of the recipe machine", () => {
  it("never puts two wishes into one station", () => {
    for (const clock of moments) {
      const resting = wishesAt(clock).filter(({ isMoving }) => !isMoving);
      const bays = resting.filter(({ age }) => age >= 0).map(bayOf);
      expect(new Set(bays).size).toBe(bays.length);
    }
  });

  it("has several wishes on the belt at the same time", () => {
    const most = Math.max(...moments.map((clock) => wishesAt(clock).length));
    expect(most).toBe(4);
  });

  it("takes every wish from scroll to cut-out", () => {
    const faces = new Set(
      moments.flatMap((clock) =>
        wishesAt(clock)
          .filter(({ index }) => index === 3)
          .map(({ face }) => face)
      )
    );
    expect([...faces]).toStrictEqual([0, 1, 2, 3]);
  });

  it("lets seven out, one per beat, and none before the door is open", () => {
    const first = moments.find((clock) => bornBy(clock) === 1) ?? 0;
    const last = moments.find((clock) => bornBy(clock) === COUNT) ?? 0;
    expect(Math.abs(last - first - (COUNT - 1) * BEAT)).toBeLessThan(40);
    expect(last).toBeLessThan(13_000);
    expect(doorFrame(doorAge(first))).toBeGreaterThanOrEqual(3);
    expect(bornBy(FINALE)).toBe(COUNT);
  });

  it("goes round all four recipes, each within half a minute", () => {
    let family = 0;
    const seen = RECIPES.map(() => {
      const now = family;
      family = nextOf(family, RECIPES.length);
      return now;
    });
    expect(seen).toStrictEqual([0, 1, 2, 3]);
    expect(family).toBe(0);
    expect(REST - RETURN).toBeLessThan(30_000);
  });

  it("waits for the sample before the first station has work", () => {
    expect(sentAt(RETURN)).toBe(0);
    expect(wishesAt(0)).toStrictEqual([]);
    const first = moments.find((clock) => wishesAt(clock).length > 0) ?? 0;
    expect(sentAt(first)).toBe(1);
  });

  it("runs its light along all stations while everyone shows off", () => {
    const chased = new Set<number>();
    for (let clock = WAVE; clock < WAVE + WAVE_TIME; clock += 20) {
      for (const station of [0, 1, 2, 3]) {
        if (isChased(station, clock)) {
          chased.add(station);
        }
      }
    }
    expect(chased.size).toBe(4);
    expect([0, 1, 2, 3].some((station) => isChased(station, BOW))).toBeFalsy();
  });
});

describe("the pieces on the square", () => {
  const large = { left: 70, right: 521, top: 5139, bottom: 5551 };
  const laptop = { left: 70, right: 425, top: 5201, bottom: 5483 };
  const small = { left: 102, right: 404, top: 5219, bottom: 5441 };
  const phone = { left: 240, right: 436, top: 5173, bottom: 5568 };

  it("have room side by side on every screen", () => {
    for (const [frame, isPhone] of [
      [large, false],
      [laptop, false],
      [small, false],
      [phone, true],
    ] as const) {
      const places = placesFor(frame, isPhone);
      expect(places).toHaveLength(COUNT);
      for (const [index, { at }] of places.entries()) {
        expect(at[0] - 20).toBeGreaterThanOrEqual(frame.left);
        expect(at[0] + 20).toBeLessThanOrEqual(frame.right);
        expect(at[1]).toBeLessThanOrEqual(frame.bottom);
        for (const { at: other } of places.slice(index + 1)) {
          const isApart =
            Math.abs(at[0] - other[0]) >= 40 ||
            Math.abs(at[1] - other[1]) >= 28;
          expect(isApart).toBeTruthy();
        }
      }
    }
  });

  it("leave the seats to the family before, one each", () => {
    expect(seatsFor(large, false).filter(Boolean)).toHaveLength(COUNT);
    // On a phone they wait at the lever, clear of the seven.
    const seven = placesFor(phone, true).map(({ at }) => at[0]);
    for (const seat of seatsFor(phone, true)) {
      expect(seat?.at[0]).toBeLessThan(Math.min(...seven) - 40);
    }
    for (const seating of SEATING) {
      expect(new Set(seating).size).toBe(COUNT);
    }
  });

  it("hop in arcs and arrive where they are going", () => {
    const legs = [
      ...hops([
        [0, 0],
        [100, 0],
      ]),
      ...leaps(
        [
          [100, 0],
          [100, -80],
        ],
        5
      ),
      bounce([100, -80], 5),
    ];
    const total = legs.reduce((sum, { time }) => sum + time, 0);
    const lifts = Array.from(
      { length: 200 },
      (_, step) => poseAt(legs, (total * step) / 200).lift
    );
    expect(Math.min(...lifts)).toBe(0);
    expect(Math.max(...lifts)).toBeGreaterThan(20);
    const end = poseAt(legs, total + 1);
    expect(end.isDone).toBeTruthy();
    expect(end.at).toStrictEqual([100, -80]);
  });

  it("hold the best drawing of a trick, and never breathe in step", () => {
    const held = Array.from({ length: 160 }, (_, step) =>
      trickCell(step * 10)
    ).filter(({ u }) => u === 640 + 3 * 80);
    expect(held.length * 10).toBeGreaterThanOrEqual(400);
    const row = [1, 2, 3, 4, 5, 6, 7];
    const together = Array.from({ length: 300 }, (_, step) => {
      const cells = row.map((seed) => idleCell(step * 50, seed).u);
      return cells[0] !== 0 && new Set(cells).size === 1;
    });
    expect(together.some(Boolean)).toBeFalsy();
  });
});
