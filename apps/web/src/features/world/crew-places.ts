import type { Point } from "./route";

/** A place to be, and the way up to it if it is not on the ground. */
export interface Spot {
  at: Point;
  /** Points on the ground it walks by on its way there. */
  via?: Point[];
  /** Where it leaps from: the ground first, then what is in between. */
  up?: Point[];
  /** Row it is drawn in, where that is not the ground under it. */
  base?: number;
}

/** What the camera shows once it rests, in map pixels, clear of the page. */
export interface Frame {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** In front of the machine; its ledge is half-way to the roof. */
const ROOF_BASE = 5365;
const GROUND = 5374;
const LEDGE = 5341;
const roof = (x: number, y: number): Spot => ({
  at: [x, y],
  up: [
    [x, GROUND],
    [x, LEDGE],
  ],
  base: ROOF_BASE,
});

/** Seven on the paving, clear of the grass, the lamp and the wizard. */
const WIDE: Spot[] = [
  { at: [144, 5398] },
  { at: [161, 5457] },
  { at: [190, 5411] },
  { at: [212, 5467] },
  { at: [236, 5402] },
  { at: [284, 5414] },
  { at: [319, 5466] },
];
/** The same on a short screen, in two close rows. */
const LOW: Spot[] = [
  { at: [126, 5391] },
  { at: [151, 5434] },
  { at: [179, 5394] },
  { at: [207, 5436] },
  { at: [234, 5401] },
  { at: [264, 5435] },
  { at: [291, 5401] },
];
/** On a phone two of them take the roof. */
const PHONE: Spot[] = [
  { at: [262, 5392] },
  roof(268, 5266),
  { at: [306, 5392] },
  { at: [284, 5420] },
  roof(312, 5254),
  { at: [393, 5387] },
  { at: [413, 5421] },
];

/** Without motion all hold their trick at once, which takes more air. */
const WIDE_STILL: Spot[] = [
  { at: [132, 5396] },
  { at: [146, 5460] },
  { at: [198, 5403] },
  { at: [217, 5466] },
  { at: [264, 5410] },
  { at: [318, 5466] },
  { at: [402, 5454] },
];
const LOW_STILL: Spot[] = [
  { at: [135, 5389] },
  { at: [144, 5437] },
  { at: [196, 5392] },
  { at: [204, 5437] },
  { at: [256, 5396] },
  { at: [292, 5437] },
  { at: [380, 5437] },
];
/** Room the low rows are not needed for. */
const DEEP = 5470;

export function placesFor(frame: Frame, isPhone: boolean, isStill = false) {
  if (isPhone) {
    return PHONE;
  }
  if (frame.bottom >= DEEP) {
    return isStill ? WIDE_STILL : WIDE;
  }
  return isStill ? LOW_STILL : LOW;
}

/** Where the family before looks on from, the best seats first. */
const SEATS: Spot[] = [
  // On the golden knob of the glass dome.
  roof(166, 5252),
  // On the star over the scissors.
  roof(310, 5254),
  // Beside the wizard.
  { at: [411, 5452] },
  // On the street lamp.
  { at: [97, 5434], up: [[128, 5486]], base: 5496 },
  // Behind the slide, looking round the corner.
  {
    at: [431, 5316],
    via: [
      [442, 5384],
      [452, 5338],
    ],
  },
  // On the chimney over the red pipe.
  roof(243, 5233),
  // At the foot of the lamp.
  { at: [130, 5508] },
];
const HALF = 22;
const TALL = 48;

const isSeen = ({ at: [x, y] }: Spot, frame: Frame) =>
  x - HALF >= frame.left &&
  x + HALF <= frame.right &&
  y - TALL >= frame.top &&
  y <= frame.bottom;

/** A phone looks at the lever first; these two wait beside it. */
const PHONE_SEATS: Spot[] = [{ at: [156, 5400] }, { at: [208, 5414] }];

/** Seats the screen has room for, best first. */
export function seatsFor(frame: Frame, isPhone: boolean) {
  return isPhone
    ? PHONE_SEATS
    : SEATS.map((spot) => (isSeen(spot, frame) ? spot : null));
}

/** Who takes which seat, family by family. */
export const SEATING: readonly (readonly number[])[] = [
  [3, 5, 1, 0, 2, 4, 6],
  [4, 0, 2, 1, 6, 5, 3],
  [6, 5, 4, 0, 2, 1, 3],
  [0, 3, 4, 1, 2, 5, 6],
];

/** Whose trick makes somebody else answer with their own. */
export const ANSWERS: Partial<Record<number, number>>[] = [
  // The frog looks at the moth; the salamander's ring wakes the dragonet.
  { 0: 1, 4: 5, 2: 3 },
  // A shout calls the knight; the sun opens the cactus flower.
  { 1: 0, 4: 3, 2: 6 },
  // Fire against ice, a storm for the night, a star for love.
  { 0: 1, 2: 6, 5: 3 },
  // Tea for the snow globe, a sword against the mimic, a ghost at the hour.
  { 5: 6, 2: 3, 0: 1 },
];
