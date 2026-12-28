import { noise } from "./draw";
import type { Picture } from "./images";
import { Air, FIGURES } from "./village-air";
import type { Sky } from "./village-air";
import { LIFE, LIGHTS, PROPS } from "./village-art";
import type { Cells, Dress, Lights, Mood } from "./village-art";
import { Folk } from "./village-folk";
import type { Name } from "./village-folk";
import {
  BOOTS,
  GARLANDS,
  HOUSES,
  KERB,
  KNOT,
  LAMPS,
  LENGTH,
  leftOf,
  middleOf,
  PLINTH,
  POSTS,
  POT,
  POTION_DOOR,
  RIDGE,
  SHEET,
  STREET,
  WELL,
  WIZARD,
  wrap,
} from "./village-place";
import type { House } from "./village-place";
import { WEATHER } from "./village-weather";

type Context = CanvasRenderingContext2D;

/** Rows of the street canvas, and how many of them hold the front grass. */
export const TALL = 240;
const TURF = 8;
/** Row of the canvas the folk stand on. */
export const SOLES = TALL - TURF + 2;
/** The first row of that grass on the drawing of the ground. */
const TURF_TOP = 40;
/** A new light comes up in these steps, like the drawings behind. */
const FADE = 800;
const STEPS = 9;
const LONG_AGO = -1e6;

/** Drawings of the clock on its hour: open, sing twice, close. */
const HOUR = [0, 1, 2, 3, 4, 5, 6, 5, 4, 5, 6, 5, 4, 7, 8, 9];
const HOUR_BEAT = 170;
const STRIKES = [500, 1180, 1860];
const DOOR_BEAT = 90;
const DOOR_OPEN = 3400;
const SPOUT = 95;
const FISH = 110;

/** Chimneys and pipes that smoke, by house and place on its drawing. */
const SMOKE: { house: House; x: number; y: number; isBrew?: boolean }[] = [
  { house: "bakery", x: 68, y: -90 },
  { house: "mill", x: 76, y: -88 },
  { house: "inn", x: 35, y: -95 },
  { house: "potion", x: 44, y: -112, isBrew: true },
];

export type Hit =
  | { what: "folk"; name: Name }
  | { what: "house"; house: House }
  | { what: "pot" | "well" | "wizard" | "cat" }
  | { what: "post"; index: number };

interface Lamp {
  isLit: boolean;
  wanted: boolean;
  at: number;
}
interface Puff {
  x: number;
  y: number;
  at: number;
  isBrew: boolean;
}
interface Note {
  x: number;
  y: number;
  at: number;
  colour: string;
}

function part(
  context: Context,
  image: Picture,
  { w, h, top }: Cells,
  row: number,
  frame: number,
  x: number,
  y: number
) {
  context.drawImage(
    image,
    frame * w,
    top + row * h,
    w,
    h,
    x - w / 2,
    y - h,
    w,
    h
  );
}

/** A star of light, as sharp as the ones in the sky. */
function flare(context: Context, x: number, y: number, reach: number) {
  context.fillStyle = "#ffc65c";
  context.fillRect(x - reach, y, reach * 2 + 1, 1);
  context.fillRect(x, y - reach, 1, reach * 2 + 1);
  context.fillStyle = "#fff6d8";
  const core = Math.ceil(reach / 2);
  context.fillRect(x - core, y, core * 2 + 1, 1);
  context.fillRect(x, y - core, 1, core * 2 + 1);
  context.fillRect(x - 1, y - 1, 3, 3);
}

/** From here on `y` counts from the soles of the folk. */
function stand(context: Context) {
  context.setTransform(1, 0, 0, 1, 0, SOLES);
  return context;
}

/**
 * The last evening in the valley. The village celebrates by itself, one thing
 * after another, and does the same for whoever clicks it.
 */
export class Fair {
  readonly air = new Air();
  readonly folk = new Folk();
  /** Look around of the visitor, in art pixels of the street. */
  private drift = 0;
  private dress: Dress | null = null;
  private last: Dress | null = null;
  private wornAt = LONG_AGO;
  private lights: Lights | null = null;
  private readonly lamps: Lamp[] = LAMPS.map(() => ({
    isLit: true,
    wanted: true,
    at: 0,
  }));
  private readonly posts: Lamp[] = POSTS.map(() => ({
    isLit: true,
    wanted: true,
    at: 0,
  }));
  private puffs: Puff[] = [];
  private notes: Note[] = [];
  private later: { at: number; run: (time: number) => void }[] = [];
  private hour = LONG_AGO;
  private door = LONG_AGO;
  private spout = LONG_AGO;
  private fish = LONG_AGO;
  private rush = LONG_AGO;
  private bake = LONG_AGO;
  private turn = LONG_AGO;
  private leap = LONG_AGO;
  private wheel = 0;
  private readonly cat = { x: RIDGE.from, face: 1 as 1 | -1, isWalking: false };
  private pointer: { x: number; y: number } | null = null;
  private opened = LONG_AGO;
  private nextAct = 0;
  private act = 0;
  private nextNote = 0;
  private nextPuff = 0;
  private nextBlink = 0;

  get isReady() {
    return this.dress !== null && this.lights !== null;
  }

  equip(lights: Lights) {
    this.lights = lights;
  }

  /** Puts the street into another light. */
  wear(dress: Dress, time: number) {
    if (dress === this.dress) {
      return;
    }
    this.last = this.dress;
    this.dress = dress;
    this.wornAt = this.last ? time : LONG_AGO;
    this.light(dress.mood !== "Dawn", time);
    if (this.last && time - this.opened > 1000) {
      this.welcome(dress.mood, time);
    }
  }

  /** Every lamp of the village, from the west end to the east end. */
  private light(isLit: boolean, time: number) {
    for (const [index, lamp] of this.lamps.entries()) {
      const place = LAMPS[index];
      if (place !== undefined) {
        const x = leftOf(place.house) + place.box[0] - HOUSES[place.house].u;
        lamp.wanted = isLit;
        lamp.at = this.last ? time + 350 + (x + 380) * 3.4 : 0;
      }
    }
    for (const [index, post] of this.posts.entries()) {
      post.wanted = isLit;
      post.at = this.last ? time + 350 + ((POSTS[index] ?? 0) + 380) * 3.4 : 0;
    }
  }

  /** Each light begins with something of its own. */
  private welcome(mood: Mood, time: number) {
    this.nextAct = Math.max(this.nextAct, time + 5200);
    if (mood === "Night") {
      this.air.launch(time + 900);
      this.air.launch(time + 1700);
    } else if (mood === "Aurora") {
      this.air.fly("comet", time + 900);
    } else if (mood === "Dawn") {
      this.air.fly("birds", time + 700);
    } else {
      this.folk.cheer(time + 900);
    }
  }

  lean(drift: number) {
    this.drift = drift;
  }

  measure(sky: Sky) {
    this.air.sky = sky;
  }

  get middle() {
    return middleOf(this.air.sky.width);
  }

  /** The visitor arrives: the sky is full of lanterns, and more go up. */
  open(time: number) {
    if (time - this.opened < 20_000) {
      return;
    }
    this.opened = time;
    this.air.fill();
    this.wave(time + 500);
    this.after(time + 2600, (now) => {
      this.air.launch(now, 0, -this.air.sky.width * 0.37);
      this.folk.cheer(now + 900);
    });
    this.after(time + 3500, (now) => {
      this.air.launch(now, 3, this.air.sky.width * 0.1);
    });
    this.nextAct = time + 7600;
  }

  private after(at: number, run: (time: number) => void) {
    this.later.push({ at, run });
  }

  /** The folk let their lanterns go, one after another. */
  private wave(time: number) {
    for (const [index, { x }] of this.folk.people.entries()) {
      this.after(time + index * 260, () => {
        const place = x - this.middle - this.drift;
        if (Math.abs(place) < this.air.sky.width / 2) {
          this.air.release(place, index % 2 === 0);
        }
      });
    }
  }

  /** The village's own programme; `hold` is the time until the next act. */
  private readonly programme: { hold: number; run: (time: number) => void }[] =
    [
      {
        hold: 6200,
        run: (time) => {
          this.strike(time);
        },
      },
      {
        hold: 8200,
        run: (time) => {
          this.fire(time, 4);
        },
      },
      {
        hold: 7600,
        run: (time) => {
          this.visit(time);
        },
      },
      {
        hold: 9000,
        run: (time) => {
          this.air.fly("ship", time);
        },
      },
      {
        hold: 6200,
        run: (time) => {
          this.brew(time);
        },
      },
      {
        hold: 6400,
        run: (time) => {
          this.wave(time);
        },
      },
      {
        hold: 7600,
        run: (time) => {
          this.visit(time);
        },
      },
      {
        hold: 5200,
        run: (time) => {
          this.air.fly("comet", time);
        },
      },
      {
        hold: 6200,
        run: (time) => {
          this.brew(time);
        },
      },
      {
        hold: 9600,
        run: (time) => {
          this.fire(time, 6);
        },
      },
      {
        hold: 6400,
        run: (time) => {
          this.air.fly("birds", time);
        },
      },
    ];

  /** The clock strikes, and every lamp flares with it. */
  strike(time: number) {
    if (time - this.hour < HOUR.length * HOUR_BEAT) {
      return;
    }
    this.hour = time;
    const x = leftOf("clock") + 42;
    for (const strike of STRIKES) {
      this.after(time + strike, (now) => {
        this.note(x - 12, -50, now, "#ffe08a");
        this.note(x + 14, -44, now, "#fff6d8");
      });
    }
    this.after(time + 500, (now) => {
      this.folk.cheer(now);
    });
  }

  /** The door of the potion shop opens on a coloured fog. */
  private openShop(time: number) {
    if (time - this.door < DOOR_OPEN + 1200) {
      return;
    }
    this.door = time;
    for (let index = 0; index < 5; index += 1) {
      this.after(time + 420 + index * 420, (now) => {
        this.puffs.push({
          x: POTION_DOOR + ((index * 13) % 28) - 14,
          y: -16 - ((index * 7) % 12),
          at: now,
          isBrew: true,
        });
      });
    }
  }

  /** The witch goes home, or comes out again. */
  private visit(time: number) {
    const witch = this.folk.get("witch");
    if (witch.isAway) {
      this.openShop(time);
      this.after(time + 800, (now) => {
        this.folk.callWitch(false, now);
      });
      return;
    }
    this.folk.callWitch(true, time);
    const way = Math.abs(witch.x - POTION_DOOR) / 0.034;
    this.after(time + Math.max(0, way - 900), (now) => {
      this.openShop(now);
      this.after(now + 1500, () => {
        witch.isAway = true;
      });
    });
  }

  /** The pot boils over. */
  brew(time: number) {
    if (time - this.spout < 12 * SPOUT) {
      return;
    }
    const witch = this.folk.get("witch");
    if (!witch.isAway) {
      witch.solo = time;
    }
    this.spout = time + 450;
    this.after(time + 900, (now) => {
      this.toss(POT, -62);
      this.turn = now;
    });
  }

  private toss(x: number, y: number) {
    const { floor } = this.air.sky;
    this.air.scatter(x - this.middle - this.drift, floor + y, 20, {
      speed: 0.07,
      colours: ["#f2ffb0", "#9cf03c", "#3fb82e"],
      isFront: true,
    });
  }

  /** Rockets one after another, each with a figure of its own. */
  private fire(time: number, count: number) {
    const { width } = this.air.sky;
    const waits = [0, 650, 1700, 2400, 3300, 3700].slice(0, count);
    for (const [index, wait] of waits.entries()) {
      this.after(time + wait, (now) => {
        const x = (((index * 2) % 5) - 2) * width * 0.155 + noise(now, 3) * 20;
        this.air.launch(now, (index + this.act) % FIGURES, x);
      });
    }
    this.folk.cheer(time + 950);
  }

  private note(x: number, y: number, at: number, colour: string) {
    this.notes.push({ x, y, at, colour });
  }

  /** What a place of the street answers with. */
  play(hit: Hit, time: number) {
    this.nextAct = Math.max(this.nextAct, time + 5200);
    if (hit.what === "folk") {
      this.perform(hit.name, time);
    } else if (hit.what === "house") {
      this.knock(hit.house, time);
    } else if (hit.what === "pot") {
      this.brew(time);
    } else if (hit.what === "well") {
      this.fish = time;
    } else if (hit.what === "wizard") {
      this.turn = time;
      this.air.launch(time + 250, undefined, WIZARD - this.middle);
    } else if (hit.what === "cat") {
      this.leap = time;
    } else if (hit.what === "post") {
      const post = this.posts[hit.index];
      if (post !== undefined) {
        post.wanted = !post.isLit;
        post.at = time;
      }
    }
  }

  private perform(name: Name, time: number) {
    const one = this.folk.get(name);
    one.hop = time;
    one.solo = time;
    if (name === "red" || name === "blue") {
      const kind = name === "red" ? 1 : 2;
      this.air.release(one.x - this.middle - this.drift, true, kind);
      return;
    }
    const colour = { couple: "#ff8fb4", dog: "#ffe08a", baker: "#ffcf6b" }[
      name as string
    ];
    for (let index = 0; index < 5; index += 1) {
      this.after(time + index * 230, (now) => {
        const side = index % 2 === 0 ? 10 : -10;
        this.note(one.x + side, -42, now, colour ?? "#ffe08a");
      });
    }
    if (name === "baker") {
      this.bake = time;
    }
  }

  private knock(house: House, time: number) {
    if (house === "potion") {
      this.openShop(time);
    } else if (house === "clock") {
      this.strike(time);
    } else if (house === "bakery") {
      this.bake = time;
    } else if (house === "mill") {
      this.rush = time;
    }
    if (house !== "clock" && house !== "potion") {
      // Somebody runs through the house with a candle.
      let order = 0;
      for (const [index, lamp] of this.lamps.entries()) {
        if (LAMPS[index]?.house === house && LAMPS[index]?.isLantern !== true) {
          const { isLit } = lamp;
          lamp.wanted = !isLit;
          lamp.at = time + order * 160;
          this.after(time + 1500 + order * 160, (now) => {
            lamp.wanted = isLit;
            lamp.at = now;
          });
          order += 1;
        }
      }
    }
  }

  /** What is at a place of the street; `x` and `y` as everywhere here. */
  at(x: number, y: number): Hit | null {
    const one = this.folk.at(x, y);
    if (one) {
      return { what: "folk", name: one.name };
    }
    if (Math.abs(x - POT) < 24 && y > -52 && y < 0) {
      return { what: "pot" };
    }
    if (Math.abs(x - WIZARD) < 20 && y > -58 && y < 4) {
      return { what: "wizard" };
    }
    if (
      Math.abs(x - this.catAt()) < 16 &&
      y > RIDGE.y - 20 &&
      y < RIDGE.y + 2
    ) {
      return { what: "cat" };
    }
    if (Math.abs(x - WELL) < 24 && y > -58 && y < 0) {
      return { what: "well" };
    }
    const index = POSTS.findIndex((post) => Math.abs(x - post) < 11);
    if (index !== -1 && y > -62 && y < 0) {
      return { what: "post", index };
    }
    const found = STREET.find(({ house, x: left }) => {
      const { w, h } = HOUSES[house];
      return (
        house !== "willow" &&
        x > left + 6 &&
        x < left + w - 6 &&
        y < 0 &&
        y > PLINTH - h + 10
      );
    });
    return found ? { what: "house", house: found.house } : null;
  }

  /** A click on the street, in pixels of its canvas. */
  touchStreet(left: number, top: number, wide: number, time: number) {
    const hit = this.hitAt(left, top, wide);
    if (hit) {
      this.play(hit, time);
    }
    return hit !== null;
  }

  hitAt(left: number, top: number, wide: number) {
    const x = left - Math.floor(wide / 2) + this.middle;
    return this.at(wrap(x), top - SOLES);
  }

  /** The cat keeps an eye on the pointer. */
  look(place: { x: number; y: number } | null, wide: number) {
    this.pointer = place && {
      x: place.x - Math.floor(wide / 2) + this.middle,
      y: place.y - SOLES,
    };
  }

  update(time: number, delta: number) {
    const due = this.later.filter(({ at }) => at <= time);
    if (due.length > 0) {
      this.later = this.later.filter(({ at }) => at > time);
      for (const { run } of due) {
        run(time);
      }
    }
    if (time > this.nextAct) {
      const act = this.programme[this.act % this.programme.length];
      this.act += 1;
      this.nextAct = time + (act?.hold ?? 0);
      act?.run(time);
    }
    const isDawn = this.dress?.mood === "Dawn";
    this.air.update(time, delta, {
      front: isDawn ? 2 : 4,
      back: isDawn ? 9 : 17,
    });
    this.folk.update(time, delta);
    this.stroll(time, delta);
    this.wheel += delta * (time - this.rush < 2600 ? 0.024 : 0.0045);
    this.sing(time);
    this.smoke(time);
    for (const lamp of [...this.lamps, ...this.posts]) {
      if (lamp.isLit !== lamp.wanted && time >= lamp.at) {
        lamp.isLit = lamp.wanted;
      }
    }
    this.blink(time, isDawn);
  }

  /** A window goes dark, and somebody lights it again. */
  private blink(time: number, isDawn: boolean) {
    if (time < this.nextBlink || isDawn) {
      return;
    }
    this.nextBlink = time + 2600;
    const index = Math.floor(noise(Math.floor(time / 100), 5) * LAMPS.length);
    const lamp = this.lamps[index];
    if (
      lamp !== undefined &&
      LAMPS[index]?.isLantern !== true &&
      lamp.isLit &&
      lamp.wanted
    ) {
      lamp.wanted = false;
      lamp.at = time;
      this.after(time + 5200, (now) => {
        lamp.wanted = this.dress?.mood !== "Dawn";
        lamp.at = now;
      });
    }
  }

  private sing(time: number) {
    if (time > this.nextNote) {
      this.nextNote = time + 620;
      const isDrum = Math.floor(time / 620) % 2 === 0;
      const one = this.folk.get(isDrum ? "drummer" : "frog");
      if (one.isPlaying) {
        const x = one.x + one.face * 16;
        this.note(x, isDrum ? -26 : -30, time, isDrum ? "#ffcf6b" : "#c9f59a");
      }
    }
    if (this.notes.length > 0) {
      this.notes = this.notes.filter(({ at }) => time - at < 1900);
    }
  }

  private smoke(time: number) {
    if (time > this.nextPuff) {
      this.nextPuff = time + 700;
      const place = SMOKE[Math.floor(time / 700) % SMOKE.length];
      if (place !== undefined) {
        const { house, x, y, isBrew = false } = place;
        this.puffs.push({ x: leftOf(house) + x, y, at: time, isBrew });
      }
    }
    if (this.puffs.length > 0) {
      this.puffs = this.puffs.filter(({ at }) => time - at < 1800);
    }
  }

  private catAt() {
    return leftOf("bakery") + 32 + this.cat.x;
  }

  private stroll(time: number, delta: number) {
    const { cat, pointer } = this;
    const at = this.catAt();
    let to = Math.floor(time / 5200) % 2 === 0 ? RIDGE.from : RIDGE.to;
    if (pointer) {
      const aim = cat.x + pointer.x - at;
      to = Math.max(RIDGE.from, Math.min(RIDGE.to, aim));
    }
    const way = to - cat.x;
    cat.isWalking = Math.abs(way) > 0.6;
    if (cat.isWalking) {
      cat.x += Math.sign(way) * Math.min(Math.abs(way), delta * 0.011);
      cat.face = way < 0 ? -1 : 1;
    } else if (pointer) {
      cat.face = pointer.x < at ? -1 : 1;
    }
  }

  /** The street and its folk, in the light of now. */
  drawStreet(
    context: Context,
    scratch: Context,
    size: { width: number; near: number },
    time: number
  ) {
    const { dress, last, lights } = this;
    if (!dress || !lights) {
      return;
    }
    const share = Math.ceil(((time - this.wornAt) / FADE) * STEPS) / STEPS;
    const isFading = last !== null && share < 1;
    context.clearRect(0, 0, size.width, TALL);
    this.drawScene(context, isFading ? last : dress, lights, size, time);
    if (isFading) {
      scratch.clearRect(0, 0, size.width, TALL);
      this.drawScene(scratch, dress, lights, size, time);
      context.globalAlpha = Math.max(0, share);
      context.drawImage(scratch.canvas, 0, 0);
      context.globalAlpha = 1;
    }
  }

  private drawScene(
    context: Context,
    dress: Dress,
    lights: Lights,
    { width, near }: { width: number; near: number },
    time: number
  ) {
    // Street pixels become canvas pixels by adding this.
    const shift = Math.floor(width / 2) - this.middle;
    const first = Math.floor((-shift - LENGTH / 2) / LENGTH + 0.5);
    for (let tile = first - 1; tile <= first + 2; tile += 1) {
      const from = shift + tile * LENGTH;
      if (from + LENGTH / 2 > 0 && from - LENGTH / 2 < width) {
        this.drawHouses(context, dress, from, width, time);
      }
    }
    this.drawSquare(context, dress, lights, shift, time);
    this.folk.draw(stand(context), dress, shift, time);
    context.setTransform(1, 0, 0, 1, 0, 0);
    this.drawFlares(context, shift, time);
    this.drawNotes(context, shift, time);
    const { width: repeat } = dress.near;
    for (let x = (near % repeat) - repeat; x < width; x += repeat) {
      context.drawImage(
        dress.near,
        0,
        TURF_TOP,
        dress.near.width,
        TURF,
        x,
        TALL - TURF,
        dress.near.width,
        TURF
      );
    }
    // A burst in the sky colours the roofs for a moment.
    const { colour, share } = this.air.glow(time);
    if (share > 0) {
      context.globalCompositeOperation = "source-atop";
      context.fillStyle = colour;
      // It falls from above: the roofs get most of it.
      for (const [step, much] of [1, 0.6, 0.3].entries()) {
        const top = [0, SOLES - 62, SOLES - 26][step] ?? 0;
        const low = [SOLES - 62, SOLES - 26, TALL][step] ?? TALL;
        context.globalAlpha = share * much;
        context.fillRect(0, top, width, low - top);
      }
      context.globalAlpha = 1;
      context.globalCompositeOperation = "source-over";
    }
  }

  private drawHouses(
    context: Context,
    dress: Dress,
    from: number,
    width: number,
    time: number
  ) {
    stand(context);
    for (const { house, x } of STREET) {
      const { u, w, h } = HOUSES[house];
      const left = from + x;
      if (left + w > 0 && left < width) {
        const v = SHEET - h;
        context.drawImage(dress.street, u, v, w, h, left, PLINTH - h, w, h);
        this.drawParts(context, dress, house, left, time);
        this.drawDark(context, dress, house, left);
      }
    }
    for (const [index, x] of POSTS.entries()) {
      const isLit = this.posts[index]?.isLit ?? true;
      const frame = isLit ? 1 + (Math.floor(time / 170 + index) % 3) : 0;
      part(context, dress.cast, PROPS, 3, frame, from + x, KERB);
    }
    const jump = Math.floor((time - this.fish) / FISH);
    const swim = Math.floor(time / FISH) % 90;
    let frame = 9;
    if (jump < 10) {
      frame = jump;
    } else if (swim < 10) {
      frame = swim;
    }
    part(context, dress.cast, PROPS, 2, frame, from + WELL, KERB);
    this.drawSmoke(context, dress, from, time);
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** What moves on a house: wheel, door, clock, oven, window. */
  private drawParts(
    context: Context,
    { cast }: Dress,
    house: House,
    left: number,
    time: number
  ) {
    if (house === "mill") {
      const frame = Math.floor(this.wheel) % 8;
      part(context, cast, LIFE, 2, frame, left + 91, PLINTH - 11);
      this.drawStream(context, left, time);
    } else if (house === "clock") {
      const beat = Math.floor((time - this.hour) / HOUR_BEAT);
      part(context, cast, LIFE, 4, HOUR[beat] ?? 0, left + 44, PLINTH - 19);
    } else if (house === "bakery") {
      const isHot = time - this.bake < 2200;
      const frame = Math.floor(time / (isHot ? 60 : 130)) % 6;
      part(context, cast, LIFE, 5, frame, left + 76, PLINTH - 17);
      this.drawCat(context, cast, left, time);
    } else if (house === "potion") {
      const pass = Math.floor(time / 210) % 40;
      part(context, cast, LIFE, 1, pass < 8 ? pass : 0, left + 33, PLINTH - 25);
      part(context, cast, LIFE, 3, this.doorAt(time), left + 60, PLINTH - 11);
    }
  }

  private doorAt(time: number) {
    const age = time - this.door;
    if (age < 0 || age > DOOR_OPEN + 8 * DOOR_BEAT) {
      return 0;
    }
    const closing = Math.max(0, Math.floor((age - DOOR_OPEN) / DOOR_BEAT));
    return Math.max(0, Math.min(7, Math.floor(age / DOOR_BEAT)) - closing);
  }

  private drawCat(context: Context, cast: Picture, left: number, time: number) {
    const { cat } = this;
    const age = time - this.leap;
    const jump =
      age < 520 ? Math.round(Math.sin((age / 520) * Math.PI) * 11) : 0;
    const frame = cat.isWalking || jump > 0 ? Math.floor(time / 110) % 8 : 0;
    context.save();
    context.translate(left + 32 + Math.round(cat.x), RIDGE.y - jump);
    context.scale(cat.face, 1);
    part(context, cast, LIFE, 7, frame, 0, 0);
    context.restore();
  }

  /** The brook under the mill glitters on its way down. */
  private drawStream(context: Context, left: number, time: number) {
    const isWild = time - this.rush < 2600;
    for (let index = 0; index < 9; index += 1) {
      const share = (time / (isWild ? 500 : 1500) + index / 9) % 1;
      const x = left + 52 + (noise(index, 4) - 0.5) * (12 + share * 46);
      context.fillStyle = index % 3 === 0 ? "#ffffff" : "#8fd0ff";
      const wide = 2 + (index % 3);
      context.fillRect(
        Math.round(x),
        PLINTH - 15 + Math.round(share * 13),
        wide,
        1
      );
    }
  }

  private drawDark(
    context: Context,
    { dark }: Dress,
    house: House,
    left: number
  ) {
    for (const [index, lamp] of this.lamps.entries()) {
      const place = LAMPS[index];
      if (!lamp.isLit && place?.house === house) {
        const [x, y, w, h] = place.box;
        const u = x - HOUSES[house].u;
        context.drawImage(dark, x, y, w, h, left + u, PLINTH - SHEET + y, w, h);
      }
    }
  }

  private drawSmoke(
    context: Context,
    { cast, fog }: Dress,
    shift: number,
    time: number
  ) {
    for (const { x, y, at, isBrew } of this.puffs) {
      const frame = Math.floor((time - at) / 150);
      // The last drawings rise and thin out.
      const over = Math.max(0, frame - 7);
      context.globalAlpha = [1, 0.7, 0.45, 0.25, 0.12][over] ?? 0;
      const image = isBrew ? fog : cast;
      const cells = isBrew ? { ...LIFE, top: 0 } : LIFE;
      part(
        context,
        image,
        cells,
        0,
        Math.min(7, frame),
        shift + x,
        y - over * 3
      );
    }
    context.globalAlpha = 1;
  }

  /** The middle of the feast: garland, wizard and pot. */
  private drawSquare(
    context: Context,
    { cast }: Dress,
    { sheet, hero }: Lights,
    shift: number,
    time: number
  ) {
    stand(context);
    const sway = Math.floor(time / 260) % 10;
    const bend = sway < 6 ? sway : 10 - sway;
    const { left, right, y } = GARLANDS;
    part(context, cast, LIFE, 6, bend, shift + left, y);
    context.save();
    context.translate(shift + right, y);
    context.scale(-1, 1);
    part(context, cast, LIFE, 6, bend, 0, 0);
    context.restore();
    const bob = Math.floor(time / 150) % 6;
    part(context, sheet, LIGHTS, 2, bob, shift + KNOT.x, KNOT.y);
    this.drawWizard(context, hero, shift, time);
    const boil = Math.floor(time / 130) % 8;
    part(context, cast, PROPS, 0, boil, shift + POT, KERB);
    const burst = Math.floor((time - this.spout) / SPOUT);
    if (burst >= 0 && burst < 12) {
      part(context, cast, PROPS, 1, burst, shift + POT, KERB - 33);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  private drawWizard(
    context: Context,
    hero: Picture,
    shift: number,
    time: number
  ) {
    const age = time - this.turn;
    const view = age < 800 ? (2 + Math.floor(age / 100)) % 8 : 2;
    const x = shift + WIZARD;
    context.fillStyle = "rgba(18, 8, 34, 0.42)";
    context.fillRect(x - 17, -2, 34, 3);
    context.fillRect(x - 21, -1, 42, 2);
    context.drawImage(hero, view * 80, 400, 80, 80, x - 40, BOOTS - 80, 80, 80);
  }

  private drawNotes(context: Context, shift: number, time: number) {
    for (const { x, y, at, colour } of this.notes) {
      const age = time - at;
      const left = Math.round(x + shift + Math.sin(age / 210 + x) * 3);
      const top = SOLES + Math.round(y - age * 0.018);
      const isLeaving = age > 1300 && Math.floor(age / 90) % 2 === 0;
      if (!isLeaving) {
        // A dark edge keeps it readable over the roofs.
        context.fillStyle = "#1d0f31";
        context.fillRect(left - 1, top - 1, 7, 4);
        context.fillRect(left - 2, top + 3, 6, 5);
        context.fillStyle = colour;
        context.fillRect(left, top, 5, 1);
        context.fillRect(left, top, 1, 6);
        context.fillRect(left + 4, top, 1, 2);
        context.fillRect(left - 1, top + 5, 3, 2);
      }
    }
  }

  /** The lamps answer the clock: a star on every flame. */
  private drawFlares(context: Context, shift: number, time: number) {
    const age = time - this.hour;
    const since = Math.min(
      ...STRIKES.map((at) => (age >= at ? age - at : Infinity))
    );
    const reach = [2, 5, 8, 7, 5, 4, 3, 2][Math.floor(since / 55)] ?? 0;
    if (reach === 0) {
      return;
    }
    for (const [index, x] of POSTS.entries()) {
      if (this.posts[index]?.isLit ?? false) {
        flare(context, x + shift - 12, SOLES + KERB - 38, reach);
        flare(context, x + shift + 12, SOLES + KERB - 38, reach);
      }
    }
    for (const [index, { house, box, isLantern }] of LAMPS.entries()) {
      if (isLantern === true && (this.lamps[index]?.isLit ?? false)) {
        const left = leftOf(house) + box[0] - HOUSES[house].u + shift;
        const top = SOLES + PLINTH - SHEET + box[1];
        flare(context, left + 5, top + 6, Math.min(5, reach));
      }
    }
  }

  /** Behind the letters. */
  drawBack(context: Context, time: number) {
    const { width, height } = context.canvas;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    if (this.dress && this.lights) {
      // This canvas begins under the menu bar.
      context.translate(0, -this.air.sky.top);
      this.air.drawBack(context, this.lights, this.dress, time);
    }
  }

  /** In front of everything: weather, and the lanterns of the street. */
  drawFront(context: Context, time: number) {
    const { width, height } = context.canvas;
    context.clearRect(0, 0, width, height);
    if (this.dress && this.lights) {
      WEATHER[this.dress.mood](context, { width, height, time });
      this.air.drawFront(context, this.lights, time);
    }
  }

  /** One full picture for whoever asked for no motion. */
  pose() {
    const time = 40_000;
    this.air.fill();
    this.folk.update(time, 0);
    this.air.rockets.length = 0;
    // Beside the owl on a wide screen, below it on a phone.
    const { width, word } = this.air.sky;
    const isNarrow = width < 260;
    this.air.launch(time - 1900, 0, width * (isNarrow ? -0.3 : 0.05));
    const [star] = this.air.rockets;
    if (star !== undefined && isNarrow) {
      star.y = word.top - 38;
    }
    return time;
  }
}
