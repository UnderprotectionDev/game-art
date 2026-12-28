import type { Box } from "./village-art";

/**
 * The street, in art pixels. `x` runs from the middle of the street, `y` from
 * the soles of the folk: a roof has a negative one.
 */

export type House =
  | "wand"
  | "potion"
  | "bakery"
  | "mill"
  | "clock"
  | "inn"
  | "willow";

/** Each house on the sheet: left edge, width and height. */
export const HOUSES: Record<House, { u: number; w: number; h: number }> = {
  wand: { u: 0, w: 100, h: 106 },
  potion: { u: 100, w: 125, h: 116 },
  bakery: { u: 300, w: 107, h: 98 },
  mill: { u: 407, w: 118, h: 89 },
  clock: { u: 525, w: 85, h: 123 },
  inn: { u: 610, w: 110, h: 98 },
  willow: { u: 720, w: 96, h: 112 },
};
/** Height of the sheet; every house stands on its lower edge. */
export const SHEET = 150;
/** Where that edge, the props and the boots of the wizard are. */
export const PLINTH = -3;
export const KERB = -2;
export const BOOTS = 3;

/** Left edge of every house along the street. */
export const STREET: { house: House; x: number }[] = [
  { house: "willow", x: -478 },
  { house: "wand", x: -372 },
  { house: "potion", x: -262 },
  { house: "bakery", x: -25 },
  { house: "clock", x: 82 },
  { house: "mill", x: 167 },
  { house: "inn", x: 296 },
];
/**
 * After this much street the same houses come again. It is more than any
 * screen shows at once, so nobody meets a twin.
 */
export const LENGTH = 960;
/** The same place on the first round of houses. */
export const wrap = (x: number) =>
  ((((x + LENGTH / 2) % LENGTH) + LENGTH) % LENGTH) - LENGTH / 2;
export const leftOf = (house: House) =>
  STREET.find((entry) => entry.house === house)?.x ?? 0;

export const POSTS = [-374, -270, -137, 170, 291, 412];
export const WELL = 446;
export const POT = -56;
export const WIZARD = -100;
/**
 * One garland from the horn of the potion shop, one from the gable of the
 * bakery. Between them a lantern holds up what cannot be tied to anything.
 */
export const GARLANDS = { left: -111, right: -31, y: -64 };
export const KNOT = { x: -71, y: -91 };
/** Doors that folk use, and the ridge of the cat. */
export const POTION_DOOR = leftOf("potion") + 60;
export const RIDGE = { from: 10, to: 22, y: -87 };

/** Windows and lanterns on the sheet. Each one is lit and put out by itself. */
export const LAMPS: { house: House; box: Box; isLantern?: boolean }[] = [
  { house: "wand", box: [7, 110, 9, 13], isLantern: true },
  { house: "wand", box: [31, 120, 8, 10] },
  { house: "wand", box: [42, 95, 11, 11] },
  { house: "wand", box: [55, 82, 9, 11] },
  { house: "wand", box: [82, 112, 9, 13], isLantern: true },
  { house: "potion", box: [156, 66, 16, 16] },
  { house: "potion", box: [127, 102, 13, 21] },
  { house: "potion", box: [214, 105, 10, 13], isLantern: true },
  { house: "bakery", box: [300, 106, 11, 12], isLantern: true },
  { house: "bakery", box: [332, 79, 13, 12] },
  { house: "bakery", box: [347, 118, 10, 13] },
  { house: "bakery", box: [376, 84, 11, 14] },
  { house: "bakery", box: [365, 107, 10, 9] },
  { house: "bakery", box: [384, 108, 9, 11], isLantern: true },
  { house: "bakery", box: [396, 106, 11, 12], isLantern: true },
  { house: "mill", box: [422, 95, 10, 11], isLantern: true },
  { house: "mill", box: [432, 95, 9, 11], isLantern: true },
  { house: "mill", box: [456, 82, 11, 11] },
  { house: "mill", box: [486, 85, 10, 10] },
  { house: "mill", box: [454, 100, 14, 12] },
  { house: "clock", box: [534, 77, 11, 12], isLantern: true },
  { house: "clock", box: [548, 59, 8, 11] },
  { house: "clock", box: [564, 60, 10, 10] },
  { house: "clock", box: [582, 59, 8, 11] },
  { house: "clock", box: [593, 77, 11, 12], isLantern: true },
  { house: "inn", box: [613, 110, 8, 13], isLantern: true },
  { house: "inn", box: [625, 89, 14, 14] },
  { house: "inn", box: [672, 72, 9, 11] },
  { house: "inn", box: [652, 83, 10, 12], isLantern: true },
  { house: "inn", box: [666, 82, 10, 12], isLantern: true },
  { house: "inn", box: [684, 82, 10, 12], isLantern: true },
  { house: "inn", box: [696, 83, 10, 12], isLantern: true },
  { house: "inn", box: [671, 90, 13, 12] },
  { house: "inn", box: [639, 117, 12, 14] },
  { house: "inn", box: [694, 117, 11, 14] },
  { house: "inn", box: [655, 119, 8, 10], isLantern: true },
  { house: "inn", box: [688, 119, 8, 10], isLantern: true },
  { house: "inn", box: [705, 119, 8, 10], isLantern: true },
];

/**
 * The part of the street in the middle of a screen this wide: on a phone the
 * potion shop, the wizard and his pot.
 */
export function middleOf(width: number) {
  if (width < 260) {
    return -128;
  }
  return Math.min(22, leftOf("potion") - 4 + Math.round(width / 2));
}

export const BOXES = LAMPS.map(({ box }) => box);
