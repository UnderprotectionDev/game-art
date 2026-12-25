/** The clockwork of the recipe machine, as plain functions of its own clock. */

/** Middle of the four openings, in pixels of the machine. */
export const CENTRES = [46, 118, 190, 259] as const;
export const COUNT = 7;

/** Every wish rests in a station, then all of them move on together. */
export const DWELL = 770;
export const BEAT = 1150;
/** A new scroll starts while the one before it still leaves the bay. */
export const LEAD = 130;
/** The owl pulls the lever, then the lamps come on one by one. */
const LAMPS = 480;
const LAMP_GAP = 170;
/** The owl lets go of the lever. */
export const RELEASE = 1300;
const FIRST = 900;

/** Moments inside a station. */
export const WRITTEN = 430;
const PAINTED = 720;
export const IMPACT = 385;
export const CUT = 385;
/** The cut-out has gone through the round door. */
const GONE = 240;
/** The living piece comes out over the slide. */
const BORN = 3 * BEAT + 330;

/** All seven are out and at their places. */
export const FINALE = FIRST + (COUNT - 1) * BEAT + BORN + 2300;
/** The wizard lifts his staff, and its flash catches everyone. */
export const RAISE = FINALE + 800;
export const FLASH = RAISE + 300;
const POSE = 900;
export const WAVE = FLASH + POSE;
/** Everyone on the square takes part in it, however many there are. */
export const WAVE_TIME = 1500;
export const BOW = WAVE + WAVE_TIME + 700;
export const BOW_TIME = 1300;
/** The square rests before the next recipe. */
export const REST = BOW + BOW_TIME + 2600;
/** The next sample waits for its approval while the owl flies to the lever. */
export const RETURN = -2600;
/** The approved sample flies from the wizard to the first station. */
const SEND = 620;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const smooth = (t: number) => t * t * (3 - 2 * t);

/** Column of a wish in the sheet. */
type Face = 0 | 1 | 2 | 3;

export interface Wish {
  index: number;
  station: number;
  /** Milliseconds since it stopped in this station. */
  age: number;
  /** Its middle on the belt. */
  x: number;
  isMoving: boolean;
  /** What it is by now, and how much of that is there. */
  face: Face;
  share: number;
}

/** What a station has made of a wish after a while. */
function faceAt(station: number, age: number): [Face, number] {
  if (station === 0) {
    return age < WRITTEN
      ? [0, clamp((age + LEAD) / (LEAD + WRITTEN - 40))]
      : [1, clamp((age - WRITTEN) / (PAINTED - WRITTEN))];
  }
  if (station === 1) {
    return [age < IMPACT ? 1 : 2, 1];
  }
  return [station === 2 && age < CUT ? 2 : 3, 1];
}

/** A wish that rests in one station. */
export function restingWish(index: number, station: number, age: number): Wish {
  const [face, share] = faceAt(station, age);
  const x = CENTRES[station] ?? 0;
  return { index, station, age, x, isMoving: false, face, share };
}

/** Age of a wish: 0 when its scroll begins. */
const ageOf = (index: number, clock: number) => clock - FIRST - index * BEAT;

/** Where a wish is, or nothing before it starts and after the round door. */
export function wishAt(index: number, clock: number): Wish | null {
  const age = ageOf(index, clock);
  if (age < -LEAD || age >= 3 * BEAT + GONE) {
    return null;
  }
  const station = Math.max(0, Math.floor(age / BEAT));
  const rest = age - station * BEAT;
  const wish = restingWish(index, station, rest);
  const next = CENTRES[station + 1];
  if (rest <= DWELL || next === undefined) {
    return wish;
  }
  const t = smooth((rest - DWELL) / (BEAT - DWELL));
  return { ...wish, x: wish.x + (next - wish.x) * t, isMoving: true };
}

export function wishesAt(clock: number) {
  return Array.from({ length: COUNT }, (_, index) =>
    wishAt(index, clock)
  ).filter((wish) => wish !== null);
}

/** Station a wish belongs to; half-way along the belt it changes over. */
export function bayOf({ x }: Wish) {
  const [first, second, third] = CENTRES;
  if (x < (first + second) / 2) {
    return 0;
  }
  if (x < (second + third) / 2) {
    return 1;
  }
  return x < (third + CENTRES[3]) / 2 ? 2 : 3;
}

/** The round door around the moment a cut-out reaches it. */
export function doorFrame(age: number) {
  if (age < -260 || age > 800) {
    return 0;
  }
  if (age < 0) {
    return 1 + Math.floor((age + 260) / 90);
  }
  if (age < 620) {
    return 4 + (Math.floor(age / 120) % 2);
  }
  return age < 720 ? 6 : 7;
}

/** Age of the wish at the round door, before and after it goes in. */
export function doorAge(clock: number) {
  for (let index = 0; index < COUNT; index += 1) {
    const age = ageOf(index, clock) - 3 * BEAT;
    if (age > -300 && age < 820) {
      return age;
    }
  }
  return -Infinity;
}

/** Pieces that have come out up to a moment. */
export function bornBy(clock: number) {
  const beats = Math.floor((clock - FIRST - BORN) / BEAT) + 1;
  return Math.min(COUNT, Math.max(0, beats));
}

/** How far the belt has run, in pixels; it only moves between two rests. */
export function beltAt(clock: number) {
  const age = clock - FIRST;
  if (age < 0) {
    return 0;
  }
  const beats = Math.min(COUNT + 2, Math.floor(age / BEAT));
  const rest = Math.min(BEAT, age - beats * BEAT);
  return (beats + smooth(clamp((rest - DWELL) / (BEAT - DWELL)))) * 72;
}

/** A lamp per station, from left to right. */
export const isLit = (station: number, clock: number) =>
  clock >= LAMPS + station * LAMP_GAP;

/** The lever goes down under the owl and comes back when it leaves. */
export function leverFrame(clock: number | null) {
  if (clock === null || clock < 0) {
    return 0;
  }
  return clock < RELEASE + 120
    ? Math.min(5, Math.floor(clock / 80))
    : Math.max(0, 5 - Math.floor((clock - RELEASE - 120) / 75));
}

/** A light that runs along the machine while everyone shows off. */
export function isChased(station: number, clock: number) {
  const age = clock - WAVE;
  if (age < 0 || age >= WAVE_TIME) {
    return false;
  }
  const at = Math.floor(age / 125) % 6;
  return station === (at < 4 ? at : 6 - at);
}

/** How far the approved sample is on its way to the machine, 0 to 1. */
export const sentAt = (clock: number | null) =>
  clock === null ? 0 : clamp(clock / SEND);

/** The recipe after this one; after the last it starts again. */
export const nextOf = (family: number, count: number) => (family + 1) % count;

/** Art pixels the owl bends down for its bow. */
export function bowAt(clock: number) {
  const t = clamp((clock - BOW) / BOW_TIME);
  return Math.round(
    Math.sin(Math.min(1, Math.sin(t * Math.PI) * 1.4) * 1.57) * 7
  );
}
