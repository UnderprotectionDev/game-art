import type {
  CameraAngle,
  CarriedItem,
  Facing,
  ViewPlan,
  ViewRejection,
} from "@gameartcraft/contracts";

export type DirectionCount = 4 | 8;

export const straightFacings: readonly Facing[] = ["n", "e", "s", "w"];
export const diagonalFacings: readonly Facing[] = ["nw", "ne", "sw", "se"];

/** The compass as it is drawn: three rows, with an empty middle. */
export const compassRows: readonly (readonly (Facing | null)[])[] = [
  ["nw", "n", "ne"],
  ["w", null, "e"],
  ["sw", "s", "se"],
];

/** Clockwise, so neighbours in the list are neighbours on the compass. */
export const facingRing: readonly Facing[] = [
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
  "nw",
];

export const facingWords: Record<Facing, { short: string; name: string }> = {
  n: { short: "N", name: "North" },
  ne: { short: "NE", name: "North-east" },
  e: { short: "E", name: "East" },
  se: { short: "SE", name: "South-east" },
  s: { short: "S", name: "South" },
  sw: { short: "SW", name: "South-west" },
  w: { short: "W", name: "West" },
  nw: { short: "NW", name: "North-west" },
};

/** What the player sees of the character in each facing. */
export const facingQuestions: Record<Facing, string> = {
  n: "Seen from behind?",
  ne: "Seen from behind, turned right?",
  e: "Seen from the side, facing right?",
  se: "Seen from the front, turned right?",
  s: "Seen from the front?",
  sw: "Seen from the front, turned left?",
  w: "Seen from the side, facing left?",
  nw: "Seen from behind, turned left?",
};

export const cameraWords: Record<CameraAngle, string> = {
  side: "Side",
  lowTopDown: "Low top-down",
  highTopDown: "High top-down",
};

/** What a character starts with before a view is approved. */
export const newPlan: ViewPlan = { camera: "lowTopDown", equipment: [] };

export function facingsOf(count: DirectionCount): readonly Facing[] {
  return count === 4 ? straightFacings : facingRing;
}

/** "Sword hand" for an item held in a hand, "Shield arm" for one on an arm. */
export function carriedLabel({ item, held }: CarriedItem): string {
  return `${item.charAt(0).toUpperCase()}${item.slice(1)} ${held}`;
}

export function sideWord(side: CarriedItem["side"]): string {
  return side === "left" ? "Left" : "Right";
}

export function carriedQuestion({ item, held, side }: CarriedItem): string {
  return `${item.charAt(0).toUpperCase()}${item.slice(1)} ${held === "hand" ? "in" : "on"} the ${side} ${held}?`;
}

export function rejectionWords(
  { reason }: ViewRejection,
  plan: ViewPlan
): string {
  if (reason.kind === "facing") {
    return "Wrong direction";
  }
  if (reason.kind === "camera") {
    return "Wrong camera angle";
  }
  const carried = plan.equipment[reason.index];
  if (carried === undefined) {
    return "Wrong equipment";
  }
  const name = `${carried.item.charAt(0).toUpperCase()}${carried.item.slice(1)}`;
  return `${name} ${carried.held === "hand" ? "in" : "on"} wrong ${carried.held}`;
}

export function viewTitle(name: string, facing: Facing): string {
  return `${name}, ${facingWords[facing].name.toLowerCase()} view`;
}
