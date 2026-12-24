import type { BeatId } from "./beats";
import type { PaletteId } from "./colour";
import { createState, useShared } from "./state";

export const clips = [
  { id: "fly", name: "Fly", pose: 0 },
  { id: "carry", name: "Carry", pose: 2 },
  { id: "rest", name: "Rest", pose: 2 },
  { id: "dive", name: "Dive", pose: 4 },
  { id: "blink", name: "Blink", pose: 2 },
  { id: "ice", name: "Ice cast", pose: 4 },
] as const;
export type Clip = (typeof clips)[number]["id"];

/** Paired idle and flight rows, then one row per owl for each action. */
export function clipRow(clip: Clip, owl: number) {
  return {
    rest: owl * 2,
    fly: owl * 2 + 1,
    carry: 8 + owl,
    dive: 12 + owl,
    blink: 16 + owl,
    ice: 20 + owl,
  }[clip];
}

/** How the world looks. The scroll sets it until the visitor does. */
export interface Look {
  /** Which of the four candidates was approved, 0–3. */
  owl: number;
  /** Feather hue in degrees; `null` keeps the drawn brown. */
  feather: number | null;
  /** Bag hue in degrees; `null` keeps the drawn leather. */
  bag: number | null;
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

/** The asset on the pedestal: a kind in the prop atlas, or a figure. */
export interface OnShow {
  sheet: "owls" | "exhibits";
  row: number;
}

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
  onShow: OnShow;
  /** Times the export was delivered or shown in another format. */
  sent: number;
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
  /** Frame of the clip that plays now. */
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
  bag: null,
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
  speed: 10,
  spell: 0,
  spellFrame: null,
  spellStart: 0,
  facing: null,
  isClean: true,
  skin: "brass",
  bag: null,
  onShow: { sheet: "owls", row: 0 },
  sent: 0,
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
/** When each spell, and then the potion, was last used on the page clock. */
export const casts = createState<number[]>([-1e6, -1e6, -1e6, -1e6, -1e6]);
/** A button of the action bar that was pressed; the map answers it. */
export const cue = createState<{ id: number; act: number | "owl" }>({
  id: 0,
  act: 0,
});
/** Part of the kit that is pointed at in the list. */
export const lit = createState<string | null>(null);
export const mapTarget = createState<boolean | BeatId>(false);
/** The panels work; until then they are plain HTML. */
export const isLive = createState<boolean>(false);

/** A spell needs this long before it is ready again. */
const COOLDOWN = 2600;
const COST = 17;
/** Mana that comes back every millisecond. */
const REGROWTH = 0.0115;
let mana = { level: 100, at: 0 };

/** Mana left at a moment, 0–100. */
export function manaAt(time: number) {
  const grown = Math.max(0, time - mana.at) * REGROWTH;
  return Math.min(100, mana.level + grown);
}

/** Largest cut-out of every kind; empty until the map has loaded. */
export const cuts = createState<Partial<Record<string, Cut>>>({});

export function pick(next: Partial<Look>) {
  picked.setState((current) => ({ ...current, ...next }));
}

/** The palette previews the village. Explicit owl edits travel with the owl. */
export function leave(section: string) {
  const { palette, ...rest } = picked.state;
  if (section === "colours" && palette !== undefined) {
    picked.setState(() => rest);
  }
}

export function change(next: Partial<Play>) {
  play.setState((current) => ({ ...current, ...next }));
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

function startCooldown(slot: number, time: number) {
  casts.setState((current) =>
    current.map((at, index) => (index === slot ? time : at))
  );
}

/** Casts when the spell is ready and paid for, and starts its cooldown. */
export function spend(spell: number, time: number) {
  const level = manaAt(time);
  if (time - (casts.state[spell] ?? 0) < COOLDOWN || level < COST) {
    return false;
  }
  mana = { level: level - COST, at: time };
  startCooldown(spell, time);
  return true;
}

/** The potion fills the blue orb again. */
export function drink(time: number) {
  mana = { level: 100, at: time };
  startCooldown(4, time);
}
