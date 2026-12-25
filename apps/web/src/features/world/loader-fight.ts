import { disc, noise } from "./draw";
import type { Picture } from "./images";

type Point = readonly [number, number];

/** Rows of `loader.webp` that move: a cell, and where the figure stands. */
const ROWS = {
  fly: { u: 0, v: 0, w: 224, h: 208 },
  acts: { u: 0, v: 208, w: 224, h: 208 },
  flame: { u: 0, v: 624, w: 208, h: 96 },
  fighter: { u: 448, v: 416, w: 100, h: 90 },
  magic: { u: 1048, v: 416, w: 102, h: 102 },
  conjurer: { u: 448, v: 506, w: 100, h: 90 },
} as const;
const SHEET = 1792;
/** First frame of each act of the dragon. */
const ACT = { inhale: 0, breathe: 2, hurt: 4, dazed: 6, burst: 7 };
/** Milliseconds of one drawing of the wing beat. */
const WING = 88;
const POSE = { wind: 0, strike: 1, follow: 2, guard: 3, cheer: 4, hop: 5 };
/** Open mouth and chest of the dragon, from the middle of its cell. */
const MOUTH = { x: -88, y: 6 };
const CHEST = { x: -50, y: 22 };
/** Middle of the feet of the wizard in his cell. */
const FEET_X = 45;
/** Light of the staff as it strikes, from the feet. */
const ORB = { x: 50, y: -38 };
/** The round of the shield, from the feet. */
const SHIELD = { x: 0, y: -40, reach: 46 };

/** The wizard strikes on every beat but the last, when the dragon does. */
const BEAT = 520;
const BEATS = 4;
const FLIGHT = 200;
const FIRE = BEAT * 1.5;
/** The last blow: a stop, the light in its scales, and then it breaks up. */
const STOP = 130;
const CRACK = 160;
const BREAK = STOP + CRACK * 3;
const SCATTER = 1050;
/** Side of a piece of the broken dragon. */
const SHARD = 3;
const COLOURS = ["#8fd14f", "#4fb0ff", "#ffd45e", "#ff8fb4", "#5ee0c8"];
/** A star the visitor throws. */
const THROW = 230;
/** Spells of the arena, and the share of the loading that calls them. */
const SPELLS = [
  { at: 0.24, row: 7 },
  { at: 0.52, row: 6 },
  { at: 0.8, row: 4 },
] as const;
const SPELL = { size: 144, foot: 112, frames: 10, frame: 56 };

/** Digits of three by five pixels, row by row. */
const DIGITS = [
  "757557",
  "262227",
  "717747",
  "717117",
  "557111",
  "747117",
  "747557",
  "711222",
  "757557",
  "757117",
];
DIGITS[0] = "755557";
const DIGIT_ROWS = 6;

const ease = (value: number) => 1 - (1 - Math.min(1, Math.max(0, value))) ** 3;

function cell(
  context: CanvasRenderingContext2D,
  sheet: Picture,
  row: keyof typeof ROWS,
  frame: number,
  [x, y]: Point
) {
  const { u, v, w, h } = ROWS[row];
  // A long act goes on in the next row of the sheet.
  const at = u + frame * w;
  context.drawImage(
    sheet,
    at % SHEET,
    v + Math.floor(at / SHEET) * h,
    w,
    h,
    Math.round(x),
    Math.round(y),
    w,
    h
  );
}

/** It grows, burns, breaks up and smokes. */
function flameFrame(part: number, time: number) {
  if (part < 0.2) {
    return part < 0.1 ? 0 : 1;
  }
  if (part > 0.84) {
    return part > 0.93 ? 7 : 6;
  }
  return 2 + (Math.floor(time / 70) % 4);
}

function strikePose(within: number) {
  if (within < 130) {
    return POSE.wind;
  }
  return within < 300 ? POSE.strike : POSE.follow;
}

interface Wound {
  amount: number;
  at: number;
  x: number;
  y: number;
}

interface Shard {
  x: number;
  y: number;
  colour: string;
}
interface Star {
  from: Point;
  to: Point;
  at: number;
  hasLanded: boolean;
}

/** The pieces of the last drawing of the dragon, from the middle of its cell. */
function shatter(sheet: Picture): Shard[] {
  const { w, h } = ROWS.acts;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return [];
  }
  cell(context, sheet, "acts", ACT.burst + 2, [0, 0]);
  const { data } = context.getImageData(0, 0, w, h);
  const shards: Shard[] = [];
  for (let y = 1; y < h; y += SHARD) {
    for (let x = 1; x < w; x += SHARD) {
      const at = (y * w + x) * 4;
      if ((data[at + 3] ?? 0) > 0) {
        const own = `rgb(${data[at]} ${data[at + 1]} ${data[at + 2]})`;
        // Half of the pieces are the colours it had swallowed.
        const pick = noise(x, y) * COLOURS.length * 2;
        const colour = COLOURS[Math.floor(pick)] ?? own;
        shards.push({ x: x - w / 2, y: y - h / 2, colour });
      }
    }
  }
  return shards;
}

/** The wizard and the dragon; every blow takes what has been loaded since. */
export class LoaderFight {
  private readonly sheet: Picture;
  /** Spells of the arena, when they are here. */
  public spells: Picture | null = null;
  private born: number | null = null;
  private blow = -1;
  private counted = 0;
  private wounds: Wound[] = [];
  private cast: { row: number; at: number } | null = null;
  private called = 0;
  private struckAt = -Infinity;
  private stars: Star[] = [];
  private shards: Shard[] | null = null;
  private orb: Point = [0, 0];
  private home: Point = [0, 0];

  public constructor(sheet: Picture) {
    this.sheet = sheet;
  }

  /** Where the dragon hovers beside a wizard with its feet at a place. */
  public static lair(width: number, [feetX, feetY]: Point): Point {
    return width > 300
      ? [Math.round(Math.max(feetX + 216, width * 0.67)), feetY - 84]
      : [Math.round(width * 0.62) + 40, feetY - 156];
  }

  /** What is won back so far: a blow brings a wave, the rest seeps in. */
  public given(share: number) {
    return share >= 1 ? 1 : Math.max(this.counted, share - 0.14);
  }

  /** The visitor helps: a star flies from the staff to a place. */
  public throwStar(to: Point, time: number) {
    if (this.stars.length < 6) {
      this.stars.push({ from: this.orb, to, at: time, hasLanded: false });
    }
  }

  /** Places where a star has come down since the last picture. */
  public landed(time: number) {
    const down = this.stars.filter(
      ({ at, hasLanded }) => !hasLanded && time - at >= THROW
    );
    for (const thrown of down) {
      thrown.hasLanded = true;
    }
    return down.map(({ to }) => to);
  }

  /** A blow shakes the picture for a moment, the last one the most. */
  public shake(time: number, won: number): Point {
    const isLast = won >= BREAK - 40;
    const age = isLast ? won - BREAK + 40 : time - this.struckAt;
    const span = isLast ? 360 : 110;
    if (time === 0 || age < 0 || age >= span) {
      return [0, 0];
    }
    const power = Math.ceil((isLast ? 4 : 1) * (1 - age / span));
    const turn = Math.floor(age / 34);
    return [turn % 2 === 0 ? power : -power, turn % 4 < 2 ? 0 : power];
  }

  /**
   * One picture of the fight. `won` is the time since the last blow, below
   * zero as long as the dragon stands.
   */
  public draw(
    context: CanvasRenderingContext2D,
    feet: Point,
    share: number,
    time: number,
    won: number
  ) {
    const isStill = time === 0;
    this.born ??= time;
    // Without motion, the picture holds a bolt in its flight.
    const age = isStill ? BEAT + 260 : time - this.born;
    const [homeX, homeY] = LoaderFight.lair(context.canvas.width, feet);
    const beat = Math.floor(age / BEAT);
    const within = age % BEAT;
    const fire = (beat % BEATS) * BEAT + within - (BEATS - 1.5) * BEAT;
    const isFire = fire > 0 && won < 0;
    const isCasting = !isFire && beat > 0 && won < 0;
    const isHit = isCasting && within > 180 + FLIGHT;
    if (!isFire && !isStill) {
      this.callSpells(share, time);
    }

    // The dragon comes in from the right and then rides on its wing beats.
    const enter = (1 - ease(age / 700)) * 260;
    const boss: Point = [
      homeX + enter + Math.sin(time / 1100) * 4,
      homeY + Math.sin(time / 900) * 3,
    ];
    const chest: Point = [boss[0] + CHEST.x, boss[1] + CHEST.y];
    this.orb = [feet[0] + ORB.x, feet[1] + ORB.y];
    if (won < 0) {
      const isStruck = this.cast !== null || isHit;
      this.drawBoss(context, boss, time, isStruck, isFire ? fire : -1);
    } else {
      this.drawEnd(context, boss, won);
    }
    this.drawSpell(context, boss, time);

    this.drawWizard(context, feet, time, won, isFire, isCasting ? within : -1);
    if (isFire) {
      const mouth: Point = [boss[0] + MOUTH.x, boss[1] + MOUTH.y];
      const shield: Point = [feet[0] + SHIELD.x, feet[1] + SHIELD.y];
      this.drawFire(context, mouth, shield, fire, time);
    }
    if (isCasting) {
      this.drawBolt(context, this.orb, chest, within, time);
    }
    if (isHit && this.blow !== beat) {
      this.blow = beat;
      this.wound(share, time, chest, beat);
    }
    if (won >= 0) {
      this.finish(context, chest, time, won);
    }
    this.drawStars(context, time);
    this.drawWounds(context, time);
  }

  private drawStars(context: CanvasRenderingContext2D, time: number) {
    const { w, h } = ROWS.magic;
    this.stars = this.stars.filter(({ at }) => time - at < THROW + 210);
    for (const { from, to, at } of this.stars) {
      const flown = (time - at) / THROW;
      const isFlying = flown < 1;
      const x = isFlying ? from[0] + (to[0] - from[0]) * flown : to[0];
      const arc = isFlying ? Math.sin(flown * Math.PI) * 26 : 0;
      const y = (isFlying ? from[1] + (to[1] - from[1]) * flown : to[1]) - arc;
      const frame = isFlying ? 3 : 3 + Math.floor((time - at - THROW) / 70);
      cell(context, this.sheet, "magic", Math.min(5, frame), [
        x - w / 2,
        y - h / 2,
      ]);
    }
  }

  /** The last blow is the brightest, and takes all that is left. */
  private finish(
    context: CanvasRenderingContext2D,
    chest: Point,
    time: number,
    won: number
  ) {
    if (won < 270) {
      const { w, h } = ROWS.magic;
      const at: Point = [chest[0] - w / 2, chest[1] - h / 2];
      cell(context, this.sheet, "magic", 3 + Math.floor(won / 90), at);
    }
    if (this.counted < 1) {
      this.wound(1, time, chest, 1);
    }
  }

  private callSpells(share: number, time: number) {
    if (this.cast || this.called >= SPELLS.length) {
      return;
    }
    const { at, row } = SPELLS[this.called] ?? SPELLS[0];
    if (share >= at) {
      this.cast = { row, at: time };
      this.called += 1;
    }
  }

  /** A spell of the arena, on the dragon. */
  private drawSpell(
    context: CanvasRenderingContext2D,
    [x, y]: Point,
    time: number
  ) {
    if (!this.cast) {
      return;
    }
    const { size, foot, frames, frame } = SPELL;
    const step = Math.floor((time - this.cast.at) / frame);
    if (step >= frames) {
      this.cast = null;
      return;
    }
    if (this.spells) {
      context.drawImage(
        this.spells,
        step * size,
        this.cast.row * size,
        size,
        size,
        Math.round(x - size / 2),
        Math.round(y + 62 - foot),
        size,
        size
      );
    }
  }

  /** A blow takes the share that came since the last one. */
  private wound(share: number, time: number, [x, y]: Point, beat: number) {
    const amount = Math.round((share - this.counted) * 999);
    this.counted = share;
    this.struckAt = time;
    if (amount > 0) {
      const aside = ((beat % 3) - 1) * 26;
      this.wounds.push({ amount, at: time, x: x + aside, y: y - 44 });
    }
    this.wounds = this.wounds.filter(({ at }) => time - at < 900);
  }

  private drawBoss(
    context: CanvasRenderingContext2D,
    [x, y]: Point,
    time: number,
    isStruck: boolean,
    fire: number
  ) {
    const { w, h } = ROWS.fly;
    const push = isStruck ? 6 : 0;
    const at: Point = [x - w / 2 + push, y - h / 2];
    if (fire >= 0) {
      const act =
        fire > BEAT * 0.5
          ? ACT.breathe + (Math.floor(time / 140) % 2)
          : ACT.inhale + (fire > 90 ? 1 : 0);
      cell(context, this.sheet, "acts", act, at);
    } else if (this.cast !== null && time - this.cast.at > 420) {
      cell(context, this.sheet, "acts", ACT.dazed, at);
    } else if (isStruck) {
      const isFolded = time - this.struckAt < 80;
      cell(context, this.sheet, "acts", ACT.hurt + (isFolded ? 1 : 0), at);
    } else {
      cell(context, this.sheet, "fly", Math.floor(time / WING) % 8, at);
    }
  }

  /** Light breaks out of its scales; what is left flies on as `drawShards`. */
  private drawEnd(
    context: CanvasRenderingContext2D,
    [x, y]: Point,
    won: number
  ) {
    const { w, h } = ROWS.acts;
    this.home = [x, y];
    if (won < BREAK) {
      const act =
        won < STOP ? ACT.hurt : ACT.burst + Math.floor((won - STOP) / CRACK);
      const tremble = won < STOP ? 0 : (Math.floor(won / 32) % 2) * 2 - 1;
      cell(context, this.sheet, "acts", act, [x - w / 2 + tremble, y - h / 2]);
    } else if (won < BREAK + 90) {
      context.fillStyle = "#fffbe0";
      disc(context, x, y, 96 - (won - BREAK) * 0.5);
    }
  }

  /** The dragon in pieces: they fly over the page that opens. */
  public drawShards(context: CanvasRenderingContext2D, won: number) {
    const age = (won - BREAK) / SCATTER;
    if (age < 0 || age >= 1) {
      return;
    }
    this.shards ??= shatter(this.sheet);
    const [homeX, homeY] = this.home;
    const spread = ease(age);
    for (const [index, { x, y, colour }] of this.shards.entries()) {
      const wild = noise(index, 71);
      // The pieces go out one by one.
      if (age > 0.35 + noise(index, 72) * 0.65) {
        continue;
      }
      const reach = 1 + spread * (1.2 + wild * 4.4);
      const swirl = spread * (wild - 0.5) * 0.9;
      const awayX = x * Math.cos(swirl) - y * Math.sin(swirl);
      const awayY = x * Math.sin(swirl) + y * Math.cos(swirl);
      const size = age < 0.5 ? SHARD : SHARD - 1;
      context.fillStyle = age < 0.07 ? "#fffbe0" : colour;
      context.fillRect(
        Math.round(homeX + awayX * reach),
        Math.round(homeY + awayY * reach + age * age * 70),
        size,
        size
      );
    }
  }

  private drawWizard(
    context: CanvasRenderingContext2D,
    [feetX, feetY]: Point,
    time: number,
    won: number,
    isFire: boolean,
    within: number
  ) {
    const { h } = ROWS.fighter;
    const at: Point = [feetX - FEET_X, feetY - h];
    if (won >= 0) {
      const isUp = Math.floor(won / 190) % 2 === 1;
      const pose = isUp ? POSE.hop : POSE.cheer;
      cell(context, this.sheet, "fighter", pose, [at[0], at[1]]);
    } else if (isFire) {
      const push = Math.floor(time / 60) % 2;
      cell(context, this.sheet, "fighter", POSE.guard, [at[0] - push, at[1]]);
    } else if (within >= 0 && within < 420) {
      cell(context, this.sheet, "fighter", strikePose(within), at);
    } else {
      cell(context, this.sheet, "conjurer", Math.floor(time / 110) % 6, at);
    }
  }

  private drawBolt(
    context: CanvasRenderingContext2D,
    from: Point,
    to: Point,
    within: number,
    time: number
  ) {
    const flown = (within - 150) / FLIGHT;
    const { w, h } = ROWS.magic;
    if (flown > 0 && flown < 1) {
      const x = from[0] + (to[0] - from[0]) * flown;
      const y = from[1] + (to[1] - from[1]) * flown;
      context.save();
      context.translate(Math.round(x), Math.round(y));
      context.rotate(Math.atan2(to[1] - from[1], to[0] - from[0]));
      const frame = Math.floor(time / 60) % 3;
      cell(context, this.sheet, "magic", frame, [-w / 2, -h / 2]);
      context.restore();
    } else if (flown >= 1) {
      const frame = 3 + Math.floor((within - 150 - FLIGHT) / 60);
      if (frame < 6) {
        const at: Point = [to[0] - w / 2, to[1] - h / 2];
        cell(context, this.sheet, "magic", frame, at);
      }
    }
  }

  /** Fire from the mouth to the shield, and the shield that holds it. */
  private drawFire(
    context: CanvasRenderingContext2D,
    from: Point,
    to: Point,
    fire: number,
    time: number
  ) {
    const [x, y] = to;
    const aim = Math.atan2(from[1] - y, from[0] - x);
    const edgeX = x + Math.cos(aim) * SHIELD.reach;
    const edgeY = y + Math.sin(aim) * SHIELD.reach;
    // The shield: a round of light towards the mouth.
    for (const [index, colour] of ["#2390c4", "#6ff0dc", "#fffbe0"].entries()) {
      context.fillStyle = colour;
      const reach = SHIELD.reach + index * 2 + (Math.floor(time / 70) % 2);
      for (let step = -24; step <= 24; step += 1) {
        const angle = aim + step / 22;
        context.fillRect(
          Math.round(x + Math.cos(angle) * reach),
          Math.round(y + Math.sin(angle) * reach),
          2,
          2
        );
      }
    }
    const blow = fire - BEAT * 0.5;
    if (blow < 0) {
      return;
    }
    const length = Math.hypot(from[0] - x, from[1] - y) - SHIELD.reach;
    const { w, h } = ROWS.flame;
    const part = blow / (FIRE - BEAT * 0.5);
    const frame = flameFrame(part, time);
    context.save();
    context.translate(Math.round(from[0]), Math.round(from[1]));
    context.rotate(aim);
    context.beginPath();
    context.rect(-length, -h, length, h * 2);
    context.clip();
    cell(context, this.sheet, "flame", frame, [-w, -h / 2]);
    context.restore();
    if (part > 0.2 && part < 0.9) {
      // It breaks on the shield.
      for (let index = 0; index < 26; index += 1) {
        const age = (time / 300 + noise(index, 41)) % 1;
        const angle = (noise(index, 42) - 0.5) * 3.6;
        const reach = 4 + age * 24;
        context.fillStyle = ["#fff3b0", "#ffb23e", "#f4603c"][index % 3] ?? "";
        disc(
          context,
          edgeX + Math.cos(aim + angle) * reach,
          edgeY + Math.sin(aim + angle) * reach,
          3 - age * 2
        );
      }
    }
  }

  private drawWounds(context: CanvasRenderingContext2D, time: number) {
    for (const { amount, at, x, y } of this.wounds) {
      const age = (time - at) / 760;
      if (age < 0 || age >= 1) {
        continue;
      }
      const text = String(amount);
      const left = Math.round(x - text.length * 4);
      const top = Math.round(y - ease(age * 1.6) * 22);
      const size = 2;
      for (const [isInk, colour] of [
        [true, "#3b0f2c"],
        [false, age < 0.15 ? "#ffffff" : "#ffd45e"],
      ] as const) {
        context.fillStyle = colour;
        for (const [place, digit] of text.split("").entries()) {
          const rows = DIGITS[Number(digit)] ?? "";
          for (let row = 0; row < DIGIT_ROWS; row += 1) {
            const bits = Number(rows[row]);
            for (let column = 0; column < 3; column += 1) {
              if (Math.floor(bits / 2 ** (2 - column)) % 2 === 0) {
                continue;
              }
              const inkX = left + (place * 4 + column) * size;
              const inkY = top + row * size;
              const rim = isInk ? 1 : 0;
              context.fillRect(
                inkX - rim,
                inkY - rim,
                size + rim * 2,
                size + rim * 2
              );
            }
          }
        }
      }
    }
  }
}
