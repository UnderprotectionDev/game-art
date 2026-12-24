/** Lengths are in viewport heights so the scroll timeline survives resizes. */
export const HERO_LENGTH = 200;
export const BEAT_LENGTH = 160;
/** The last stop rests longer, so the ending never covers it. */
export const LAST_REST = 130;

export type BeatId =
  | "plan"
  | "colours"
  | "familiar"
  | "jobs"
  | "grid"
  | "change"
  | "turns"
  | "flight"
  | "tiles"
  | "hud"
  | "effects"
  | "library"
  | "batch"
  | "export";

export interface Beat {
  id: BeatId;
  /** Part of the app this stop opens; the title bar lists the same names. */
  tab: string;
  /** Side of the screen that carries the panel; the road gets the other one. */
  side: "left" | "right" | "wide";
  /** Where the wizard stands across a wide screen, 0–1. */
  focus: number;
  /** The same on a phone, where text sits above and below the road. */
  narrow: number;
  title: string;
  body: string;
}

export const beats: Beat[] = [
  {
    id: "plan",
    tab: "Project",
    side: "left",
    focus: 0.6,
    narrow: -0.08,
    title: "Write it down first.",
    body: "Start with the game, not with a prompt. Your notes become a list of the art you still need.",
  },
  {
    id: "colours",
    tab: "Art direction",
    side: "right",
    focus: 0.33,
    narrow: 1.3,
    title: "One set of colours.",
    body: "Save a palette with your project and lock it. Every picture has to use it. Switch it here and the whole lane follows.",
  },
  {
    id: "familiar",
    tab: "Generate",
    side: "left",
    focus: 0.56,
    narrow: -0.18,
    title: "Ask for an owl.",
    body: "Describe it once and compare four candidates. The one you approve stays with you for the rest of the road. AI generation needs a ChatGPT account and Codex on your Mac.",
  },
  {
    id: "jobs",
    tab: "Jobs",
    side: "wide",
    focus: 0.5,
    narrow: 0.5,
    title: "Work while it works.",
    body: "Jobs run in the background. When one slot fails, only that slot goes back in the kiln.",
  },
  {
    id: "grid",
    tab: "Edit",
    side: "right",
    focus: 0.42,
    narrow: 0.8,
    title: "Real pixels.",
    body: "AI pixel art never sits on a real grid. GameArtCraft finds the grid, rebuilds the owl at 64 × 64 and cuts out the background.",
  },
  {
    id: "change",
    tab: "Edit",
    side: "left",
    focus: 0.49,
    narrow: -0.25,
    title: "Change one thing.",
    body: "Swap a colour and its shades follow. Or mask one part and say what you want; nothing outside the mask moves.",
  },
  {
    id: "turns",
    tab: "Character",
    side: "right",
    focus: 0.29,
    narrow: 0.5,
    title: "Every side of a wizard.",
    body: "One character, eight views. The north-west one swapped his staff hand, so only that view is drawn again.",
  },
  {
    id: "flight",
    tab: "Animate",
    side: "wide",
    focus: 0.42,
    narrow: 0.3,
    title: "Teach it to fly.",
    body: "One still becomes a clip. Scrub it, slow it down, hold a frame.",
  },
  {
    id: "tiles",
    tab: "Tiles",
    side: "right",
    focus: 0.27,
    narrow: -0.5,
    title: "Paint the ground.",
    body: "Drag on the lake to raise land. Click land to sink it. Every edge finds its own tile.",
  },
  {
    id: "hud",
    tab: "HUD",
    side: "left",
    focus: 0.445,
    narrow: -0.05,
    title: "Give it a HUD.",
    body: "Frames, orbs, slots and item icons, drawn without a single letter in them. Corners stay sharp at any width.",
  },
  {
    id: "effects",
    tab: "Effects",
    side: "right",
    focus: 0.42,
    narrow: 1.3,
    title: "One spell, any ground.",
    body: "A clean cut-out has to survive snow and darkness. Check both at once and wipe the green edge away.",
  },
  {
    id: "library",
    tab: "Library",
    side: "left",
    focus: 0.5,
    narrow: -0.2,
    title: "Nothing gets lost.",
    body: "Every asset keeps its prompt, its original picture and each version you approved.",
  },
  {
    id: "batch",
    tab: "Recipes",
    side: "right",
    focus: 0.4,
    narrow: 1.3,
    title: "Approve one. Get seven.",
    body: "Save the steps you just took as a recipe. The assistant fills in the form; you press start.",
  },
  {
    id: "export",
    tab: "Export",
    side: "left",
    focus: 0.45,
    narrow: 0.1,
    title: "Off to your engine.",
    body: "Everything you draw leaves as PNGs, sprite sheets and Godot 4 resources. Point at a piece to see its size.",
  },
];

export const ZONES: Record<string, string> = {
  meadow: "Empty meadow",
  lane: "Inkwell Lane",
  ember: "Kiln Row",
  snow: "Stargazer Ridge",
  garden: "Glasshouse Garden",
  sands: "Sundial Sands",
  court: "Academy Court",
  marsh: "Moonmarsh",
  cavern: "Crystal Cavern",
  night: "Night Library",
  dawn: "Courier Hill",
};
