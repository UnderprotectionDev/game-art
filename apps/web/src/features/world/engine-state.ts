import type { Look } from "./choices";
import { dyes } from "./colour";
import { newPad } from "./harbour-pilot";
import { createState } from "./state";

export const FORMATS = ["PNG", "Sheet", "Godot 4", "Aseprite"] as const;
export type Format = (typeof FORMATS)[number];

/** What left the app. The ship brings it to the gate a little later. */
interface Delivery {
  format: Format;
  /** Counts every order, so the harbour notices the next one. */
  sent: number;
  /** Newest revision of the owl in the app. */
  newest: number;
  /** Revision that was delivered last. */
  delivered: number;
  /** Where the art leaves the panel, in art pixels of the screen. */
  from: readonly [number, number] | null;
}

export const delivery = createState<Delivery>({
  format: "Godot 4",
  sent: 0,
  newest: 0,
  delivered: -1,
  from: null,
});

/** What stands behind the gate now. */
export const arrived = createState<{ format: Format; revision: number }>({
  format: "Godot 4",
  revision: -1,
});
/** Whether the harbour has come up over the clouds. */
export const isUp = createState<boolean>(false);
/** What the visitor does with the game behind the gate. */
export const pad = newPad();
/** Clicks on the sky, in art pixels, until the scene has answered them. */
export const taps: [number, number][] = [];
/** How far the way down to the valley has come, 0 to 1. */
export const descent = { share: 0 };

export type Plumage = Pick<Look, "owl" | "feather" | "outfit">;

/** The colours of one revision. Changes made here stay at this stop. */
export function plumage(
  revision: number,
  { owl, feather, outfit }: Plumage
): Plumage {
  if (revision === 0) {
    return { owl, feather, outfit };
  }
  if (revision < 0) {
    // The copy in the game is from before the last change on the road.
    return { owl, feather: feather === null ? 268 : null, outfit: null };
  }
  const hues = dyes.flatMap(({ hue }) =>
    hue === null || hue === feather || hue === 268 ? [] : [hue]
  );
  return { owl, feather: hues[(revision - 1) % hues.length] ?? null, outfit };
}
