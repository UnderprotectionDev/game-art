/** Lengths are in viewport heights so the scroll timeline survives resizes. */
export const HERO_LENGTH = 200;
export const BEAT_LENGTH = 160;
/** The last stop rests longer, so the ending never covers it. */
export const LAST_REST = 130;
/** The flight crosses four lands and needs the room. */
const FLIGHT_LENGTH = 420;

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
  /** Share of a phone's height by which the map sits lower at this stop. */
  drop?: number;
  /** The same on a short wide screen. */
  low?: number;
  title: string;
  body: string;
  /** The same for a phone, where the bag and the keys are missing. */
  brief?: string;
}

export const beats: Beat[] = [
  {
    id: "plan",
    tab: "Project",
    side: "left",
    focus: 0.68,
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
    body: "Pick a palette and the whole village follows.",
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
    focus: 0.54,
    narrow: 0.1,
    drop: 0.06,
    title: "Work while it works.",
    body: "Jobs run in the background. When one slot fails, only that slot goes back in the kiln.",
  },
  {
    id: "grid",
    tab: "Edit",
    side: "left",
    focus: 0.42,
    narrow: -0.14,
    drop: 0.08,
    title: "Real pixels.",
    body: "The owl is frozen in a picture that only looks like pixel art. Wipe the glass and every pixel snaps to a real 64 × 64 grid.",
  },
  {
    id: "change",
    tab: "Edit",
    side: "left",
    focus: 0.46,
    narrow: -0.28,
    drop: -0.16,
    title: "Make it yours.",
    body: "Pour a dye, then pick an outfit. Your owl wears both on the road and in every animation.",
  },
  {
    id: "turns",
    tab: "Character",
    side: "right",
    focus: 0.315,
    narrow: 0.5,
    drop: 0.045,
    low: 0.08,
    title: "Every side of a wizard.",
    body: "Turn the wizard. Can you spot the misplaced staff?",
    brief: "Tap a view. Can you spot the misplaced staff?",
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
    brief: "Tap to build an island. Select Erase to carve out a river.",
  },
  {
    id: "hud",
    tab: "HUD",
    side: "left",
    focus: 0.445,
    narrow: -0.05,
    title: "Give it a HUD.",
    body: "Cast with keys 1–8. Wear new things, raise a stat or learn a talent, then cast again.",
    brief: "Tap a spell to cast it. Its hits fill the level bar.",
  },
  {
    id: "effects",
    tab: "Effects",
    side: "right",
    focus: 0.42,
    narrow: 0.9,
    title: "Choose your magic.",
    body: "Try eight spells on snow and stone. Pick a frame to pause one on the map.",
  },
  {
    id: "library",
    tab: "Library",
    side: "left",
    focus: 0.36,
    narrow: -0.48,
    title: "Nothing gets lost.",
    body: "Go on, try to lose one. Drag it into the fire.",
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
    body: "Pick a format and watch it arrive.",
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

/** Viewport heights a stop takes, up to the next one. */
export const lengthOf = ({ id }: Beat) =>
  id === "flight" ? FLIGHT_LENGTH : BEAT_LENGTH;
