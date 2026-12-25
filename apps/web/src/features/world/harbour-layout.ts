export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** One of the two gates with the ship that fits through it. */
interface Build {
  isSmall: boolean;
  gate: { u: number; w: number; h: number };
  /** The hole in the masonry, from the corner of the gate. */
  mouth: Rect;
  /** Feet of the golden owl, and the cell it is drawn in. */
  owl: { x: number; y: number; w: number; h: number; v: number; foot: number };
  falls: {
    u: number;
    v: number;
    w: number;
    h: number;
    y: number;
    at: number[];
  };
  flames: { y: number; at: number[] };
  ship: Ship;
}
interface Ship {
  w: number;
  h: number;
  /** Left edge of the hull in `harbour.webp`. */
  u: number;
  wing: Rect & { u: number; v: number };
  flag: Rect & { u: number; v: number };
  /** Row the crates stand on, and the middle of each crate. */
  deck: number;
  slots: readonly [number, number];
}

const BIG: Build = {
  isSmall: false,
  gate: { u: 0, w: 328, h: 333 },
  mouth: { x: 71, y: 82, w: 197, h: 142 },
  owl: { x: 175, y: 53, w: 112, h: 60, v: 396, foot: 60 },
  falls: { u: 672, v: 396, w: 20, h: 62, y: 262, at: [66, 246] },
  flames: { y: 101, at: [25, 314] },
  ship: {
    w: 170,
    h: 130,
    u: 667,
    wing: { x: 6, y: 12, w: 52, h: 42, u: 0, v: 333 },
    flag: { x: 38, y: 11, w: 62, h: 21, u: 0, v: 375 },
    deck: 97,
    slots: [82, 109],
  },
};
const SMALL: Build = {
  isSmall: true,
  gate: { u: 328, w: 243, h: 247 },
  mouth: { x: 53, y: 61, w: 145, h: 105 },
  owl: { x: 130, y: 39, w: 83, h: 44, v: 456, foot: 44 },
  falls: { u: 498, v: 456, w: 15, h: 46, y: 194, at: [49, 184] },
  flames: { y: 73, at: [18, 231] },
  ship: {
    w: 126,
    h: 96,
    u: 837,
    wing: { x: 4, y: 9, w: 39, h: 31, u: 496, v: 333 },
    flag: { x: 28, y: 8, w: 46, h: 16, u: 496, v: 375 },
    deck: 72,
    slots: [60, 82],
  },
};

/** Row of the dock its workers walk on. */
export const DECK = 99;
export const DOCK = { w: 200, h: 120 };
/** Places along the dock, from the harbour master to the end of the pier. */
export const SPOT = {
  desk: 32,
  crate: 64,
  wheel: 92,
  hook: 124,
  nap: 139,
  over: 159,
  end: 194,
};

export interface Layout {
  build: Build;
  /** Corner of the gate. */
  x: number;
  y: number;
  /** The opening on the screen. */
  mouth: Rect;
  /** Corner of the dock; a phone only has room for the steps of the gate. */
  dock: { x: number; y: number } | null;
  /** Where a ship lies while it is loaded, and its height in the gate. */
  moor: { x: number; y: number };
  through: number;
  /** Where the one docker of a phone stands. */
  step: { x: number; y: number };
  horizon: number;
  /** Where the sky starts; its top is dark enough for the title. */
  skyY: number;
  /** Top of the clouds in front. */
  seaY: number;
  moon: { x: number; y: number };
}

/** Rows between the top of the panel and the foot of the screen. */
const panelOf = (size: number) => Math.ceil(342 / size);

/** Finds the places of the harbour on one screen, in art pixels. */
export function plan(width: number, height: number, size = 3): Layout {
  const isPhone = width < 300;
  const build = width >= 540 && height >= 320 ? BIG : SMALL;
  const { gate, mouth, ship } = build;
  let x = width - gate.w - (width > 600 ? 62 : 3);
  let y = Math.max(20, Math.min(130, height - gate.h - 1));
  if (build.isSmall) {
    y = Math.max(20, Math.min(44, height - 256));
  }
  if (isPhone) {
    x = Math.round((width - mouth.w) / 2) - mouth.x;
    y = Math.max(44, Math.min(62, Math.round(height * 0.14)));
  }
  const open = { x: x + mouth.x, y: y + mouth.y, w: mouth.w, h: mouth.h };
  const top = Math.max(2, Math.min(height - panelOf(size) - 122, open.y + 40));
  // The pier ends before the jetty of the gate begins.
  const dock = isPhone
    ? null
    : { x: Math.max(-34, Math.min(0, x - 192)), y: top };
  const through = open.y + open.h - ship.h + 3;
  return {
    build,
    x,
    y,
    mouth: open,
    dock,
    moor: dock
      ? {
          x: dock.x + SPOT.over - ship.slots[0],
          y: dock.y + DECK - 4 - ship.deck,
        }
      : { x: -ship.w - 12, y: through },
    through,
    step: { x: x + mouth.x + 14, y: open.y + open.h + 14 },
    horizon: Math.round(height * (isPhone ? 0.5 : 0.72)),
    skyY: Math.max(-140, Math.round(height * (isPhone ? 0.5 : 0.72)) - 340),
    seaY: height - (height < 280 ? 14 : 22),
    moon: {
      x: x + build.owl.x - 48 - (isPhone ? 40 : 0),
      y: Math.max(12, y - 62),
    },
  };
}
