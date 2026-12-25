import type { Cut } from "./choices";
import { noise } from "./draw";
import type { Picture } from "./images";
import { hillAt } from "./vault-stage";
import type { Stage } from "./vault-stage";

export interface HoardImages {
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

const COIN_ROW = 720;
const COINS = 44;
const STEP = 1000 / 60;
const GRAVITY = 0.3;
const POP_EVERY = 55;
/** Art pixels of ground for every treasure on it. */
const ROOM = 16;
/** More coins than this sink back into the gold. */
const MOST = 130;
/** Speed at which a thrown treasure still hurts. */
const HARD = 2.4;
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
export interface Ball {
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
/** Fire from the dragon's mouth. */
export interface Fire {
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

const NOWHERE: Stage = {
  width: 1,
  height: 1,
  floor: 0,
  ground: 0,
  wall: 1,
  isBeside: true,
  dragon: { x: 0, y: 0 },
  hall: { x: 0, y: 0 },
  rail: null,
  railEnd: 0,
  ledge: 0,
  crown: 0,
  quiet: { textRight: 0, textBottom: 0, linksLeft: 0, linksBottom: 0 },
};

/** The dragon's treasure: it springs from the gold and can be thrown. */
export class Hoard {
  private readonly images: HoardImages;
  private readonly cutOf: (kind: string) => Cut | undefined;
  private readonly onNose: () => void;
  private stage = NOWHERE;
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
  private stirredAt = 0;
  /** Set while the dragon breathes fire. */
  public fire: Fire | null = null;
  /** The treasure a visitor threw last, until somebody deals with it. */
  public thrown: { ball: Ball; restedAt: number | null } | null = null;

  public constructor(
    images: HoardImages,
    cutOf: (kind: string) => Cut | undefined,
    onNose: () => void
  ) {
    this.images = images;
    this.cutOf = cutOf;
    this.onNose = onNose;
  }

  public get isHolding() {
    return this.held !== null;
  }

  public resize(stage: Stage, still: boolean) {
    this.stage = stage;
    this.balls = [];
    this.held = null;
    this.thrown = null;
    this.count = 0;
    this.heap = this.paintHeap();
    this.waiting = Math.round(stage.wall / ROOM);
    if (still) {
      while (this.waiting > 0) {
        this.pop(this.nextPlace(), 0);
      }
      for (let step = 0; step < 420; step += 1) {
        this.move();
      }
    }
  }

  private hill(x: number) {
    return hillAt(this.stage, x);
  }

  /** Bands of coins laid over each other along the hill, the highest behind. */
  private paintHeap() {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, this.stage.width);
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
        const from = Math.floor(start + x) % (COIN_ROW - 2);
        context.drawImage(coins, from, 18, 2, 26, x, Math.round(top), 2, 26);
      }
      if (band > 0) {
        context.globalCompositeOperation = "source-atop";
        context.fillStyle = "rgba(40, 14, 34, 0.07)";
        context.fillRect(0, 0, canvas.width, 120);
        context.globalCompositeOperation = "source-over";
      }
    }
    // The crest is lit, the front lies in steps of shade: people stand out.
    context.globalCompositeOperation = "source-atop";
    context.fillStyle = "rgba(30, 8, 36, 0.13)";
    for (const down of [14, 26, 40]) {
      for (let x = 0; x < canvas.width; x += 2) {
        const high = this.hill(x);
        const top =
          Math.round((120 - high + Math.min(down, high * 0.6)) / 2) * 2;
        context.fillRect(x, top, 2, 120);
      }
    }
    return canvas;
  }

  /** Golden steps along the hill, so no two land close together. */
  private nextPlace() {
    return 16 + ((this.count * 0.618) % 1) * (this.stage.wall - 32);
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
    const at = 40 + noise(Math.floor(time), 3) * (this.stage.wall - 80);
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
    const left = Math.min(this.stage.wall - radius, Math.max(radius, x));
    const y = this.stage.floor - this.hill(left) - radius;
    this.balls.push({
      x: left,
      y,
      lastX: left - (noise(this.count, 5) - 0.5) * 3,
      lastY: y + force * (0.75 + noise(this.count, 8) * 0.4),
      radius,
      look,
    });
  }

  /** Lets coins loose at a place in the air or on the gold. */
  public spill(
    x: number,
    y: number,
    count: number,
    { vx, vy }: { vx: number; vy: number }
  ) {
    for (let index = 0; index < count; index += 1) {
      this.count += 1;
      const wild = noise(this.count, 12) - 0.5;
      this.balls.push({
        x,
        y,
        lastX: x - vx * (0.7 + noise(this.count, 5) * 0.6) - wild,
        lastY: y - vy * (0.7 + noise(this.count, 8) * 0.6),
        radius: 5,
        look: { kind: "coin", turn: this.count },
      });
    }
    this.sink();
  }

  /** The oldest coins sink back into the gold. */
  private sink() {
    while (this.balls.length > MOST) {
      const old = this.balls.findIndex(({ look }) => look.kind === "coin");
      if (old === -1) {
        return;
      }
      this.balls.splice(old, 1);
    }
  }

  /** Pulls the coins in front of the dragon under its chin. */
  public rake() {
    const { wall } = this.stage;
    for (const ball of this.balls) {
      if (ball.look.kind === "coin" && ball.x > wall - 90) {
        ball.lastX = ball.x - 2.4;
        ball.lastY = ball.y + 0.8;
      }
    }
  }

  public take(ball: Ball) {
    this.balls = this.balls.filter((other) => other !== ball);
    if (this.thrown?.ball === ball) {
      this.thrown = null;
    }
    if (this.held?.ball === ball) {
      this.held = null;
    }
  }

  public give(ball: Ball, vx: number, vy: number) {
    ball.lastX = ball.x - vx;
    ball.lastY = ball.y - vy;
    this.balls.push(ball);
  }

  /** The treasure in the visitor's hand or in flight, if it is small. */
  public get bait() {
    const ball = this.held?.ball ?? this.thrown?.ball;
    return ball && ball.look.kind !== "large" ? ball : null;
  }

  /** The thrown treasure while it is fast enough to knock somebody over. */
  public get missile() {
    const ball = this.thrown?.ball;
    if (!ball || this.held) {
      return null;
    }
    const speed = Math.hypot(ball.x - ball.lastX, ball.y - ball.lastY);
    return speed > HARD ? ball : null;
  }

  /** A small treasure that was thrown and has come to rest. */
  public get lost() {
    const { thrown } = this;
    if (thrown === null || thrown.restedAt === null) {
      return null;
    }
    const isRested = this.last - thrown.restedAt > 700;
    return isRested && thrown.ball.look.kind !== "large" ? thrown.ball : null;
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
  }

  /** Picks up the treasure under the pointer. */
  public grab(x: number, y: number) {
    const ball = this.ballAt(x, y);
    if (ball) {
      this.held = { ball, x, y };
      this.thrown = null;
    }
    return ball !== undefined;
  }

  /** Calls more treasure out of the gold. */
  public dig(x: number) {
    this.waiting += 6;
    for (let index = 0; index < 6; index += 1) {
      this.pop(x + (index - 2.5) * 9, 6.5);
    }
    this.sink();
  }

  public release() {
    if (this.held) {
      this.thrown = { ball: this.held.ball, restedAt: null };
    }
    this.held = null;
  }

  public leave() {
    this.pointer = null;
    this.held = null;
  }

  private static blow(ball: Ball, fire: Fire) {
    const far = fire.x - ball.x;
    if (far > 0 && far < 230 && Math.abs(ball.y - fire.y) < 26 + far * 0.24) {
      const force = (1 - far / 230) * 0.9 * (8 / Math.max(8, ball.radius));
      ball.x -= force * 1.5;
      ball.y -= force * 0.75;
    }
  }

  /** A hand that moves through the pile digs into it. */
  private static digInto(
    ball: Ball,
    pointer: { x: number; y: number; vx: number; vy: number }
  ) {
    const speed = Math.hypot(pointer.vx, pointer.vy);
    const near = Math.hypot(ball.x - pointer.x, ball.y - pointer.y);
    if (speed > 1 && near < 16 + ball.radius) {
      const force = Math.min(1, speed / 14) * (8 / Math.max(8, ball.radius));
      ball.x += Math.max(-2, Math.min(2, pointer.vx)) * force;
      ball.y -= 1.1 * force;
    }
  }

  /** One step of the pile: speeds, then contacts, then the walls. */
  private move() {
    const { balls, held, pointer, fire } = this;
    for (const ball of balls) {
      const vx = Math.max(-14, Math.min(14, (ball.x - ball.lastX) * 0.985));
      const vy = Math.max(-14, Math.min(9, (ball.y - ball.lastY) * 0.985));
      ball.lastX = ball.x;
      ball.lastY = ball.y;
      ball.x += vx;
      ball.y += vy + GRAVITY;
      if (fire && this.stage.isBeside) {
        Hoard.blow(ball, fire);
      }
      if (pointer && !held) {
        Hoard.digInto(ball, pointer);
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

  /** Nothing may lie in front of the crown the goblin is after. */
  private clearCrown(ball: Ball) {
    const off = ball.x - this.stage.crown;
    if (ball.look.kind !== "coin" && Math.abs(off) < ball.radius + 17) {
      // Beside the dragon's nose there may be no room on the right.
      const isTight = this.stage.wall - this.stage.crown < ball.radius * 2 + 17;
      ball.x += off < 0 || isTight ? -0.5 : 0.5;
    }
  }

  private contain(ball: Ball) {
    const { radius } = ball;
    const { floor, wall, dragon, isBeside } = this.stage;
    const ground = floor - this.hill(ball.x) - radius;
    if (ball.y > ground) {
      const drop = ball.y - ball.lastY;
      ball.y = ground;
      ball.lastY = drop > 3 ? ground + drop * 0.25 : ground;
      ball.lastX += (ball.x - ball.lastX) * 0.24;
      this.clearCrown(ball);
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
    if (ball.x > wall - radius) {
      const speed = ball.x - ball.lastX;
      ball.x = wall - radius;
      ball.lastX = ball.x + Math.min(6, speed * 0.4);
      const isHead = ball.y > dragon.y;
      if (speed > 5 && isHead && isBeside && ball !== this.held?.ball) {
        // Hit on the nose.
        this.onNose();
      }
    }
  }

  private step(time: number) {
    while (this.waiting > 0 && time - this.poppedAt > POP_EVERY) {
      this.poppedAt = Math.max(this.poppedAt + POP_EVERY, time - 120);
      this.pop(this.nextPlace(), 5.4);
    }
    if (this.fire) {
      this.flames(this.fire, time);
    }
    if (this.waiting === 0 && time - this.stirredAt > STIR_EVERY) {
      this.stir(time);
    }
    // Gold dust hangs in the warm air over the heap.
    if (Math.random() < 0.16) {
      const x = Math.random() * this.stage.wall;
      this.sparks.push({
        x,
        y: this.stage.floor - this.hill(x) - 8,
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
    this.watchThrown(time);
  }

  private flames({ x, y }: Fire, time: number) {
    for (let index = 0; index < 7; index += 1) {
      this.sparks.push({
        x,
        y,
        vx: -130 - Math.random() * 260,
        vy: (Math.random() - 0.62) * 110,
        born: time,
        life: 420 + Math.random() * 460,
        colour: EMBERS[Math.floor(Math.random() * EMBERS.length)] ?? "",
      });
    }
  }

  private watchThrown(time: number) {
    const { thrown } = this;
    if (thrown) {
      const { x, y, lastX, lastY } = thrown.ball;
      const isFast = Math.hypot(x - lastX, y - lastY) > 0.4;
      thrown.restedAt = isFast ? null : (thrown.restedAt ?? time);
    }
  }

  /** A burst of coloured sparks in the air. */
  public burst(x: number, y: number, colours: string[], count = 14) {
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2;
      const speed = 22 + Math.random() * 46;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 14,
        born: this.last,
        life: 380 + Math.random() * 420,
        colour: colours[index % colours.length] ?? "#ffffff",
      });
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

  /** Moves everything to this moment. */
  public update(time: number) {
    const past = Math.min(50, Math.max(0, time - this.last));
    this.last = time;
    this.step(time);
    this.rest += past;
    while (this.rest >= STEP) {
      this.rest -= STEP;
      this.move();
    }
    this.sparks = this.sparks.filter(({ born, life }) => time - born < life);
    for (const spark of this.sparks) {
      spark.x += (spark.vx * past) / 1000;
      spark.y += (spark.vy * past) / 1000;
    }
  }

  public drawHeap(context: CanvasRenderingContext2D) {
    if (this.heap) {
      context.drawImage(this.heap, 0, this.stage.floor - 108);
    }
  }

  /** The treasure, and the row of coins it lies behind. */
  public drawBalls(context: CanvasRenderingContext2D) {
    const { width, height, floor, isBeside } = this.stage;
    // Coins lie at the back, so they never cover a treasure.
    for (const kind of ["coin", "large", "item"] as const) {
      for (const ball of this.balls) {
        if (ball.look.kind === kind && ball !== this.held?.ball) {
          drawBall(context, ball);
        }
      }
    }
    const { coins } = this.images;
    for (let x = 0; x < width + 310; x += COIN_ROW) {
      context.drawImage(coins, x - 310, height - COINS + 13);
      context.drawImage(coins, x, height - COINS + 6);
      if (!isBeside) {
        context.drawImage(coins, x - 200, floor - 12);
      }
    }
  }

  /** What is in the hand or in the air in front of everything. */
  public drawFront(context: CanvasRenderingContext2D, time: number) {
    if (this.held) {
      drawBall(context, this.held.ball);
    }
    for (const spark of this.sparks) {
      const age = (time - spark.born) / spark.life;
      const size = spark.vx < -100 && age < 0.6 ? 4 : 2;
      context.fillStyle = spark.colour;
      context.fillRect(Math.round(spark.x), Math.round(spark.y), size, size);
    }
  }
}
