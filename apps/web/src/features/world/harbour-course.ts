import type { Game } from "./harbour-game";

/** What stands on the way, by the middle of its foot. */
type PropKind =
  | "apple"
  | "blossom"
  | "house"
  | "mill"
  | "castle"
  | "bush"
  | "flag"
  | "bridge"
  | "shelf"
  | "spring"
  | "chest";
export interface Prop {
  kind: PropKind;
  x: number;
  up: number;
}
export interface Coin {
  x: number;
  up: number;
  takenAt: number | null;
}

const prop = (kind: PropKind, x: number, up = 0): Prop => ({ kind, x, up });

export const START = 46;
export const GOAL = 782;
/** End of the way; the castle stands right before it. */
export const END = 880;
/** Water: the first one lies under a bridge, the second one has to be jumped. */
export const WATER = [
  { from: 128, to: 176, isBridged: true },
  { from: 480, to: 512, isBridged: false },
] as const;
/** Ledges to stand on, by their middle. */
export const SHELF = { w: 48, up: 38 };
export const SLOTS = [402] as const;
export const SPRING = 560;
export const CHEST = 716;

export const PROPS: Prop[] = [
  prop("apple", 24),
  prop("bridge", 152, 7),
  prop("mill", 205),
  prop("bush", 240),
  prop("house", 330),
  prop("shelf", SLOTS[0], SHELF.up),
  prop("blossom", 446),
  prop("spring", SPRING),
  prop("bush", 610),
  prop("apple", 664),
  prop("chest", CHEST),
  prop("flag", GOAL),
  prop("castle", 836),
];

const bow = (x: number, up: number, rise: number, count: number, gap = 20) =>
  Array.from({ length: count }, (_, index) => ({
    x: x + index * gap,
    up: Math.round(up + Math.sin((index / (count - 1)) * Math.PI) * rise),
    takenAt: null,
  }));

export const coins = (): Coin[] => [
  ...bow(82, 24, 30, 4),
  ...bow(214, 14, 0, 3),
  ...bow(386, SHELF.up + 16, 0, 3, 16),
  ...bow(470, 30, 22, 4, 18),
  ...bow(566, 52, 20, 5, 18),
  ...bow(640, 14, 0, 3),
];
/** Ways of the slimes. */
export const slimeWays = [
  { from: 262, to: 306 },
  { from: 600, to: 640 },
] as const;

export const isGap = (x: number) =>
  WATER.some(({ from, to, isBridged }) => !isBridged && x > from && x < to);

/** Coins that hang too high to run through. */
export const coinsAhead = ({ coins: left, hero }: Game, reach: number) =>
  left.some(
    ({ x, up, takenAt }) =>
      takenAt === null && up > 32 && x > hero.x + 14 && x < hero.x + reach
  );
