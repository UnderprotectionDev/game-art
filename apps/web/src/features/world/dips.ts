import type { OutfitId } from "./outfits";
import type { PaletteId } from "./palettes";

/** Palettes and feather hues the scroll goes through; `null` is as drawn. */
export const INKS: (PaletteId | null)[] = [null, "farm", "frost", "autumn"];
export const DIPS = [null, 268, 188, 350];
/** Outfits the owl tries on before the visitor picks one. */
const TRIES: (OutfitId | null)[] = [null, "hat", "cape"];

/** Palette the scroll shows at a point in the lane. */
export function inkAt(ink: number) {
  return INKS[Math.round(ink)] ?? null;
}

/** Outfit the scroll has put on the owl. */
export function outfitAt(wish: number) {
  return TRIES[Math.round(wish)] ?? null;
}

/** Feather hue the scroll dips the owl into. */
export function dipAt(dye: number) {
  return DIPS[Math.round(dye)] ?? null;
}
