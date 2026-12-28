import type { ClipOptions } from "@gameartcraft/contracts";

/** How the grey guide bends the reference in one of the four source poses.
 * Lengths are in units of about one pixel of a 28-pixel figure. */
export interface GuidePose {
  /** Moves the whole figure up, or down when negative. */
  lift?: number;
  /** Moves the body down onto the legs. */
  dip?: number;
  /** Tips the top of the figure forward, or back when negative. */
  lean?: number;
  /** Swings the feet apart; negative crosses them. */
  stride?: number;
  /** Raises the rear or front foot. */
  raise?: { foot: "rear" | "front"; by: number };
  /** Height that is left of the figure. */
  height?: number;
}

export interface MotionPreset {
  label: string;
  frames: ClipOptions["frames"];
  plays: ClipOptions["plays"];
  prompt: string;
  guide: readonly [GuidePose, GuidePose, GuidePose, GuidePose];
}

export const walkPrompt =
  "Side-view walk cycle that loops. Keep the feet on one baseline.";

/** The source poses the core marks as keyframes in a new Walk clip. */
export const walkKeyframes = [true, false, true, false] as const;

export const motionPresets: readonly MotionPreset[] = [
  {
    label: "Idle",
    frames: 4,
    plays: "loop",
    prompt:
      "Breathe gently in the ready stance. Keep both feet planted and return to the starting pose.",
    guide: [{}, { dip: 1 }, { dip: 1 }, {}],
  },
  {
    label: "Walk",
    frames: 8,
    plays: "loop",
    prompt: walkPrompt,
    guide: [
      { stride: 3, dip: 1 },
      { raise: { foot: "rear", by: 2 } },
      { stride: -3, dip: 1 },
      { raise: { foot: "front", by: 2 } },
    ],
  },
  {
    label: "Run",
    frames: 8,
    plays: "loop",
    prompt:
      "Run in place with alternating strides, a slight forward lean and a smooth return to the first pose.",
    guide: [
      { stride: 5, lean: 2, dip: 1 },
      { raise: { foot: "rear", by: 4 }, lean: 2, lift: 2 },
      { stride: -5, lean: 2, dip: 1 },
      { raise: { foot: "front", by: 4 }, lean: 2, lift: 2 },
    ],
  },
  {
    label: "Jump",
    frames: 6,
    plays: "once",
    prompt:
      "Crouch, take off, tuck the legs and land back on the original ground line.",
    guide: [{ dip: 4 }, { lift: 5 }, { lift: 7, dip: 3 }, { dip: 2 }],
  },
  {
    label: "Fall",
    frames: 4,
    plays: "loop",
    prompt:
      "Fall a short distance feet-first in a controlled descent, then recover the original stance.",
    guide: [{ lift: 7, stride: 2 }, { lift: 3, stride: 2 }, { dip: 4 }, {}],
  },
  {
    label: "Attack",
    frames: 6,
    plays: "once",
    prompt:
      "Wind up, swing the equipped weapon once, follow through, then recover to guard.",
    guide: [{ lean: -3 }, { lean: 5, stride: 3 }, { lean: 3, stride: 3 }, {}],
  },
  {
    label: "Block",
    frames: 4,
    plays: "once",
    prompt:
      "Raise the guard, absorb an impact and return to the ready position.",
    guide: [{ dip: 1 }, { lean: -3, dip: 2 }, { lean: -2, dip: 1 }, {}],
  },
  {
    label: "Cast",
    frames: 6,
    plays: "once",
    prompt:
      "Gather a small glow in one hand, release it with a gesture and return to the ready pose.",
    guide: [{ lean: -2, dip: 1 }, { lean: -1 }, { lean: 4, stride: 2 }, {}],
  },
  {
    label: "Hurt",
    frames: 4,
    plays: "once",
    prompt:
      "Recoil from a small impact, brace briefly and recover to the original pose.",
    guide: [{ lean: -4 }, { lean: -3, dip: 2 }, { dip: 1 }, {}],
  },
  {
    label: "Death",
    frames: 6,
    plays: "once",
    prompt:
      "Stagger, lose balance and collapse to the ground; keep the final pose still.",
    guide: [
      { lean: -3 },
      { lean: -6, height: 0.75 },
      { lean: -8, height: 0.45 },
      { lean: -8, height: 0.25 },
    ],
  },
];

/** A clip from before clips had names is called after its whole description.
 * When that is a preset's, the preset's name says the same. */
export function clipDisplayName(name: string) {
  return motionPresets.find(({ prompt }) => prompt === name)?.label ?? name;
}

/** The preset a motion still follows; edited words are no longer a preset. */
export function motionPreset(motion: "walk" | "custom", prompt: string) {
  return motionPresets.find((preset) =>
    motion === "walk" ? preset.label === "Walk" : preset.prompt === prompt
  );
}
