import type { Cut } from "./choices";
import { noise } from "./draw";
import type { Picture } from "./images";

export interface HoardImages {
  cave: Picture;
  dragon: Picture;
  coins: Picture;
  /** Large pieces made for this cave, one per cell. */
  riches: Picture;
  props: Picture;
  items: Picture[];
}

/** Finds that lie in the hoard, in the order they fall. */
export const LOOT = [
  "phoenix-feather",
  "crystal",
  "potion-red",
  "dragon-scale",
  "moonstone",
  "ring",
  "tome",
  "ember-ore",
  "key",
  "amulet",
  "potion-blue",
  "rune",
  "elixir",
  "scroll",
  "wand",
  "hat",
];
/** Side of a cell in `riches.webp`. */
const RICH = 80;
/** Large pieces, with the radius of the ball each one rolls as. A number is
    a cell of `riches.webp`, a name comes from the props of the road. */
const LARGE: { kind: string | number; radius: number }[] = [
  { kind: 0, radius: 28 },
  { kind: "phoenix-egg", radius: 25 },
  { kind: 7, radius: 24 },
  { kind: 5, radius: 20 },
  { kind: "chest", radius: 29 },
  { kind: 2, radius: 24 },
  { kind: "frost-crystal", radius: 27 },
  { kind: 1, radius: 20 },
  { kind: 3, radius: 25 },
  { kind: "shield", radius: 28 },
  { kind: 6, radius: 25 },
  { kind: 4, radius: 26 },
];

const CAVE = { width: 720, height: 260, roof: 80 };
const DRAGON = { width: 336, height: 150 };
/** The snout, from the top left of the dragon. */
const SNOUT = { x: 14, y: 116 };
const COINS = 44;
/** Below this width the hoard lies on a ledge over the dragon. */
const BESIDE = 450;
const STEP = 1000 / 60;
const GRAVITY = 0.3;
const POP_EVERY = 55;
/** Art pixels of ground for every treasure on it. */
const ROOM = 16;
const BREATH = 1100;
const STIR_EVERY = 3400;
/** Rows of a coin at every quarter turn: half its width, top to bottom. */
const COIN = [
  [3, 4, 5, 5, 5, 5, 5, 5, 4, 3],
  [2, 3, 4, 4, 4, 4, 4, 4, 3, 2],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [2, 3, 4, 4, 4, 4, 4, 4, 3, 2],
];
const EMBERS = ["#fff6d0", "#ffd45e", "#ff9a3c", "#e5532d"];

/** A treasure is a ball that is drawn as its picture. */
interface Ball {
  x: number;
  y: number;
  /** Where it was one step ago; the gap is its speed. */
  lastX: number;
  lastY: number;
  radius: number;
  look:
    | { kind: "coin"; turn: number }
    | { kind: "item"; image: Picture }
    | { kind: "large"; image: Picture; cut: Cut };
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  colour: string;
}
interface Hold {
  ball: Ball;
  x: number;
  y: number;
}

/** Pushes two balls apart; the heavier one gives way less. */
function part(a: Ball, b: Ball) {
  if (a.look.kind === "coin" || b.look.kind === "coin") {
    // Coins slip between the rest and lie on the gold.
    return;
  }
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const reach = a.radius + b.radius;
  const square = dx * dx + dy * dy;
  if (square >= reach * reach || square === 0) {
    return;
  }
  const distance = Math.sqrt(square);
  const push = (reach - distance) / distance;
  const share = b.radius ** 2 / (a.radius ** 2 + b.radius ** 2);
  a.x -= dx * push * share;
  a.y -= dy * push * share;
  b.x += dx * push * (1 - share);
  b.y += dy * push * (1 - share);
  // Touching rubs their speeds together, so a pile comes to rest.
  for (const ball of [a, b]) {
    ball.lastX += (ball.x - ball.lastX) * 0.06;
    ball.lastY += (ball.y - ball.lastY) * 0.06;
  }
}

/** Large pieces stand taller than their ball, so the picture is what counts. */
function isOnPicture({ x, y, radius, look }: Ball, atX: number, atY: number) {
  const tall = look.kind === "large" ? look.cut.h : radius * 2;
  const up = y + radius - atY;
  return Math.abs(atX - x) < radius + 4 && up > -6 && up < tall + 4;
}

function drawBall(context: CanvasRenderingContext2D, ball: Ball) {
  const { look, radius } = ball;
  const x = Math.round(ball.x);
  const foot = Math.round(ball.y + radius);
  if (look.kind === "large") {
    const { u, v, w, h } = look.cut;
    context.drawImage(
      look.image,
      u,
      v,
      w,
      h,
      x - Math.round(w / 2),
      foot - h + 9,
      w,
      h
    );
    return;
  }
  if (look.kind === "item") {
    context.drawImage(look.image, x - 14, foot - 22);
    return;
  }
  // A coin turns as it rolls.
  const turn = Math.abs(Math.round((ball.x + ball.y) / 5 + look.turn) % 4);
  const rows = COIN.at(turn) ?? [];
  for (const [row, half] of rows.entries()) {
    const y = foot - 10 + row;
    const isRim = row === 0 || row === 9;
    // Seen on its edge a coin is one bright line.
    context.fillStyle = half > 1 ? "#5b2f14" : "#e8a03e";
    context.fillRect(x - half, y, half * 2, 1);
    if (!isRim && half > 1) {
      context.fillStyle = row < 5 ? "#ffd45e" : "#e8a03e";
      context.fillRect(x - half + 1, y, half * 2 - 2, 1);
      context.fillStyle = row < 4 ? "#fff0b0" : "#c47a24";
      context.fillRect(row < 4 ? x - half + 2 : x + half - 2, y, 1, 1);
    }
  }
}

/** The dragon's treasure: it springs from the gold and can be thrown. */
export class Hoard {
  private readonly images: HoardImages;
  private readonly cutOf: (kind: string) => Cut | undefined;
  private width = 1;
  private height = 1;
  private floor = 0;
  /** Right end of the ground the treasure lies on. */
  private wall = 0;
  private balls: Ball[] = [];
  /** Treasure still to come up. */
  private waiting = 0;
  private count = 0;
  private poppedAt = 0;
  /** The heap of gold everything lies on, painted once. */
  private heap: HTMLCanvasElement | null = null;
  private last = 0;
  private rest = 0;
  private sparks: Spark[] = [];
  private pointer: { x: number; y: number; vx: number; vy: number } | null =
    null;
  private held: Hold | null = null;
  private wokeAt = -1e6;
  private breathAt = -1e6;
  private stirredAt = 0;

  public constructor(
    images: HoardImages,
    cutOf: (kind: string) => Cut | undefined
  ) {
    this.images = images;
    this.cutOf = cutOf;
  }

  private get isBeside() {
    return this.width >= BESIDE;
  }

  private get dragonLeft() {
    // A narrow screen keeps the head and lets the tail run out of the frame.
    return Math.max(
      this.width - DRAGON.width - 14,
      Math.round(this.width * 0.06)
    );
  }

  public resize(width: number, height: number, still: boolean) {
    this.width = width;
    this.height = height;
    this.wall = this.isBeside ? this.dragonLeft + 4 : width;
    this.floor = this.isBeside ? height - 26 : height - DRAGON.height - 56;
    this.balls = [];
    this.held = null;
    this.count = 0;
    this.heap = this.paintHeap();
    this.waiting = Math.round(this.wall / ROOM);
    if (still) {
      while (this.waiting > 0) {
        this.pop(this.nextPlace(), 0);
      }
      for (let step = 0; step < 420; step += 1) {
        this.move();
      }
    }
  }

  /** Height of the gold above the floor. */
  private hill(x: number) {
    const share = Math.min(1, Math.max(0, x / this.wall));
    // It runs out under the dragon.
    const past = Math.max(0, 1 - Math.max(0, x - this.wall) / 90);
    const high = (this.isBeside ? 1 : 0.6) * past;
    return (
      (20 +
        Math.sin((share * 0.7 + 0.24) * Math.PI) * 58 +
        Math.sin(x / 31 + 1) * 6 +
        Math.sin(x / 13) * 1.5) *
      high
    );
  }

  /** Bands of coins laid over each other along the hill, the highest behind. */
  private paintHeap() {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, this.width);
    canvas.height = 120;
    const context = canvas.getContext("2d");
    if (!context) {
      return null;
    }
    const { coins } = this.images;
    const bands = 7;
    for (let band = bands; band >= 0; band -= 1) {
      const start = noise(band, 7) * 500;
      for (let x = 0; x < canvas.width; x += 2) {
        const top = 120 - this.hill(x) * (band / bands) - 12;
        // Only the coins: the lamps and jars on top would repeat.
        const from = Math.floor(start + x) % (CAVE.width - 2);
        context.drawImage(coins, from, 18, 2, 26, x, Math.round(top), 2, 26);
      }
      if (band > 0) {
        context.globalCompositeOperation = "source-atop";
        context.fillStyle = "rgba(40, 14, 34, 0.07)";
        context.fillRect(0, 0, canvas.width, 120);
        context.globalCompositeOperation = "source-over";
      }
    }
    return canvas;
  }

  /** Golden steps along the hill, so no two land close together. */
  private nextPlace() {
    return 16 + ((this.count * 0.618) % 1) * (this.wall - 32);
  }

  private largeOf(kind: string | number) {
    if (typeof kind === "number") {
      const cut = {
        u: (kind % 4) * RICH,
        v: Math.floor(kind / 4) * RICH,
        w: RICH,
        h: RICH,
      };
      return { image: this.images.riches, cut };
    }
    const cut = this.cutOf(kind);
    return cut && { image: this.images.props, cut };
  }

  /** Something digs under the gold: a few pieces jump by themselves. */
  private stir(time: number) {
    this.stirredAt = time;
    const at = 40 + noise(Math.floor(time), 3) * (this.wall - 80);
    for (const ball of this.balls) {
      const near = Math.abs(ball.x - at);
      if (near < 46 && ball !== this.held?.ball) {
        const force = (1 - near / 46) * (ball.radius > 12 ? 2.2 : 5);
        ball.lastY = ball.y + force;
        ball.lastX = ball.x - ((ball.x - at) / 46) * 1.6;
      }
    }
  }

  /** Sends the next treasure up out of the gold. */
  private pop(x: number, force: number) {
    this.waiting -= 1;
    this.count += 1;
    const large = LARGE.at(Math.floor(this.count / 6) % LARGE.length);
    const place = large && this.largeOf(large.kind);
    let radius = 5;
    let look: Ball["look"] = { kind: "coin", turn: this.count };
    const image = this.images.items.at(
      (this.count * 3) % this.images.items.length
    );
    if (this.count % 6 === 2 && large && place) {
      ({ radius } = large);
      look = { kind: "large", ...place };
    } else if (this.count % 9 < 5 && image) {
      radius = 12;
      look = { kind: "item", image };
    }
    const left = Math.min(this.wall - radius, Math.max(radius, x));
    const y = this.floor - this.hill(left) - radius;
    this.balls.push({
      x: left,
      y,
      lastX: left - (noise(this.count, 5) - 0.5) * 3,
      lastY: y + force * (0.75 + noise(this.count, 8) * 0.4),
      radius,
      look,
    });
  }

  private ballAt(x: number, y: number) {
    return this.balls.findLast(
      (ball) => ball.look.kind !== "coin" && isOnPicture(ball, x, y)
    );
  }

  /** Whether the pointer is over something that can be picked up. */
  public canHold(x: number, y: number) {
    return this.held !== null || this.ballAt(x, y) !== undefined;
  }

  private isOnDragon(x: number, y: number) {
    return x > this.dragonLeft && y > this.height - DRAGON.height - 10;
  }

  public point(x: number, y: number) {
    const from = this.pointer;
    this.pointer = {
      x,
      y,
      vx: from ? x - from.x : 0,
      vy: from ? y - from.y : 0,
    };
    if (this.held) {
      this.held.x = x;
      this.held.y = y;
    }
    if (this.isOnDragon(x, y)) {
      this.wokeAt = this.last;
    }
  }

  /** Picks up a treasure, wakes the dragon, or calls more out of the gold. */
  public press(x: number, y: number) {
    const ball = this.ballAt(x, y);
    if (ball) {
      this.held = { ball, x, y };
      return;
    }
    if (this.isOnDragon(x, y)) {
      this.breathe();
      return;
    }
    this.waiting += 6;
    for (let index = 0; index < 6; index += 1) {
      this.pop(x + (index - 2.5) * 9, 6.5);
      // The oldest coins sink back into the gold.
      const old = this.balls.findIndex(({ look }) => look.kind === "coin");
      if (this.balls.length > 130 && old !== -1) {
        this.balls.splice(old, 1);
      }
    }
  }

  public release() {
    this.held = null;
  }

  public leave() {
    this.pointer = null;
    this.held = null;
  }

  private breathe() {
    if (this.last - this.breathAt > BREATH + 500) {
      this.breathAt = this.last;
      this.wokeAt = this.last;
    }
  }

  /** One step of the pile: speeds, then contacts, then the walls. */
  private move() {
    const { balls, held, pointer } = this;
    const heat = this.last - this.breathAt;
    const isBreath = heat > 180 && heat < BREATH && this.isBeside;
    const mouth = this.height - 26 - DRAGON.height + SNOUT.y;
    for (const ball of balls) {
      const vx = Math.max(-14, Math.min(14, (ball.x - ball.lastX) * 0.985));
      const vy = Math.max(-14, Math.min(9, (ball.y - ball.lastY) * 0.985));
      ball.lastX = ball.x;
      ball.lastY = ball.y;
      ball.x += vx;
      ball.y += vy + GRAVITY;
      if (isBreath) {
        const far = this.wall - ball.x;
        if (far < 230 && Math.abs(ball.y - mouth) < 26 + far * 0.24) {
          const force = (1 - far / 230) * 0.9;
          ball.x -= force * (8 / Math.max(8, ball.radius)) * 1.5;
          ball.y -= force * (8 / Math.max(8, ball.radius)) * 0.75;
        }
      }
      // A hand that moves through the pile digs into it.
      if (pointer && !held) {
        const speed = Math.hypot(pointer.vx, pointer.vy);
        const near = Math.hypot(ball.x - pointer.x, ball.y - pointer.y);
        if (speed > 1 && near < 16 + ball.radius) {
          const force =
            Math.min(1, speed / 14) * (8 / Math.max(8, ball.radius));
          ball.x += Math.max(-2, Math.min(2, pointer.vx)) * force;
          ball.y -= 1.1 * force;
        }
      }
    }
    if (pointer) {
      pointer.vx *= 0.7;
      pointer.vy *= 0.7;
    }
    if (held) {
      const { ball } = held;
      ball.x = ball.lastX + (held.x - ball.lastX) * 0.35;
      ball.y = ball.lastY + (held.y - ball.lastY) * 0.35;
    }
    balls.sort((a, b) => a.x - b.x);
    for (let round = 0; round < 4; round += 1) {
      for (const [index, ball] of balls.entries()) {
        for (let next = index + 1; next < balls.length; next += 1) {
          const other = balls.at(next);
          // Sorted by x, so nothing further on can touch either.
          if (other === undefined || other.x - ball.x > ball.radius + 32) {
            break;
          }
          part(ball, other);
        }
      }
      for (const ball of balls) {
        this.contain(ball);
      }
    }
  }

  private contain(ball: Ball) {
    const { radius } = ball;
    const ground = this.floor - this.hill(ball.x) - radius;
    if (ball.y > ground) {
      const drop = ball.y - ball.lastY;
      ball.y = ground;
      ball.lastY = drop > 3 ? ground + drop * 0.25 : ground;
      ball.lastX += (ball.x - ball.lastX) * 0.24;
      // Steep gold slides, gentle gold holds.
      const slope = (this.hill(ball.x + 4) - this.hill(ball.x - 4)) / 8;
      if (Math.abs(slope) > 0.32) {
        ball.lastX += slope * 0.12;
      }
    }
    if (ball.x < radius) {
      ball.x = radius;
      ball.lastX = ball.x + (ball.x - ball.lastX) * 0.3;
    }
    if (ball.x > this.wall - radius) {
      const speed = ball.x - ball.lastX;
      ball.x = this.wall - radius;
      ball.lastX = ball.x + Math.min(6, speed * 0.4);
      const isHead = ball.y > this.height - DRAGON.height;
      if (speed > 5 && isHead && this.isBeside && ball !== this.held?.ball) {
        // Hit on the nose.
        this.breathe();
      }
    }
  }

  private step(time: number) {
    while (this.waiting > 0 && time - this.poppedAt > POP_EVERY) {
      this.poppedAt = Math.max(this.poppedAt + POP_EVERY, time - 120);
      this.pop(this.nextPlace(), 5.4);
    }
    const heat = time - this.breathAt;
    if (heat > 180 && heat < BREATH) {
      for (let index = 0; index < 7; index += 1) {
        this.sparks.push({
          x: this.dragonLeft + SNOUT.x,
          y: this.height - 26 - DRAGON.height + SNOUT.y,
          vx: -130 - Math.random() * 260,
          vy: (Math.random() - 0.62) * 110,
          born: time,
          life: 420 + Math.random() * 460,
          colour: EMBERS[Math.floor(Math.random() * EMBERS.length)] ?? "",
        });
      }
    }
    if (this.waiting === 0 && time - this.stirredAt > STIR_EVERY) {
      this.stir(time);
    }
    // Gold dust hangs in the warm air over the heap.
    if (Math.random() < 0.16) {
      const x = Math.random() * this.wall;
      this.sparks.push({
        x,
        y: this.floor - this.hill(x) - 8,
        vx: (Math.random() - 0.5) * 8,
        vy: -9 - Math.random() * 14,
        born: time,
        life: 2600 + Math.random() * 2600,
        colour: EMBERS[1 + Math.floor(Math.random() * 3)] ?? "",
      });
    }
    if (Math.random() < 0.12) {
      const ball = this.balls.at(Math.floor(Math.random() * this.balls.length));
      if (ball) {
        this.glint(ball, time);
      }
    }
  }

  /** Four short rays on a coin or a stone. */
  private glint({ x, y, radius }: Ball, time: number) {
    for (const [vx, vy] of [
      [16, 0],
      [-16, 0],
      [0, 16],
      [0, -16],
    ] as const) {
      const colour = "#fff6d8";
      const top = y - radius * 0.4;
      this.sparks.push({ x, y: top, vx, vy, born: time, life: 320, colour });
    }
  }

  private drawCave(context: CanvasRenderingContext2D) {
    const { width, height, roof } = CAVE;
    const { cave } = this.images;
    const left = Math.round((this.width - width) / 2) % width;
    for (let x = left > 0 ? left - width : left; x < this.width; x += width) {
      const rest = height - roof;
      context.drawImage(cave, 0, 0, width, roof, x, 0, width, roof);
      const gap = this.height - height;
      if (gap > 0) {
        context.drawImage(cave, 0, roof, width, 1, x, roof, width, gap);
      }
      context.drawImage(
        cave,
        0,
        roof,
        width,
        rest,
        x,
        this.height - rest,
        width,
        rest
      );
    }
  }

  private drawDragon(
    context: CanvasRenderingContext2D,
    time: number,
    still: boolean
  ) {
    if (this.held) {
      // It keeps an eye on whoever has something in hand.
      this.wokeAt = Math.max(this.wokeAt, time - 1000);
    }
    const awake = time - this.wokeAt;
    let frame = Math.floor(time / 1500) % 2;
    if (!still && awake >= 0 && awake < 2200) {
      frame = awake < 160 || awake > 2000 ? 2 : 3;
    }
    const heat = time - this.breathAt;
    const shake = heat > 0 && heat < BREATH ? Math.floor(time / 50) % 2 : 0;
    const { width, height } = DRAGON;
    context.drawImage(
      this.images.dragon,
      (still ? 0 : frame) * width,
      0,
      width,
      height,
      this.dragonLeft + shake,
      this.height - height - 26,
      width,
      height
    );
  }

  public draw(context: CanvasRenderingContext2D, time: number, still: boolean) {
    const past = Math.min(50, Math.max(0, time - this.last));
    this.last = time;
    context.clearRect(0, 0, this.width, this.height);
    this.drawCave(context);
    if (this.heap) {
      context.drawImage(this.heap, 0, this.floor - 108);
    }
    this.drawDragon(context, time, still);
    if (!still) {
      this.step(time);
      this.rest += past;
      while (this.rest >= STEP) {
        this.rest -= STEP;
        this.move();
      }
    }
    // Coins lie at the back, so they never cover a treasure.
    for (const kind of ["coin", "large", "item"] as const) {
      for (const ball of this.balls) {
        if (ball.look.kind === kind && ball !== this.held?.ball) {
          drawBall(context, ball);
        }
      }
    }
    const { coins } = this.images;
    for (let x = 0; x < this.width; x += CAVE.width) {
      context.drawImage(coins, x, this.height - COINS + 6);
      if (!this.isBeside) {
        context.drawImage(coins, x - 200, this.floor - 12);
      }
    }
    if (this.held) {
      drawBall(context, this.held.ball);
    }
    this.sparks = this.sparks.filter(({ born, life }) => time - born < life);
    for (const spark of this.sparks) {
      spark.x += (spark.vx * past) / 1000;
      spark.y += (spark.vy * past) / 1000;
      const age = (time - spark.born) / spark.life;
      const size = spark.vx < -100 && age < 0.6 ? 4 : 2;
      context.fillStyle = spark.colour;
      context.fillRect(Math.round(spark.x), Math.round(spark.y), size, size);
    }
  }
}
