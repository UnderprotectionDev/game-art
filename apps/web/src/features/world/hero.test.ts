import { describe, expect, it } from "vitest";

import {
  canLearn,
  changesOf,
  hit,
  learn,
  levelAt,
  move,
  newHero,
  numbersOf,
  place,
  planCast,
  pointsLeft,
  statsOf,
  take,
  talentsLeft,
  wear,
} from "./hero";

const LEVEL = 10;

describe("levels", () => {
  it("counts the road and the hits together", () => {
    expect(levelAt(9, 0)).toStrictEqual({ level: 10, share: 0 });
    expect(levelAt(9.5, 50)).toStrictEqual({ level: 11, share: 0 });
  });

  it("hands out points for every new level", () => {
    const hero = newHero();
    expect(pointsLeft(hero, LEVEL + 1)).toBe(pointsLeft(hero, LEVEL) + 2);
    expect(talentsLeft(hero, LEVEL + 1)).toBe(talentsLeft(hero, LEVEL) + 1);
  });
});

describe("attributes", () => {
  it("each one moves its own number", () => {
    const hero = newHero();
    const before = numbersOf(hero);
    const raised = (id: Parameters<typeof place>[1]) =>
      numbersOf(place(hero, id, 1, LEVEL));
    expect(raised("str").power).toBeGreaterThan(before.power);
    expect(raised("dex").cooldown).toBeLessThan(before.cooldown);
    expect(raised("int").mana).toBeGreaterThan(before.mana);
    expect(raised("vit").life).toBeGreaterThan(before.life);
    expect(raised("lck").critical).toBeGreaterThan(before.critical);
  });

  it("spends no more than there is and takes only placed points back", () => {
    let hero = newHero();
    expect(place(hero, "str", -1, LEVEL)).toBe(hero);
    for (let turn = 0; turn < 9; turn += 1) {
      hero = place(hero, "lck", 1, LEVEL);
    }
    expect(hero.placed.lck).toBe(5);
    expect(pointsLeft(hero, LEVEL)).toBe(0);
  });
});

describe("clothes", () => {
  it("wearing a piece swaps it with the old one and changes the numbers", () => {
    const hero = newHero();
    const pocket = hero.pockets.findIndex((stack) => stack?.id === "wand");
    const next = wear(hero, pocket);
    expect(next.worn.main).toBe("wand");
    expect(next.pockets[pocket]).toStrictEqual({ id: "staff" });
    expect(statsOf(next).int).toBe(statsOf(hero).int - 4);
    expect(statsOf(next).dex).toBe(statsOf(hero).dex + 5);
  });

  it("tells what would change before it is worn", () => {
    expect(changesOf(newHero(), "wand")).toStrictEqual([
      { id: "dex", by: 5 },
      { id: "int", by: -4 },
      { id: "lck", by: 3 },
    ]);
  });

  it("refuses a place where the piece does not fit", () => {
    const hero = newHero();
    expect(move(hero, 0, "head")).toBe(hero);
    expect(move(hero, "head", "feet")).toBe(hero);
  });

  it("empties a pocket with the last piece", () => {
    const hero = newHero();
    const pocket = hero.pockets.findIndex((stack) => stack?.id === "scroll");
    expect(take(hero, pocket).pockets[pocket]?.count).toBe(1);
    expect(take(take(hero, pocket), pocket).pockets[pocket]).toBeNull();
  });
});

describe("talents", () => {
  it("opens a node only after one above it", () => {
    const hero = newHero();
    expect(canLearn(hero, "chain", LEVEL)).toBeTruthy();
    expect(canLearn(hero, "echo", LEVEL)).toBeFalsy();
    const grown = learn(hero, "bloom", LEVEL);
    expect(canLearn(grown, "echo", LEVEL)).toBeTruthy();
  });

  it("stops at the last rank", () => {
    const hero = learn(newHero(), "fork", LEVEL);
    expect(hero.ranks.fork).toBe(2);
    expect(learn(hero, "fork", LEVEL)).toBe(hero);
  });

  it("changes what a cast sets off", () => {
    const { ranks } = newHero();
    expect(planCast(ranks, 1).forks).toBe(1);
    const late = { ...ranks, tempest: 1 };
    expect(planCast(late, 1).finale).toStrictEqual([]);
    expect(planCast(late, 3).finale).toHaveLength(4);
    expect(planCast(late, 1, "tempest").finale).toHaveLength(4);
  });
});

describe("hits", () => {
  it("a golden one counts twice", () => {
    const numbers = { power: 40, critical: 0.5 };
    expect(hit(numbers, 1, 0.9, 0.5)).toStrictEqual({
      amount: 40,
      isGold: false,
    });
    expect(hit(numbers, 1, 0.1, 0.5)).toStrictEqual({
      amount: 80,
      isGold: true,
    });
  });
});
