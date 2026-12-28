/** Everything the owl can do, in the order of the buttons of the clip editor. */
export const clips = [
  { id: "fly", name: "Fly", pose: 1 },
  { id: "glide", name: "Glide", pose: 3 },
  { id: "carry", name: "Carry", pose: 1 },
  { id: "dive", name: "Dive", pose: 5 },
  { id: "loop", name: "Loop", pose: 3 },
  { id: "roll", name: "Roll", pose: 7 },
  { id: "land", name: "Land", pose: 5 },
  { id: "takeoff", name: "Take off", pose: 6 },
  { id: "hoot", name: "Hoot", pose: 4 },
  { id: "blink", name: "Blink", pose: 7 },
  { id: "ice", name: "Ice cast", pose: 7 },
  { id: "rest", name: "Rest", pose: 0 },
] as const;
export type Clip = (typeof clips)[number]["id"];

/** Edge of one drawing. */
export const BIRD = 64;
/** Drawings in every clip but the rest, which breathes in four. */
export const FRAMES = 12;
export const lengthOf = (clip: Clip) => (clip === "rest" ? 4 : FRAMES);
export const poseOf = (clip: Clip) =>
  clips.find(({ id }) => id === clip)?.pose ?? 0;

/** Milliseconds a drawing stands when nobody has set the frames per second. */
export const PACE: Record<Clip, number> = {
  fly: 70,
  glide: 105,
  carry: 80,
  dive: 75,
  roll: 75,
  loop: 85,
  land: 90,
  takeoff: 75,
  hoot: 100,
  blink: 90,
  ice: 82,
  rest: 240,
};
export const speedOf = (clip: Clip) => Math.round(1000 / PACE[clip]);

/** Drawn bodies from the side, one row each. */
const BODIES = [
  "fly",
  "glide",
  "carry",
  "dive",
  "roll",
  "loop",
  "brake",
  "takeoff",
  "cast",
  "hoot",
] as const;
export type Body = (typeof BODIES)[number] | "sit";
/** The spells are bodies of other clips with a flash over them. */
const BODY_OF: Partial<Record<Clip, Body>> = {
  land: "brake",
  blink: "glide",
  ice: "cast",
  rest: "sit",
};
export const bodyOf = (clip: Clip): Body =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Every clip without an entry has a body of its own name.
  BODY_OF[clip] ?? (clip as Body);
export const bodyIndex = (body: Body) =>
  body === "sit" ? -1 : BODIES.indexOf(body);

/** Rows of `owls.webp`: sitting and flying of all four, then the rest. */
const PAIRED = 8;
const OTHERS = BODIES.length - 1;
export const SHEET = {
  width: BIRD * FRAMES,
  height: (PAIRED + OTHERS) * BIRD,
  paired: PAIRED * BIRD,
  others: OTHERS * BIRD,
};
/** First pixel row of the other clips of one owl, in the file. */
export const othersOf = (owl: number) => (PAIRED + owl * OTHERS) * BIRD;

/** Row of a body on the sheet of one owl that `owlSheet` makes. */
export function rowOf(body: Body, owl: number) {
  if (body === "sit") {
    return owl * 2;
  }
  return body === "fly" ? owl * 2 + 1 : PAIRED - 1 + bodyIndex(body);
}

/** Drawings of `owl-magic.webp` over a clip; -1 is none. */
const MAGIC: Partial<
  Record<Clip, { row: number; frames: number[]; at: [number, number] }>
> = {
  blink: { row: 0, frames: [0, 1, 2, 3, 4, 4, 3, 2, 5, 6, 7, -1], at: [0, 0] },
  ice: {
    row: 1,
    frames: [-1, 0, 0, 1, 1, 2, 3, 4, 5, 6, 7, -1],
    at: [12, 2],
  },
};
export function magicOf(clip: Clip, frame: number) {
  const magic = MAGIC[clip];
  const drawn = magic?.frames[frame] ?? -1;
  return magic && drawn >= 0
    ? { row: magic.row, frame: drawn, at: magic.at }
    : null;
}
/** Drawings of the blink without an owl: it is between two places. */
export const LEAP = { from: 3, to: 5, until: 6 } as const;
export const isGone = (clip: Clip, frame: number) =>
  clip === "blink" && frame >= LEAP.from && frame <= LEAP.until;
