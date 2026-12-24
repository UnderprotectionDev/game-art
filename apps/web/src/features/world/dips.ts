import type { PaletteId } from "./colour";

/** Palettes and feather hues the scroll goes through; `null` is as drawn. */
export const INKS: (PaletteId | null)[] = [
  null,
  "harvest",
  "snowfall",
  "moonlit",
];
export const DIPS = [null, 268, 188, 350];

/** Palette the scroll shows at a point in the lane. */
export function inkAt(ink: number) {
  return INKS[Math.round(ink)] ?? null;
}

/** Feather hue the scroll dips the owl into. */
export function dipAt(dye: number) {
  return DIPS[Math.round(dye)] ?? null;
}
