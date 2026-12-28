import type { Point } from "./route";
import { createState } from "./state";

/** Part of the hue circle that a Revision paints anew. */
export interface Swap {
  from: number;
  to: number;
  hue: number;
  /** Paler colours than this stay as they are. */
  above: number;
}

export interface Asset {
  name: string;
  tag: string;
  prompt: string;
  size: string;
  /** Row in `exhibits.webp`; the owl that came along has none. */
  row: number | null;
  /** Figure in the row of miniatures. */
  mini: number;
  /** The day of the Source and of each Revision. */
  days: [string, string, string];
  /** The words that asked for the second Revision. */
  edit: string;
  swap: Swap | null;
}

/** In the order of the niches: the tower from the top, then the wing. */
export const assets: Asset[] = [
  {
    name: "Orrery",
    tag: "Treasure",
    prompt: "A brass orrery with rings around a blue crystal planet",
    size: "57 × 59",
    row: 1,
    mini: 1,
    days: ["2 Sep", "3 Sep", "19 Oct"],
    edit: "Make the planet red",
    swap: { from: 190, to: 250, hue: 352, above: 0.3 },
  },
  {
    name: "Star shield",
    tag: "Treasure",
    prompt: "A blue enamel shield with a gold star and two small wings",
    size: "68 × 48",
    row: 4,
    mini: 4,
    days: ["5 Sep", "5 Sep", "8 Nov"],
    edit: "Try red enamel",
    swap: { from: 195, to: 262, hue: 350, above: 0.3 },
  },
  {
    name: "Moon harp",
    tag: "Treasure",
    prompt: "A harp shaped like a crescent moon with violet strings",
    size: "57 × 59",
    row: 7,
    mini: 7,
    days: ["11 Sep", "12 Sep", "2 Dec"],
    edit: "Give it teal strings",
    swap: { from: 240, to: 320, hue: 176, above: 0.24 },
  },
  {
    name: "Frost crystal",
    tag: "Nature",
    prompt: "A cluster of ice crystals held by a gold crown",
    size: "53 × 59",
    row: 6,
    mini: 6,
    days: ["14 Sep", "14 Sep", "21 Nov"],
    edit: "Turn the ice violet",
    swap: { from: 185, to: 250, hue: 284, above: 0.3 },
  },
  {
    name: "Astronomer",
    tag: "Characters",
    prompt: "A tall astronomer in a midnight cloak with a fur collar",
    size: "48 × 62",
    row: 9,
    mini: 9,
    days: ["20 Sep", "22 Sep", "4 Nov"],
    edit: "Green from head to toe",
    swap: { from: 215, to: 285, hue: 152, above: 0.2 },
  },
  {
    name: "Courier owl",
    tag: "Characters",
    prompt: "A courier owl with heavy brows and a small leather bag",
    size: "64 × 64",
    row: null,
    mini: 11,
    days: ["1 Oct", "1 Oct", "Today"],
    edit: "Teal feathers and a gold trim",
    swap: null,
  },
  {
    name: "Rune sword",
    tag: "Treasure",
    prompt: "A glowing blade with carved runes, stuck in a mossy stone",
    size: "59 × 63",
    row: 3,
    mini: 3,
    days: ["3 Oct", "4 Oct", "30 Nov"],
    edit: "Make the runes burn red",
    swap: { from: 175, to: 235, hue: 8, above: 0.35 },
  },
  {
    name: "Phoenix egg",
    tag: "Treasure",
    prompt: "A cracked phoenix egg with fire inside, in a nest of thorns",
    size: "65 × 58",
    row: 0,
    mini: 0,
    days: ["6 Oct", "7 Oct", "9 Dec"],
    edit: "Turn it into an ice phoenix",
    swap: { from: 12, to: 62, hue: 205, above: 0.78 },
  },
  {
    name: "Treasure chest",
    tag: "Treasure",
    prompt: "An open chest full of gold and gems, a silk scarf over the edge",
    size: "65 × 57",
    row: 5,
    mini: 5,
    days: ["10 Oct", "10 Oct", "27 Nov"],
    edit: "Teal velvet and scarf",
    swap: { from: 262, to: 330, hue: 176, above: 0.24 },
  },
  {
    name: "Molten heart",
    tag: "Nature",
    prompt: "A dark geode split open, a glowing heart of lava inside",
    size: "63 × 55",
    row: 2,
    mini: 2,
    days: ["15 Oct", "16 Oct", "11 Dec"],
    edit: "Cool the lava to blue",
    swap: { from: 0, to: 62, hue: 200, above: 0.6 },
  },
  {
    name: "Herbalist",
    tag: "Characters",
    prompt: "A cheerful herbalist in a wide straw hat with a potted sprout",
    size: "53 × 63",
    row: 10,
    mini: 10,
    days: ["18 Oct", "19 Oct", "14 Dec"],
    edit: "A blue dress",
    swap: { from: 62, to: 170, hue: 214, above: 0.2 },
  },
  {
    name: "Obsidian dragon",
    tag: "Nature",
    prompt: "The skull of a black glass dragon with glowing ember eyes",
    size: "65 × 57",
    row: 8,
    mini: 8,
    days: ["24 Oct", "25 Oct", "16 Dec"],
    edit: "Make the embers green",
    swap: { from: 0, to: 62, hue: 128, above: 0.6 },
  },
];

export const PICTURES = ["Source", "Revision 1", "Revision 2"] as const;
export const LATEST = PICTURES.length - 1;

/** The assets with a word in their name, tag or prompt. */
export function matching(text: string) {
  const word = text.trim().toLowerCase();
  return assets.filter(({ name, tag, prompt }) =>
    `${name} ${tag} ${prompt}`.toLowerCase().includes(word)
  );
}

export interface Archive {
  /** Index into the assets. */
  open: number;
  picture: number;
  word: string;
  /** When the asset on show was last thrown in the fire, and from where. */
  thrown: { at: number; from: Point } | null;
  /** The asset in the visitor's hand, in world pixels. */
  held: Point | null;
  /** Where it was let go of beside the fire. */
  dropped: { at: number; from: Point } | null;
}

export const archive = createState<Archive>({
  open: 5,
  picture: LATEST,
  word: "",
  thrown: null,
  held: null,
  dropped: null,
});

function set(next: Partial<Archive>) {
  archive.setState((current) => ({ ...current, ...next }));
}

export function openAsset(open: number) {
  set({ open, picture: LATEST, thrown: null, held: null, dropped: null });
}

export function showPicture(picture: number) {
  set({ picture, thrown: null, held: null, dropped: null });
}

/** Narrows the shelves; what is on show always answers to the word. */
export function search(word: string) {
  const found = matching(word);
  const shown = assets.at(archive.state.open);
  const first = found.at(0);
  set({ word });
  if (shown && first && !found.includes(shown)) {
    openAsset(assets.indexOf(first));
  }
}

/** Milliseconds after the throw. */
export const FIRE = {
  /** It lands in the flames. */
  lit: 520,
  /** Nothing is left of it. */
  ash: 1750,
  /** The phoenix leaves its perch. */
  dive: 2150,
  /** It wakes in the ashes, and flies up with the asset. */
  rise: 2600,
  /** It lets go over the frame. */
  back: 4450,
  /** The bird sits again. */
  end: 5700,
} as const;
/** One frame lights after the other. */
export const RELIGHT = 260;

export const isBurning = (time: number) => {
  const { thrown } = archive.state;
  return thrown !== null && time - thrown.at < FIRE.back;
};

export const HALL = { x: 346, y: 4842, w: 256, h: 196 };
export const HEARTH: Point = [474, 5026];
export const FRAME = { w: 72, h: 88, base: 5124 };

/** Middle of a standing frame; they move together on a phone. */
export function frameAt(picture: number, width: number): Point {
  return [HEARTH[0] + (picture - 1) * (width < 230 ? 63 : 71), FRAME.base];
}

export type Cell = [x: number, y: number, w: number, h: number];
/** The niches inside the hall, in the order of the assets. */
export const NICHES: Cell[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(
  (index) => {
    const isWing = index > 7;
    const row = isWing
      ? Math.floor((index - 8) / 2) + 2
      : Math.floor(index / 2);
    return [(isWing ? 173 : 6) + (index % 2) * 42, 26 + row * 42, 36, 36];
  }
);

export type Spot =
  | { kind: "niche"; index: number }
  | { kind: "frame"; index: number }
  | { kind: "hearth" };

/** What stands at a point of the map; the frames stand in front. */
export function spotAt(x: number, y: number, width: number): Spot | null {
  for (const index of PICTURES.keys()) {
    const [middle, base] = frameAt(index, width);
    if (Math.abs(x - middle) < 31 && y > base - FRAME.h && y < base) {
      return { kind: "frame", index };
    }
  }
  const niche = NICHES.findIndex(
    ([left, top, w, h]) =>
      x >= HALL.x + left - 2 &&
      x <= HALL.x + left + w + 2 &&
      y >= HALL.y + top - 3 &&
      y <= HALL.y + top + h + 3
  );
  if (niche !== -1) {
    return { kind: "niche", index: niche };
  }
  const isHearth =
    Math.abs(x - HEARTH[0]) < 38 && y > HEARTH[1] - 110 && y < HEARTH[1] + 10;
  return isHearth ? { kind: "hearth" } : null;
}

/** Throws the asset on show in the fire, from its frame or from the hand. */
export function throwIn(from?: Point) {
  const { open, picture } = archive.state;
  const now = performance.now();
  if (!assets.at(open) || isBurning(now)) {
    return;
  }
  const [x, y] = frameAt(picture, Number.POSITIVE_INFINITY);
  set({
    thrown: { at: now, from: from ?? [x, y - 16] },
    held: null,
    dropped: null,
  });
}

export function hold(at: Point) {
  set({ held: at, thrown: null, dropped: null });
}

/** Lets go: over the fire it burns, anywhere else it flies back. */
export function letGo(at: Point) {
  const isOver =
    Math.abs(at[0] - HEARTH[0]) < 46 && Math.abs(at[1] - HEARTH[1] + 40) < 62;
  if (isOver) {
    throwIn(at);
  } else {
    set({ held: null, dropped: { at: performance.now(), from: at } });
  }
}
