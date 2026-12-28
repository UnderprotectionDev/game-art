import { noise } from "./draw";
import { FLIERS, LIGHTS } from "./village-art";
import type { Cells, Dress, Lights } from "./village-art";

type Context = CanvasRenderingContext2D;

/** What the sky has to fit into, in art pixels from the top of the screen. */
export interface Sky {
  width: number;
  height: number;
  /** Where the folk stand. */
  floor: number;
  /** Lower edge of the bar with the menu. */
  top: number;
  /** The big name. */
  word: { top: number; bottom: number };
  /** Middle of the moon; `x` runs from the middle of the screen everywhere. */
  moon: { x: number; y: number };
}

/** Rows of the sheet of lights. */
const KINDS = [
  { row: 0, w: 11, h: 16, speed: 0.0085 },
  { row: 1, w: 23, h: 32, speed: 0.0125 },
  { row: 2, w: 16, h: 23, speed: 0.0105 },
] as const;
const COMET = 3;
/** First row of the drawn bursts: star, owl, crown, flower, dragon. */
const BURSTS = 4;
export const FIGURES = 5;
const SPARKS = [
  ["#fff6d8", "#ffcf6b", "#ff7f6e"],
  ["#ffffff", "#c9d2ff", "#8d97ff"],
  ["#fff6d8", "#ffc65c", "#ff8f4a"],
  ["#ffe3f0", "#ff7bb8", "#f0388c"],
  ["#f0ffe0", "#9af0b0", "#4fc9a4"],
];
const EMBERS = ["#fff3c4", "#ffc14d", "#ff7a3c"];
/** Light a burst throws on the roofs. */
const GLARES = ["#ffb27a", "#a9b4ff", "#ffc870", "#ff7fbf", "#8df0bd"];
/** How long each drawing of a burst stays, so its figure can be read. */
const BEAT = [60, 60, 70, 80, 90, 120, 200, 330, 130, 120, 110, 110];
const BURST = BEAT.reduce((sum, beat) => sum + beat, 0);
const CLIMB = 950;
/** Most lanterns in front of the letters, so the name stays readable. */
const IN_FRONT = 4;
const AT_BACK = 17;

interface Lantern {
  kind: 0 | 1 | 2;
  x: number;
  y: number;
  isFront: boolean;
  seed: number;
  /** Sent up by the visitor. */
  isFast: boolean;
}
const FAR: Lantern["kind"][] = [0, 1, 2, 0, 1];
const NEAR: Lantern["kind"][] = [1, 2, 1, 1, 2];
interface Rocket {
  figure: number;
  x: number;
  y: number;
  at: number;
  isOpen: boolean;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  fall: number;
  colours: string[];
  isFront: boolean;
}

function cell(
  context: Context,
  image: CanvasImageSource,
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
    Math.round(x) - w / 2,
    Math.round(y) - h,
    w,
    h
  );
}

function frameOf(age: number) {
  let left = age;
  for (const [frame, beat] of BEAT.entries()) {
    left -= beat;
    if (left < 0) {
      return frame;
    }
  }
  return BEAT.length - 1;
}

/** The air moves a lantern a little to both sides. */
function swing({ x, seed, kind, isFast }: Lantern, time: number) {
  return isFast ? x : x + Math.sin(time / 1900 + seed * 2.1) * (3 + kind * 2);
}

/** Lanterns, fireworks and whoever flies over the valley on the last night. */
export class Air {
  sky: Sky = {
    width: 0,
    height: 0,
    floor: 0,
    top: 0,
    word: { top: 0, bottom: 0 },
    moon: { x: 0, y: 0 },
  };
  readonly lanterns: Lantern[] = [];
  readonly rockets: Rocket[] = [];
  private readonly sparks: Spark[] = [];
  private glare = { colour: "", at: -1e6 };
  private comet = -1e6;
  private ship = { at: -1e6, haste: 0 };
  private birds = { at: -1e6, y: 0 };
  private count = 0;
  private nextLantern = 0;

  /** Different every time, yet the same on every visit. */
  private chance() {
    this.count += 1;
    return noise(this.count, 17);
  }

  /** Lanterns the sky holds; a phone has room for fewer. */
  private get room() {
    return Math.min(AT_BACK, Math.round(this.sky.width / 26));
  }

  private pickKind(
    isFront: boolean,
    seed: number,
    wish?: Lantern["kind"]
  ): Lantern["kind"] {
    // On a phone a large one would cover half of the name.
    if (isFront && this.sky.width < 260) {
      return 0;
    }
    return wish ?? (isFront ? NEAR : FAR)[seed % 5] ?? 1;
  }

  /** Hangs lanterns all over the sky at once, for the first look. */
  fill() {
    const { width, floor, top } = this.sky;
    const { room } = this;
    this.lanterns.length = 0;
    for (let index = 0; index < room + 3; index += 1) {
      const isFront = index >= room;
      // Every column of the sky gets one, each at its own height.
      const column = (index + 0.2 + noise(index, 3) * 0.6) / room;
      const height = (index * 0.618 + noise(index, 9) * 0.12) % 1;
      this.lanterns.push({
        kind: this.pickKind(isFront, index * 3),
        x: ((isFront ? noise(index, 5) : column) - 0.5) * width * 0.98,
        y: isFront
          ? floor - 70 - (index - room) * 24
          : top + 26 + height * (floor - 140 - top),
        isFront,
        seed: index,
        isFast: false,
      });
    }
  }

  /** Lets one lantern go, from a hand in the street or from the far hills. */
  release(x: number, isFront: boolean, kind?: Lantern["kind"]) {
    const { floor, height } = this.sky;
    this.lanterns.push({
      // The small ones are far away.
      kind: this.pickKind(isFront, this.count, kind),
      x,
      y: isFront ? floor - 34 : Math.max(floor - 90, height * 0.5),
      isFront,
      seed: this.count + x,
      isFast: false,
    });
  }

  /** Sends a rocket up; it opens where nothing covers its figure. */
  launch(
    time: number,
    figure = Math.floor(this.chance() * FIGURES),
    x = Number.NaN
  ) {
    const { width, top, word } = this.sky;
    const room = Math.max(6, word.top - top - 70);
    this.rockets.push({
      figure,
      x: Math.round(Number.isNaN(x) ? (this.chance() - 0.5) * (width - 90) : x),
      y: Math.round(top + 34 + this.chance() * room),
      at: time,
      isOpen: false,
    });
  }

  fly(what: "comet" | "ship" | "birds", time: number) {
    if (what === "comet") {
      this.comet = time;
    } else if (what === "ship") {
      this.ship = { at: time, haste: 0 };
    } else {
      this.birds = { at: time, y: this.sky.top + 30 + this.chance() * 24 };
    }
  }

  scatter(
    x: number,
    y: number,
    amount: number,
    options: { speed: number; colours?: string[]; isFront?: boolean }
  ) {
    for (let index = 0; index < amount; index += 1) {
      const turn = ((index + this.chance()) / amount) * Math.PI * 2;
      const speed = options.speed * (0.45 + this.chance() * 0.75);
      this.sparks.push({
        x,
        y,
        vx: Math.cos(turn) * speed,
        vy: Math.sin(turn) * speed,
        age: 0,
        life: 700 + this.chance() * 900,
        fall: 0.00004,
        colours: options.colours ?? EMBERS,
        isFront: options.isFront ?? false,
      });
    }
  }

  /** Light on the roofs right now: a colour, and how strong it is. */
  glow(time: number) {
    const age = time - this.glare.at;
    const share = [0.11, 0.09, 0.07, 0.05, 0.03][Math.floor(age / 110)] ?? 0;
    return { colour: this.glare.colour, share: age < 0 ? 0 : share };
  }

  /** The lantern or the airship at a place, and what it does about it. */
  touch(x: number, y: number, time: number) {
    const hit = this.at(x, y, time);
    if (hit === "ship") {
      this.ship.haste = time;
      const place = this.shipAt(time);
      this.scatter(place.x - 20, place.y - 20, 22, { speed: 0.05 });
      return true;
    }
    if (hit === null) {
      return false;
    }
    const { h } = KINDS[hit.kind];
    if (hit.kind === 0) {
      hit.isFast = true;
      this.scatter(hit.x, hit.y - 4, 8, { speed: 0.02, isFront: hit.isFront });
      return true;
    }
    this.lanterns.splice(this.lanterns.indexOf(hit), 1);
    const colours = SPARKS[hit.kind === 1 ? 2 : 4];
    for (const speed of [0.075, 0.04]) {
      this.scatter(hit.x, hit.y - h / 2, 22, {
        speed,
        isFront: hit.isFront,
        ...(colours !== undefined && { colours }),
      });
    }
    this.glare = { colour: "#ffc870", at: time };
    return true;
  }

  /** What the pointer is on in the sky. */
  at(x: number, y: number, time: number): Lantern | "ship" | null {
    const place = this.shipAt(time);
    const { floor } = this.sky;
    for (const lantern of this.lanterns.toReversed()) {
      const { w, h } = KINDS[lantern.kind];
      const isHidden = !lantern.isFront && lantern.y > floor - 110;
      if (
        !isHidden &&
        Math.abs(x - swing(lantern, time)) < w / 2 + 4 &&
        y < lantern.y + 3 &&
        y > lantern.y - h - 4
      ) {
        return lantern;
      }
    }
    return Math.abs(x - place.x) < 34 && Math.abs(y - place.y + 26) < 28
      ? "ship"
      : null;
  }

  update(time: number, delta: number, wanted: { front: number; back: number }) {
    this.drift(time, delta);
    this.refill(time, wanted);
    for (const rocket of this.rockets) {
      this.climb(rocket, time, delta);
    }
    const isDone = ({ at }: Rocket) => time - at > CLIMB + BURST;
    const spent = this.rockets.findIndex(isDone);
    if (spent !== -1) {
      this.rockets.splice(spent, 1);
    }
    for (const spark of this.sparks) {
      spark.age += delta;
      spark.vy += spark.fall * delta;
      spark.vx *= 1 - 0.0016 * delta;
      spark.vy *= 1 - 0.0012 * delta;
      spark.x += spark.vx * delta;
      spark.y += spark.vy * delta;
    }
    for (let index = this.sparks.length - 1; index >= 0; index -= 1) {
      const spark = this.sparks[index];
      if (spark !== undefined && spark.age > spark.life) {
        this.sparks.splice(index, 1);
      }
    }
  }

  private drift(time: number, delta: number) {
    for (const lantern of this.lanterns) {
      const { speed } = KINDS[lantern.kind];
      lantern.y -= delta * (lantern.isFast ? speed * 13 : speed);
      if (lantern.isFast && Math.floor(time / 60) % 2 === 0) {
        this.scatter(lantern.x, lantern.y, 1, {
          speed: 0.012,
          isFront: lantern.isFront,
        });
      }
    }
    const gone = this.lanterns.findIndex(({ y }) => y < -4);
    if (gone !== -1) {
      this.lanterns.splice(gone, 1);
    }
  }

  private refill(time: number, wanted: { front: number; back: number }) {
    if (time < this.nextLantern) {
      return;
    }
    this.nextLantern = time + 1100;
    const back = this.lanterns.filter(({ isFront }) => !isFront).length;
    const front = this.lanterns.length - back;
    if (back < Math.min(this.room, wanted.back)) {
      this.release((this.chance() - 0.5) * this.sky.width * 0.94, false);
    } else if (front < Math.min(IN_FRONT, wanted.front)) {
      this.release((this.chance() - 0.5) * this.sky.width * 0.8, true);
    }
  }

  private climb(rocket: Rocket, time: number, delta: number) {
    const age = time - rocket.at;
    if (age < 0) {
      return;
    }
    if (age < CLIMB) {
      const y = this.heightOf(rocket, age);
      if (Math.floor(age / 28) !== Math.floor((age - delta) / 28)) {
        this.sparks.push({
          x: rocket.x + (this.chance() - 0.5) * 2,
          y,
          vx: (this.chance() - 0.5) * 0.012,
          vy: 0.02,
          age: 0,
          life: 260 + this.chance() * 420,
          fall: 0.00003,
          colours: EMBERS,
          isFront: false,
        });
      }
      return;
    }
    if (rocket.isOpen) {
      return;
    }
    rocket.isOpen = true;
    this.glare = { colour: GLARES[rocket.figure] ?? "#fff", at: time };
    const colours = SPARKS[rocket.figure] ?? EMBERS;
    this.scatter(rocket.x, rocket.y, 34, { speed: 0.12, colours });
    // The glitter hangs where the figure was and rains down after it.
    for (let index = 0; index < 34; index += 1) {
      const turn = this.chance() * Math.PI * 2;
      const reach = 12 + this.chance() * 18;
      this.sparks.push({
        x: rocket.x + Math.cos(turn) * reach,
        y: rocket.y + Math.sin(turn) * reach,
        vx: Math.cos(turn) * 0.006,
        vy: 0.004,
        age: -800 - this.chance() * 300,
        life: 900 + this.chance() * 1300,
        fall: 0.000028,
        colours,
        isFront: false,
      });
    }
  }

  private heightOf({ y }: Rocket, age: number) {
    const start = this.sky.floor - 60;
    const share = 1 - (1 - Math.min(1, age / CLIMB)) ** 2;
    return start + (y - start) * share;
  }

  private shipAt(time: number) {
    const { width, moon, top, floor, word } = this.sky;
    const { at, haste } = this.ship;
    const rush = haste > 0 ? (time - haste) * 0.06 : 0;
    const x = -width / 2 - 50 + (time - at) * 0.03 + rush;
    // Under the name where the ridge leaves room, else over it; then it turns
    // up or down to pass in front of the moon.
    const hasRoom = floor - 184 - word.bottom > 50;
    const lane = hasRoom ? word.bottom + 53 : top + 52;
    const near = Math.max(0, Math.min(1, (x - moon.x + 170) / 130));
    const bend = near * near * (3 - 2 * near);
    return {
      x,
      y: lane + (moon.y + 26 - lane) * bend + Math.sin(time / 900) * 3,
    };
  }

  drawBack(context: Context, lights: Lights, dress: Dress, time: number) {
    const half = this.sky.width / 2;
    this.drawFliers(context, lights, dress, time, half);
    this.drawLanterns(context, lights, time, false);
    for (const rocket of this.rockets) {
      const age = time - rocket.at;
      if (age < 0) {
        continue;
      }
      if (age < CLIMB) {
        const y = Math.round(this.heightOf(rocket, age));
        context.fillStyle = "#fff3c4";
        context.fillRect(rocket.x + half, y - 2, 1, 4);
      } else {
        cell(
          context,
          lights.sheet,
          LIGHTS,
          BURSTS + rocket.figure,
          frameOf(age - CLIMB),
          rocket.x + half,
          rocket.y + 32
        );
      }
    }
    this.drawSparks(context, false);
  }

  drawFront(context: Context, lights: Lights, time: number) {
    this.drawLanterns(context, lights, time, true);
    this.drawSparks(context, true);
  }

  private drawFliers(
    context: Context,
    { sheet }: Lights,
    { cast }: Dress,
    time: number,
    half: number
  ) {
    const { width, top } = this.sky;
    const flash = time - this.comet;
    if (flash < 1500) {
      const share = flash / 1500;
      const x = (0.5 - share * 1.15) * -width + half;
      cell(
        context,
        sheet,
        LIGHTS,
        COMET,
        Math.floor(flash / 70) % 6,
        x,
        top + 86 - Math.sin(share * Math.PI) * 26
      );
    }
    const ship = this.shipAt(time);
    if (ship.x < half + 50) {
      const pace = this.ship.haste > 0 ? 60 : 150;
      const step = Math.floor(time / pace) % 10;
      cell(
        context,
        cast,
        FLIERS,
        0,
        step < 6 ? step : 10 - step,
        ship.x + half,
        ship.y
      );
    }
    const flown = (time - this.birds.at) * 0.05;
    if (flown < width + 120) {
      const step = Math.floor(time / 110) % 10;
      cell(
        context,
        cast,
        FLIERS,
        1,
        step < 6 ? step : 10 - step,
        flown - 60,
        this.birds.y + 40 - flown * 0.05 + Math.sin(time / 600) * 3
      );
    }
  }

  private drawLanterns(
    context: Context,
    { sheet }: Lights,
    time: number,
    isFront: boolean
  ) {
    const half = this.sky.width / 2;
    for (const lantern of this.lanterns) {
      if (lantern.isFront === isFront) {
        const frame = Math.floor(time / 150 + lantern.seed) % 6;
        const x = swing(lantern, time) + half;
        cell(context, sheet, LIGHTS, lantern.kind, frame, x, lantern.y);
      }
    }
  }

  private drawSparks(context: Context, isFront: boolean) {
    const half = this.sky.width / 2;
    for (const [index, spark] of this.sparks.entries()) {
      const { age, life, colours, x, y } = spark;
      if (spark.isFront !== isFront || age < 0) {
        continue;
      }
      const share = age / life;
      // The end of a spark twinkles instead of fading.
      if (share > 0.55 && Math.floor(age / 70 + index) % 2 === 0) {
        continue;
      }
      const shade = Math.min(2, Math.floor(share * 3));
      context.fillStyle = colours[shade] ?? "#fff";
      const size = share < 0.3 ? 2 : 1;
      context.fillRect(Math.round(x + half), Math.round(y), size, size);
    }
  }
}
