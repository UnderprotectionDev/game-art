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
    focus: 0.54,
    narrow: -0.16,
    title: "Map your story.",
    body: "Select a highlighted phrase to find its workshop on the map.",
  },
  {
    id: "colours",
    tab: "Art direction",
    side: "right",
    focus: 0.33,
    narrow: 1.3,
    title: "Colour the village.",
    body: "Pick a palette and the whole village changes season.",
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
    body: "Move the lens over the owl. Inside the circle, the pink backdrop is gone and every pixel fits a 64 × 64 grid.",
  },
  {
    id: "change",
    tab: "Edit",
    side: "left",
    focus: 0.49,
    narrow: -0.25,
    title: "Make it yours.",
    body: "Pick a plumage, then dye one detail. Your owl keeps both colours on the road and in every animation.",
  },
  {
    id: "turns",
    tab: "Character",
    side: "right",
    focus: 0.29,
    narrow: 0.5,
    title: "Every side of a wizard.",
    body: "Turn the wizard. Can you spot the misplaced staff?",
  },
  {
    id: "flight",
    tab: "Animate",
    side: "wide",
    focus: 0.42,
    narrow: 0.3,
    title: "Teach it to fly.",
    body: "Try a dive, blink through a portal or cast ice. Pick a frame to pause the action.",
  },
  {
    id: "tiles",
    tab: "Tiles",
    side: "right",
    focus: 0.27,
    narrow: -0.24,
    title: "Paint the ground.",
    body: "Drag to build an island. Select Erase to carve out a river.",
  },
  {
    id: "hud",
    tab: "HUD",
    side: "left",
    focus: 0.445,
    narrow: -0.05,
    title: "Give it a HUD.",
    body: "Cast with keys 1–4 or move items between pockets.",
  },
  {
    id: "effects",
    tab: "Effects",
    side: "right",
    focus: 0.42,
    narrow: 0.9,
    title: "Choose your magic.",
    body: "Try a spell on snow and stone. Pick a frame to pause it on the map.",
  },
  {
    id: "library",
    tab: "Library",
    side: "left",
    focus: 0.5,
    narrow: -0.2,
    title: "Nothing gets lost.",
    body: "Pick an exhibit for the pedestal. The owl keeps its past versions.",
  },
  {
    id: "batch",
    tab: "Recipes",
    side: "right",
    focus: 0.49,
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
    body: "Choose an export format. Hover over cargo to inspect it.",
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
