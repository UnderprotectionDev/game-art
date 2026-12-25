import {
  CARPS,
  isOn,
  LANTERN,
  RACERS,
  stamp,
  tick,
  tumble,
} from "./festival-art";
import { wrap } from "./festival-course";
import type { Moment } from "./festival-harbour";
import { isHome } from "./festival-traveller";
import type { Picture } from "./images";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** Who races over which land, and how high in the lane. */
const RIDERS = [
  { home: [[0, 0.5]], row: 0, rest: 5200 },
  { home: [[0.24, 0.8]], row: -15, rest: 6400 },
  { home: [[0.48, 1.1]], row: 11, rest: 5800 },
] as const;
const FLAMES = ["#ffbe3e", "#ff8a3c", "#fff0a0"];
const SPARKS = ["#ffe08a", "#ffffff", "#ff9fc0", "#8fe4ff"];
/** Milliseconds of one quarter turn of a barrel roll. */
const QUARTER = 78;
const KITES = [
  { art: 0, seat: [-46, -40] },
  { art: 1, seat: [-86, -58] },
  { art: 0, seat: [-22, -76] },
] as const;
/** Lanterns of the marsh, as shares of the width in the middle of it. */
const LIGHTS = [0.72, 0.8, 0.88, 0.96, 1.04, 1.12];

type Mode = "rush" | "drift" | "leave";
interface Racer {
  x: number | null;
  y: number;
  speed: number;
  mode: Mode;
  back: number;
}
interface Kite {
  at: Point | null;
}

/** Racers on brooms, paper carps and lanterns: everything light and quick. */
export class Fleet {
  private readonly racers: Racer[] = RIDERS.map((_, index) => ({
    x: null,
    y: 0,
    speed: 0,
    mode: "rush",
    back: 1200 + index * 3400,
  }));
  private readonly kites: Kite[] = KITES.map(() => ({ at: null }));
  /** How far each lantern has risen, and when it was let go. */
  private readonly lights = LIGHTS.map((_, index) => ({
    risen: wrap(index * 97 + 40, 330),
    freeUntil: 0,
  }));
  private rolledAt = -Infinity;

  /** The owl rolls, and everybody beside it does the same. */
  public roll(time: number) {
    this.rolledAt = time;
  }

  public seed(moment: Moment) {
    const { layout, progress, time } = moment;
    for (const [index, racer] of this.racers.entries()) {
      const { home } = RIDERS[index] ?? RIDERS[0];
      racer.x = null;
      racer.back = time + 600 + index * 3200;
      if (isHome({ home }, progress) && index === Math.floor(progress * 2.9)) {
        racer.x = layout.width * 0.68;
        racer.mode = "drift";
        racer.speed = -30;
      }
    }
    for (const kite of this.kites) {
      kite.at = null;
    }
  }

  public update(
    moment: Moment,
    owl: Point,
    { isRolling, isGliding }: { isRolling: boolean; isGliding: boolean }
  ) {
    if (moment.still) {
      this.pose(moment, owl, isRolling, isGliding);
      return;
    }
    for (const [index, racer] of this.racers.entries()) {
      Fleet.race(moment, index, racer, isRolling ? owl : null);
    }
    this.follow(moment, isGliding ? owl : null);
    const { layout, past, effects, time } = moment;
    const top = layout.isNarrow ? layout.title[1] + 34 : -40;
    const way = layout.height * 0.76 - top;
    for (const [index, light] of this.lights.entries()) {
      const isFree = time < light.freeUntil;
      light.risen += (past / 1000) * (isFree ? 130 : 8 + (index % 3) * 2);
      if (light.risen > way) {
        light.risen -= way;
        light.freeUntil = 0;
        const x = Fleet.lightX(moment, index);
        if (layout.isNarrow && x < layout.width) {
          effects.burst(x, top, time, {
            count: 14,
            colours: FLAMES,
            speed: 40,
          });
        }
      }
    }
  }

  /** The picture for visitors who asked for no motion. */
  private pose(
    { layout, progress }: Moment,
    [x, y]: Point,
    isRolling: boolean,
    isGliding: boolean
  ) {
    for (const [index, racer] of this.racers.entries()) {
      const { home, row } = RIDERS[index] ?? RIDERS[0];
      const isOut = isRolling || (isHome({ home }, progress) && index !== 1);
      racer.x = isOut ? layout.width * (0.3 + index * 0.24) : null;
      racer.y = layout.lane + row;
    }
    for (const [index, kite] of this.kites.entries()) {
      const [dx, dy] = KITES[index]?.seat ?? [0, 0];
      kite.at = isGliding ? [x + dx, y + dy] : null;
    }
  }

  private static race(
    moment: Moment,
    index: number,
    racer: Racer,
    owl: Point | null
  ) {
    const { layout, progress, time, past, scrolled } = moment;
    const { width } = layout;
    const { home, row, rest } = RIDERS[index] ?? RIDERS[0];
    // A very low screen has room for one racer at a time.
    const isSpare = index === 1 && layout.height < 260;
    const isWanted = isHome({ home }, progress) && !isSpare;
    const isEscort = owl !== null && !(layout.isNarrow && index === 1);
    if (racer.x === null) {
      if (isEscort || (isWanted && time > racer.back)) {
        racer.x = -40;
        racer.mode = "rush";
        racer.speed = 190;
      } else {
        return;
      }
    }
    let goal = { rush: 165, drift: -40, leave: 330 }[racer.mode];
    if (isEscort) {
      const spot = owl[0] + (index - 1) * (layout.isNarrow ? 44 : 92) - 24;
      goal = Math.max(-140, Math.min(330, (spot - racer.x) * 3));
      racer.mode = "rush";
    } else if (
      racer.mode === "rush" &&
      racer.x > width * (0.8 - index * 0.05)
    ) {
      racer.mode = isWanted ? "drift" : "leave";
    } else if (racer.mode === "drift" && racer.x < width * 0.13) {
      // The wizard has caught up, which nobody here can bear.
      racer.mode = "leave";
      Fleet.boost(moment, racer);
    }
    racer.speed += (goal - racer.speed) * (1 - Math.exp(-past / 330));
    racer.x += (racer.speed * past) / 1000 - scrolled * width * 0.4;
    racer.y = layout.lane + row + Math.sin(time / 420 + index * 2) * 4;
    if (racer.x > width + 40 || racer.x < -60) {
      racer.x = null;
      racer.back = time + rest;
    }
  }

  private static boost({ effects, time }: Moment, racer: Racer) {
    racer.speed = Math.max(racer.speed, 150);
    effects.burst((racer.x ?? 0) - 26, racer.y + 8, time, {
      count: 22,
      colours: FLAMES,
      speed: 70,
      pull: 20,
      life: 700,
      size: 3,
    });
  }

  private follow({ layout, past, time }: Moment, owl: Point | null) {
    for (const [index, kite] of this.kites.entries()) {
      const { seat } = KITES[index] ?? KITES[0];
      if (owl) {
        const goal: Point = [
          owl[0] + seat[0] + Math.sin(time / 520 + index * 1.7) * 6,
          Math.max(layout.title[1] + 14, owl[1] + seat[1]) +
            Math.cos(time / 430 + index * 2) * 5,
        ];
        kite.at ??= [-34 - index * 40, goal[1] - 20];
        const share = 1 - Math.exp(-past / (300 + index * 130));
        kite.at = [
          kite.at[0] + (goal[0] - kite.at[0]) * share,
          kite.at[1] + (goal[1] - kite.at[1]) * share,
        ];
      } else if (kite.at) {
        const [x, y] = kite.at;
        // Let go, they climb away ahead of everybody.
        kite.at =
          x > layout.width + 30
            ? null
            : [x + past * (0.15 + index * 0.02), y - past * 0.014];
      }
    }
  }

  private static lightX({ layout, progress }: Moment, index: number) {
    const share = (LIGHTS[index] ?? 0) - (progress - 0.88) * 1.7;
    return share * layout.width;
  }

  private lightAt(moment: Moment, index: number): Point {
    const { layout, time, still } = moment;
    const risen = this.lights[index]?.risen ?? 0;
    const sway = still ? 0 : Math.sin(time / 1700 + index * 2.1) * 7;
    return [Fleet.lightX(moment, index) + sway, layout.height * 0.76 - risen];
  }

  /** Drawn behind the painted land, so they rise from between the huts. */
  public drawLights(context: Context, sheet: Picture, moment: Moment) {
    for (const index of LIGHTS.keys()) {
      const at = this.lightAt(moment, index);
      if (at[0] > -30 && at[0] < moment.layout.width + 30) {
        const step = tick(
          LANTERN,
          moment.still ? 0 : moment.time + index * 210
        );
        stamp(context, sheet, LANTERN, step, at);
      }
    }
  }

  public draw(context: Context, sheet: Picture, moment: Moment) {
    const { time, still } = moment;
    for (const [index, racer] of this.racers.entries()) {
      const strip = RACERS[index];
      if (racer.x === null || strip === undefined) {
        continue;
      }
      const pace = racer.speed > 120 ? 1.6 : 1;
      const step = tick(strip, still ? 220 : time * pace + index * 130);
      const turned = Math.floor((time - this.rolledAt - index * 90) / QUARTER);
      const quarters = still || turned < 0 || turned > 3 ? 0 : turned;
      tumble(context, sheet, strip, step, [racer.x, racer.y], quarters);
    }
    for (const [index, { at }] of this.kites.entries()) {
      const strip = CARPS[KITES[index]?.art ?? 0];
      if (at !== null && strip !== undefined) {
        stamp(
          context,
          sheet,
          strip,
          tick(strip, still ? 0 : time + index * 190),
          at
        );
      }
    }
  }

  public poke(at: Point, moment: Moment) {
    const { effects, time } = moment;
    for (const [index, racer] of this.racers.entries()) {
      const strip = RACERS[index];
      const isHit =
        racer.x !== null &&
        strip !== undefined &&
        isOn(strip, [racer.x, racer.y], at, 0.5);
      if (isHit) {
        racer.mode = "leave";
        racer.speed = 420;
        Fleet.boost(moment, racer);
        effects.ring(racer.x ?? 0, racer.y, time, "#ffe08a", 34);
        return true;
      }
    }
    for (const [index, light] of this.lights.entries()) {
      const spot = this.lightAt(moment, index);
      if (isOn(LANTERN, spot, at, 0.5)) {
        light.freeUntil = time + 6000;
        effects.burst(spot[0], spot[1] + 14, time, {
          count: 24,
          colours: FLAMES,
          speed: 46,
          lift: 20,
          pull: -30,
          life: 1100,
        });
        return true;
      }
    }
    for (const kite of this.kites) {
      if (kite.at && isOn(LANTERN, kite.at, at, 0.45)) {
        effects.burst(kite.at[0], kite.at[1], time, {
          count: 18,
          colours: SPARKS,
          speed: 70,
        });
        kite.at = [kite.at[0], kite.at[1] - 26];
        return true;
      }
    }
    return false;
  }
}
