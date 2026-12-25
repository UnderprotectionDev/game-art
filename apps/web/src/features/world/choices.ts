import type { BeatId } from "./beats";
import type { OutfitId } from "./outfits";
import { speedOf } from "./owl-clips";
import type { Clip } from "./owl-clips";
import type { PaletteId } from "./palettes";
import { createState, useShared } from "./state";

/** How the world looks. The scroll sets it until the visitor does. */
export interface Look {
  /** Which of the four candidates was approved, 0–3. */
  owl: number;
  /** Feather hue in degrees; `null` keeps the drawn brown. */
  feather: number | null;
  /** What the owl wears wherever it appears; `null` is nothing. */
  outfit: OutfitId | null;
  /** Palette the lane is mapped to; `null` keeps the drawn colours. */
  palette: PaletteId | null;
  /** The sample of the familiar recipe. */
  approved: boolean;
  /** The failed slot of the job goes back into the kiln. */
  retried: boolean;
  /** The rejected view of the wizard is drawn again. */
  turned: boolean;
  /** The interface kit is finished, so the page wears it. */
  kit: boolean;
}

export type SlotState = "Waiting" | "Running" | "Verified" | "Failed";

export type SkinId = "brass" | "silver" | "jade";

export interface Play {
  clip: Clip;
  /** Frame the visitor holds; `null` plays the clip. */
  frame: number | null;
  /** Frames per second. */
  speed: number;
  /** Spell the wizard casts, by its slot in the action bar. */
  spell: number;
  /** The map and both test grounds share one spell playback clock. */
  spellFrame: number | null;
  spellStart: number;
  /** View the wizard holds on the sundial; `null` keeps him turning. */
  facing: number | null;
  /** Whether the effect on test has lost its green edge. */
  isClean: boolean;
  /** Finish of the interface kit. */
  skin: SkinId;
  /** `null` opens the bag at the HUD stop only. */
  bag: boolean | null;
}

/** One cut-out of the prop atlas. */
export interface Cut {
  u: number;
  v: number;
  w: number;
  h: number;
}

/** What the map reports back, so the panels can follow it. */
export interface Shown {
  /** Frame of the picked clip that plays now; -1 until it begins. */
  frame: number;
  /** Familiars that have arrived so far. */
  arrived: number;
  /** The four slots of the running job. */
  slots: SlotState[];
  /** Region the wizard stands in. */
  zone: string;
  /** Export piece under the pointer, in CSS pixels. */
  piece: { name: string; w: number; h: number; x: number; y: number } | null;
}

export const scrolled = createState<Look>({
  owl: 0,
  feather: null,
  outfit: null,
  palette: null,
  approved: false,
  retried: false,
  turned: false,
  kit: false,
});
export const picked = createState<Partial<Look>>({});
export const play = createState<Play>({
  clip: "fly",
  frame: null,
  speed: speedOf("fly"),
  spell: 0,
  spellFrame: null,
  spellStart: 0,
  facing: null,
  isClean: true,
  skin: "brass",
  bag: null,
});
export const shown = createState<Shown>({
  frame: 0,
  arrived: 0,
  slots: ["Waiting", "Waiting", "Waiting", "Waiting"],
  zone: "meadow",
  piece: null,
});
/** Section the scroll has reached. */
export const here = createState<string>("");
/** Furthest stop the visitor has seen, as an index into the beats. */
export const reached = createState(-1);
/** How far along the road the wizard is, in stops. */
export const travel = createState(0);
/** Skills on the bar; the potion has the slot after them. */
export const SPELLS = 8;
/** When each spell, and then the potion, was last used on the page clock. */
export const casts = createState<number[]>(
  Array.from({ length: SPELLS + 1 }, () => -1e6)
);
/** A button of the action bar that was pressed; the map answers it. */
export const cue = createState<{ id: number; act: number | "owl" }>({
  id: 0,
  act: 0,
});
/** Part of the kit that is pointed at in the list. */
export const lit = createState<string | null>(null);
/** Piece of the story that is pointed at, on the board or on the map table. */
export const plotted = createState<BeatId | null>(null);
export const mapTarget = createState<boolean | BeatId>(false);
/** The panels work; until then they are plain HTML. */
export const isLive = createState<boolean>(false);

/** Largest cut-out of every kind; empty until the map has loaded. */
export const cuts = createState<Partial<Record<string, Cut>>>({});

export function pick(next: Partial<Look>) {
  picked.setState((current) => ({ ...current, ...next }));
}

export function change(next: Partial<Play>) {
  play.setState((current) => ({ ...current, ...next }));
}

/**
 * What was tried at one stop stays there: the palette of the village, the kit
 * and the bag. Explicit owl edits travel with the owl.
 */
export function leave(section: string) {
  const { palette, kit, ...rest } = picked.state;
  if (section === "colours" && palette !== undefined) {
    picked.setState(() => (kit === undefined ? rest : { ...rest, kit }));
  } else if (section === "hud" && kit !== undefined) {
    picked.setState(() =>
      palette === undefined ? rest : { ...rest, palette }
    );
  }
  const hasBag = section === "hud" || section === "effects";
  if (hasBag && play.state.bag !== null) {
    change({ bag: null });
  }
}

export function currentLook(): Look {
  return { ...scrolled.state, ...picked.state };
}

/** One part of the look: the visitor's pick, or what the scroll reached. */
export function useLook<Key extends keyof Look>(key: Key): Look[Key] {
  // A picked `null` is a real choice, so only a missing one falls back.
  const isOwn = useShared(picked, (state) => key in state);
  const own = useShared(picked, (state) => state[key]);
  const walked = useShared(scrolled, (state) => state[key]);
  return isOwn && own !== undefined ? own : walked;
}
