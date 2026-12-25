/** Free room beside the words, in art pixels. No story enters the rest. */
export interface Quiet {
  textRight: number;
  textBottom: number;
  linksLeft: number;
  linksBottom: number;
}

/** Where everything in the dragon's hall stands, in art pixels. */
export interface Stage {
  width: number;
  height: number;
  /** Ground the gold and the dragon lie on; a narrow screen has two. */
  floor: number;
  ground: number;
  /** Right end of the ground the treasure lies on. */
  wall: number;
  /** The dragon lies beside the hoard, not below it. */
  isBeside: boolean;
  /** Top left of the resting dragon. */
  dragon: { x: number; y: number };
  /** Top left of the painted hall. */
  hall: { x: number; y: number };
  /** Top of the rails, where there is room for the goblins' mine. */
  rail: number | null;
  /** Right end of the rails. */
  railEnd: number;
  /** Top of the ledge on the right. */
  ledge: number;
  crown: number;
  quiet: Quiet;
}

export const DRAGON = { width: 336, height: 150 };
/** The hall is painted for a screen this high. */
const HALL = { width: 720, high: 619, shift: 24 };
const BESIDE = 450;
/** The way of the cart needs this much room beside the pillars. */
const MINE = 600;
const PILLAR = 225;

/** Height of the gold above the floor. */
export function hillAt(stage: Stage, x: number) {
  const share = Math.min(1, Math.max(0, x / stage.wall));
  // It runs out under the dragon.
  const past = Math.max(0, 1 - Math.max(0, x - stage.wall) / 90);
  const high = (stage.isBeside ? 1 : 0.6) * past;
  return (
    (20 +
      Math.sin((share * 0.7 + 0.24) * Math.PI) * 58 +
      Math.sin(x / 31 + 1) * 6 +
      Math.sin(x / 13) * 1.5) *
    high
  );
}

/** Feet of somebody who walks on the front of the gold, below the crest. */
export function laneAt(stage: Stage, x: number, depth: number) {
  const high = hillAt(stage, x);
  return Math.round(stage.floor - high + Math.min(depth, high * 0.55 + 1));
}

function layHall(width: number, height: number) {
  const over = height - HALL.high;
  return {
    x: Math.round((width - HALL.width) / 2) + HALL.shift,
    y: Math.round(over > 0 ? over : over * 0.17),
  };
}

export function layStage(width: number, height: number, quiet: Quiet): Stage {
  const isBeside = width >= BESIDE;
  const ground = height - 26;
  const floor = isBeside ? ground : ground - DRAGON.height - 30;
  const dragon = {
    x: Math.max(width - DRAGON.width - 14, Math.round(width * 0.06)),
    y: ground - DRAGON.height,
  };
  const wall = isBeside ? dragon.x + 4 : width;
  const crest = floor - (isBeside ? 98 : 58);
  const hall = isBeside
    ? layHall(width, height)
    : { x: Math.round((width - HALL.width) / 2) - 8, y: crest - 428 };
  const isOpen = width >= MINE;
  const rail = Math.max(
    crest - 93,
    Math.min(crest - 46, quiet.textBottom + 88)
  );
  return {
    width,
    height,
    floor,
    ground,
    wall,
    isBeside,
    dragon,
    hall,
    rail: isOpen ? rail : null,
    railEnd: Math.min(hall.x + PILLAR, Math.round(wall * 0.68)),
    ledge: Math.max(dragon.y - 113, quiet.linksBottom + 112),
    crown: isBeside
      ? Math.min(wall - 40, Math.max(wall - 92, quiet.textRight + 26))
      : Math.round(width * 0.8),
    quiet,
  };
}
