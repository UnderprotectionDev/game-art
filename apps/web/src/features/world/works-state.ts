import { createState } from "./state";

/** The four saved steps, and what each station of the machine does. */
export const STEPS = [
  { name: "Prompt", line: "Writes down what you ask for." },
  { name: "Pixel grid", line: "Presses the soft picture into real pixels." },
  { name: "Cut out", line: "Cuts the figure out of its pink backdrop." },
  { name: "Library", line: "Files it, and out it comes alive." },
] as const;

/** The saved recipes. Each one makes a family of seven after one sample. */
export const RECIPES = [
  {
    id: "creatures",
    name: "Creatures",
    sample: 0,
    pieces: [
      "Moon moth",
      "Frog king",
      "Violet fox",
      "Witch cat",
      "Ember salamander",
      "Sky dragonet",
      "Spellbook",
    ],
  },
  {
    id: "garden",
    name: "Garden",
    sample: 0,
    pieces: [
      "Mushroom knight",
      "Mandrake",
      "Pumpkin lantern",
      "Cactus",
      "Sunflower mage",
      "Lily drop",
      "Thistle boxer",
    ],
  },
  {
    id: "potions",
    name: "Potions",
    sample: 3,
    pieces: [
      "Fire potion",
      "Ice potion",
      "Storm potion",
      "Love potion",
      "Slime potion",
      "Star potion",
      "Night potion",
    ],
  },
  {
    id: "golems",
    name: "Golems",
    sample: 4,
    pieces: [
      "Cuckoo clock",
      "Stone lantern",
      "Mimic",
      "Helmet",
      "Crystal golem",
      "Teapot",
      "Snow globe",
    ],
  },
] as const;

/** Station the visitor looks at, on the map or in the panel. */
export const bench = createState<{ station: number | null; until: number }>({
  station: null,
  until: 0,
});

/** The recipe on the machine, and when the visitor last had a hand in it. */
export const recipe = createState({
  family: 0,
  /** The visitor picked a recipe, or worked the machine. */
  touched: -Infinity,
  /** The visitor picked a recipe. */
  chosen: -Infinity,
  /** The visitor approved the sample while the machine asked for it. */
  answered: -Infinity,
});

/**
 * What the machine reports back: wishes inside it, pieces outside it, and
 * whether the sample still waits for its approval.
 */
export const works = createState({
  busy: STEPS.map(() => false),
  home: Array.from({ length: 7 }, () => false),
  isAsking: false,
});

/** Name of the piece that was just clicked, over its head in CSS pixels. */
export const tag = createState<{ name: string; x: number; y: number } | null>(
  null
);

/** Shows one station alone; without an end it stays until it is let go. */
export function watch(station: number | null, span = Infinity) {
  bench.setState(() => ({ station, until: performance.now() + span }));
}

export function chooseRecipe(family: number) {
  const now = performance.now();
  recipe.setState((state) => ({ ...state, family, touched: now, chosen: now }));
}

/** The machine goes on to a recipe by itself. */
export function loadRecipe(family: number) {
  recipe.setState((state) => ({ ...state, family }));
}

/** The visitor does something here, so nothing changes by itself for a while. */
export function touchWorks() {
  recipe.setState((state) => ({ ...state, touched: performance.now() }));
}

/** The visitor approves the sample before the machine takes it as read. */
export function answerSample() {
  const now = performance.now();
  recipe.setState((state) => ({ ...state, touched: now, answered: now }));
}

const isSame = (a: boolean[], b: boolean[]) =>
  a.every((is, index) => is === b[index]);

/** Tells the panel, only when something changed. */
export function publishWorks(
  busy: boolean[],
  home: boolean[],
  isAsking: boolean
) {
  const { state } = works;
  if (
    isAsking !== state.isAsking ||
    !isSame(busy, state.busy) ||
    !isSame(home, state.home)
  ) {
    works.setState(() => ({ busy, home, isAsking }));
  }
}

export function publishTag(
  next: { name: string; x: number; y: number } | null
) {
  const { state } = tag;
  if (
    next?.name !== state?.name ||
    next?.x !== state?.x ||
    next?.y !== state?.y
  ) {
    tag.setState(() => next);
  }
}
