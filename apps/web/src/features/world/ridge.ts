import { noise } from "./draw";
import type { View } from "./draw";
import type { Effects } from "./effects";
import { loadImage } from "./images";
import type { Picture } from "./images";
import { ORIGINALS } from "./originals";
import { glass, settled } from "./ridge-state";
import type { Pane } from "./ridge-state";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** Where the mirror stands, and the glass inside its frame. */
const MIRROR = { x: 384, y: 1968, w: 176, h: 200 };
const GLASS = { x: MIRROR.x + 16, y: MIRROR.y + 30 };
const FOOT = MIRROR.y + MIRROR.h;
/** The owl steps out in front of the frame. */
const STEP: Point = [MIRROR.x + MIRROR.w / 2, FOOT + 11];
const HEAP = { w: 152, h: 28, stages: 5 };
const MITTEN = 40;
/** The glass shows this part of the 64 × 64 grid, three art pixels a cell. */
const PART = { x: 8, y: 15, size: 48 };
const CUBE = 3;
const SIZE = PART.size * CUBE;
const COUNT = PART.size * PART.size;
const BIRD = 64;
/** Sweeps the mitten makes from top to bottom. */
const SWEEPS = 5;
/** Cells round the hand that lose their frost, and that snap to the grid. */
const HAND = { frost: 9.5, snap: 7 };
/** The rest wipes itself once this much is done by hand. */
const ENOUGH = 0.72;
const SNAP = 210;
const CONDENSE = 1150;
const SHAKE = 760;
const BURSTS = [0, 210, 430];
const PINK = ["#fe78ba", "#ffa9d3", "#ffd3e8", "#d9559a"];
const TILES = ["#a9c8ea", "#97b9e0"];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;

/** Middle of the hand on its way over the glass, in cells. */
function handAt(share: number): Point {
  const way = Math.min(SWEEPS - 0.001, clamp(share) * SWEEPS);
  const sweep = Math.floor(way);
  const along = way - sweep;
  const across = sweep % 2 === 0 ? along : 1 - along;
  return [
    across * PART.size,
    ((sweep + 0.5) * PART.size) / SWEEPS + Math.sin(along * 9) * 2,
  ];
}

/** Share of the way at which the hand passes each cell. */
const ORDER = Array.from({ length: COUNT }, (_, index) => {
  const x = index % PART.size;
  const y = Math.floor(index / PART.size);
  const sweep = Math.min(SWEEPS - 1, Math.floor((y / PART.size) * SWEEPS));
  const across = (x + noise(x, y) * 5) / (PART.size + 5);
  return (sweep + (sweep % 2 === 0 ? across : 1 - across)) / SWEEPS;
});

function canvasOf(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

/** Top left of a cell, in art pixels of the glass. */
const cubeAt = (index: number): Point => [
  (index % PART.size) * CUBE,
  Math.floor(index / PART.size) * CUBE,
];
/** Nothing is behind the cut-out owl: a checker in the colours of ice. */
const tileAt = (index: number) =>
  TILES[
    (Math.floor((index % PART.size) / 4) + Math.floor(index / PART.size / 4)) %
      2
  ] ?? "";

interface Crumb {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  born: number;
  floor: number;
  colour: string;
}

export interface Ridge {
  view: View;
  time: number;
  still: boolean;
  /** Share the scroll has wiped. */
  thaw: number;
  /** The visitor is at this stop. */
  isHere: boolean;
  /** Pointer on the map. */
  pointer: Point | null;
  /** Sheet and idle row of the approved owl. */
  owls: Picture;
  owl: number;
}

/**
 * A frozen mirror that holds the generated picture. Wherever the frost is
 * wiped off, the picture snaps to its grid and the backdrop falls as snow.
 */
export class Mirror {
  private art: Record<"mirror" | "frost" | "heap" | "mitten", Picture> | null =
    null;
  private isLoading = false;
  private readonly sources: (Picture | undefined)[] = [];
  /** When each cell was wiped; 0 is frozen. */
  private readonly wiped = new Float64Array(COUNT);
  private readonly byHand = new Uint8Array(COUNT);
  /** Cells of the sprite that hold a pixel, by owl. */
  private solid: { key: string; cells: string[] } = { key: "", cells: [] };
  private frost: HTMLCanvasElement | null = null;
  private share = 0;
  private pane: Pane = "Wipe";
  private doneAt = Infinity;
  private hand: Point = [PART.size / 2, PART.size / 2];
  private lastHand: Point | null = null;
  private handledAt = -Infinity;
  private crumbs: Crumb[] = [];
  private last = 0;
  /** Bursts of snow the owl has shaken off so far. */
  private shaken = 0;
  /** The empty glass, and the one with every settled cell. */
  private readonly empty = canvasOf(SIZE);
  private readonly board = canvasOf(SIZE);
  private readonly isPainted = new Uint8Array(COUNT);

  /** Ground line, for the order in which the map is drawn. */
  public readonly base = FOOT - 8;
  public readonly step = STEP;
  public readonly middle: Point = [GLASS.x + SIZE / 2, GLASS.y + SIZE / 2 + 34];

  public load() {
    if (this.isLoading) {
      return;
    }
    this.isLoading = true;
    const run = async () => {
      const [mirror, frost, heap, mitten] = await Promise.all([
        loadImage("ridge/mirror"),
        loadImage("ridge/frost"),
        loadImage("ridge/heap"),
        loadImage("ridge/mitten"),
      ]);
      this.art = { mirror, frost, heap, mitten };
      const context = this.empty.getContext("2d");
      if (context) {
        for (let index = 0; index < COUNT; index += 1) {
          context.fillStyle = tileAt(index);
          context.fillRect(...cubeAt(index), CUBE, CUBE);
        }
      }
      this.freeze();
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The ridge stays without its mirror.
    run().catch(() => null);
  }

  public get isReady() {
    return this.art !== null;
  }

  public static isOutside({ y, height }: View) {
    return MIRROR.y - 20 > y + height || FOOT + 40 < y;
  }

  private static holds(x: number, y: number) {
    return (
      x >= GLASS.x && y >= GLASS.y && x < GLASS.x + SIZE && y < GLASS.y + SIZE
    );
  }

  /** The owl is still a picture behind the glass. */
  public isHolding(time: number) {
    return time < this.doneAt + CONDENSE;
  }

  /** The owl shakes the snow off, looking left and right in turn. */
  public shakes(time: number) {
    const past = time - this.doneAt - CONDENSE;
    return past >= 0 && past < SHAKE ? Math.floor(past / 85) % 2 === 1 : null;
  }

  /** A click on the glass wipes a wide patch. */
  public rub(x: number, y: number, time: number) {
    if (!Mirror.holds(x, y) || this.pane === "Source") {
      return false;
    }
    this.wipe([(x - GLASS.x) / CUBE, (y - GLASS.y) / CUBE], time, 1.7);
    return true;
  }

  private freeze() {
    this.wiped.fill(0);
    this.byHand.fill(0);
    this.doneAt = Infinity;
    this.shaken = 0;
    this.lastHand = null;
    this.isPainted.fill(0);
    this.board.getContext("2d")?.clearRect(0, 0, SIZE, SIZE);
    const canvas = canvasOf(SIZE);
    if (this.art) {
      canvas.getContext("2d")?.drawImage(this.art.frost, 0, 0);
    }
    this.frost = canvas;
  }

  /** The hand goes from its last place to the next without a gap. */
  private wipe([x, y]: Point, time: number, reach = 1) {
    const [fromX, fromY] = this.lastHand ?? [x, y];
    const steps = Math.max(1, Math.ceil(Math.hypot(x - fromX, y - fromY) / 3));
    this.handledAt = time;
    for (let step = 1; step <= steps; step += 1) {
      const middleX = mix(fromX, x, step / steps);
      const middleY = mix(fromY, y, step / steps);
      for (let index = 0; index < COUNT; index += 1) {
        const away =
          Math.hypot(
            (index % PART.size) - middleX,
            Math.floor(index / PART.size) - middleY
          ) / reach;
        if (away < HAND.frost) {
          this.clear(index);
        }
        if (
          away < HAND.snap + noise(index, 5) * 1.6 &&
          this.byHand[index] === 0
        ) {
          this.byHand[index] = 1;
          if (this.wiped[index] === 0) {
            this.wiped[index] = time + away * 9;
          }
        }
      }
    }
    this.hand = [x, y];
    this.lastHand = [x, y];
  }

  private clear(index: number) {
    this.frost?.getContext("2d")?.clearRect(...cubeAt(index), CUBE, CUBE);
  }

  /** Share that is wiped without the hand. */
  private static thawed(ridge: Ridge) {
    const { pane, share } = glass.state;
    if (pane === "Source") {
      return 0;
    }
    if (pane === "Prepared" || ridge.still) {
      return pane === "Wipe" ? (share ?? 1) : 1;
    }
    return share ?? ridge.thaw;
  }

  /** Brings every cell to where the hand, the scroll and the panel have it. */
  public follow(ridge: Ridge, effects: Effects) {
    const { time, still } = ridge;
    if (!this.art) {
      return;
    }
    const past = Math.min(100, Math.max(0, time - this.last));
    this.last = time;
    const { pane, share } = glass.state;
    const goal = Mirror.thawed(ridge);
    if (
      pane !== this.pane ||
      (goal === 0 && ridge.thaw === 0 && this.share > 0)
    ) {
      this.pane = pane;
      this.freeze();
    }
    this.move(ridge, goal, past);
    const done = this.sweep(ridge, goal, past);
    if (pane === "Source" && this.frost) {
      this.frost.getContext("2d")?.clearRect(0, 0, SIZE, SIZE);
    }
    const reached = done / COUNT;
    this.finish(reached, share, time, still);
    this.share = reached;
    const rounded = Math.round(reached * 50) / 50;
    if (settled.state !== rounded) {
      settled.setState(() => rounded);
    }
    this.shake(effects, time, still);
  }

  /** The hand follows the pointer, or goes its own way with the scroll. */
  private move(
    { time, still, pointer, isHere }: Ridge,
    goal: number,
    past: number
  ) {
    const canRub = this.pane === "Wipe" && isHere && !still;
    if (canRub && pointer && Mirror.holds(...pointer)) {
      this.wipe(
        [(pointer[0] - GLASS.x) / CUBE, (pointer[1] - GLASS.y) / CUBE],
        time
      );
    } else {
      this.lastHand = null;
      const isIdle = time - this.handledAt > 900;
      if (isIdle) {
        const [x, y] = goal >= 1 ? [PART.size + 4, 30] : handAt(goal);
        const ease = 1 - Math.exp(-past / 130);
        this.hand = [mix(this.hand[0], x, ease), mix(this.hand[1], y, ease)];
      }
    }
  }

  /** Wipes or freezes every cell the goal passed, and counts the wiped ones. */
  private sweep(ridge: Ridge, goal: number, past: number) {
    const { time, still } = ridge;
    let done = 0;
    const isFull = this.doneAt < Infinity;
    for (let index = 0; index < COUNT; index += 1) {
      const isWiped =
        isFull || this.byHand[index] === 1 || (ORDER[index] ?? 1) < goal;
      const at = this.wiped[index] ?? 0;
      if (isWiped && at === 0) {
        this.wiped[index] = still ? -1e6 : time + noise(index, 9) * 150;
        this.clear(index);
      } else if (!isWiped && at !== 0) {
        this.wiped[index] = 0;
        this.refreeze(index);
      } else if (at !== 0 && time - at >= 0 && time - at < past) {
        this.crumble(index, ridge);
      }
      done += isWiped ? 1 : 0;
    }
    return done;
  }

  private finish(
    reached: number,
    share: number | null,
    time: number,
    still: boolean
  ) {
    const isEnough = share === null && this.byHandShare() > ENOUGH;
    if (this.doneAt < Infinity || (reached < 1 && !isEnough)) {
      if (this.doneAt < Infinity && share !== null && share < 1) {
        this.doneAt = Infinity;
        this.shaken = 0;
        this.byHand.fill(0);
      }
      return;
    }
    const [handX, handY] = this.hand;
    let latest = time;
    for (let index = 0; index < COUNT; index += 1) {
      if (this.wiped[index] === 0) {
        // The rest cracks open from the hand outwards.
        const away = Math.hypot(
          (index % PART.size) - handX,
          Math.floor(index / PART.size) - handY
        );
        this.wiped[index] = time + away * 16;
        this.clear(index);
      }
      latest = Math.max(latest, this.wiped[index] ?? 0);
    }
    this.doneAt = still ? -1e6 : latest + SNAP + 260;
    this.shaken = still ? BURSTS.length : 0;
  }

  private byHandShare() {
    let count = 0;
    for (const cell of this.byHand) {
      count += cell;
    }
    return count / COUNT;
  }

  private refreeze(index: number) {
    const [x, y] = cubeAt(index);
    this.isPainted[index] = 0;
    this.board.getContext("2d")?.clearRect(x, y, CUBE, CUBE);
    if (this.art) {
      this.frost
        ?.getContext("2d")
        ?.drawImage(this.art.frost, x, y, CUBE, CUBE, x, y, CUBE, CUBE);
    }
  }

  /** What was never a real pixel falls off the glass. */
  private crumble(index: number, { time, owls, owl }: Ridge) {
    const isOwl = (this.cells(owls, owl)[index] ?? "") !== "";
    if (this.crumbs.length > 320 || noise(index, 31) > (isOwl ? 0.12 : 0.5)) {
      return;
    }
    const x = GLASS.x + (index % PART.size) * CUBE;
    this.crumbs.push({
      x,
      y: GLASS.y + Math.floor(index / PART.size) * CUBE,
      speedX: (noise(index, 11) - 0.5) * 34,
      speedY: -14 - noise(index, 12) * 26,
      born: time,
      floor: FOOT + noise(index, 13) * 9 - 5,
      colour: isOwl
        ? (["#ffffff", "#d9e7f5"][index % 2] ?? "#fff")
        : (PINK[index % PINK.length] ?? "#fff"),
    });
  }

  private shake(effects: Effects, time: number, still: boolean) {
    const wait = BURSTS[this.shaken];
    if (still || wait === undefined || time < this.doneAt + CONDENSE + wait) {
      return;
    }
    const [x, y] = STEP;
    if (this.shaken === 0) {
      effects.ring(x, y - 16, time, "#ffffff", 46);
    }
    this.shaken += 1;
    effects.burst(x, y - 24, time, {
      count: 26,
      colours: ["#ffffff", "#d9e7f5", "#ffd3e8"],
      speed: 84,
      lift: 34,
      pull: 190,
      life: 900,
      size: 3,
      spread: [16, 14],
    });
  }

  /** Colour of every cell of the glass; empty where the backdrop was. */
  private cells(owls: Picture, owl: number) {
    const key = `${owl}/${owls.width}`;
    if (this.solid.key === key) {
      return this.solid.cells;
    }
    const canvas = canvasOf(PART.size);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const cells: string[] = [];
    if (context) {
      context.drawImage(owls, -PART.x, -owl * 2 * BIRD - PART.y);
      const { data } = context.getImageData(0, 0, PART.size, PART.size);
      for (let i = 0; i < data.length; i += 4) {
        cells.push(
          (data[i + 3] ?? 0) > 128
            ? `rgb(${data[i]}, ${data[i + 1]}, ${data[i + 2]})`
            : ""
        );
      }
    }
    this.solid = { key, cells };
    return cells;
  }

  /** The generated picture as it came: near a grid, but never on it. */
  private source(owl: number) {
    const known = this.sources[owl];
    if (known) {
      return known;
    }
    const name = ORIGINALS[owl];
    if (name === undefined) {
      return null;
    }
    const canvas = canvasOf(SIZE);
    this.sources[owl] = canvas;
    const paint = async () => {
      const image = await loadImage(name);
      const context = canvas.getContext("2d");
      if (!context) {
        return;
      }
      const cell = image.width / BIRD;
      // Five per cent larger and half a cell off, as a generated grid drifts.
      const width = (PART.size * cell) / 1.05;
      context.imageSmoothingQuality = "high";
      context.drawImage(
        image,
        PART.x * cell + (PART.size * cell - width) / 2 + cell * 0.45,
        PART.y * cell + (PART.size * cell - width) / 2 - cell * 0.35,
        width,
        width,
        0,
        0,
        SIZE,
        SIZE
      );
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The glass stays pink.
    paint().catch(() => null);
    return canvas;
  }

  public draw(context: Context, ridge: Ridge) {
    const { art } = this;
    const { view, time, still } = ridge;
    if (!art) {
      return;
    }
    const left = GLASS.x - Math.round(view.x);
    const top = GLASS.y - Math.round(view.y);
    context.fillStyle = PINK[0] ?? "";
    context.fillRect(left, top, SIZE, SIZE);
    const source = this.source(ridge.owl);
    if (source) {
      context.drawImage(source, left, top);
    }
    this.drawCells(context, ridge, left, top);
    if (this.frost) {
      context.drawImage(this.frost, left, top);
    }
    if (!still) {
      Mirror.drawGleam(context, left, top, time);
    }
    const x = MIRROR.x - Math.round(view.x);
    const y = MIRROR.y - Math.round(view.y);
    // Dark under the frame, and a hard shadow away from the light.
    context.fillStyle = "rgba(24, 28, 74, 0.42)";
    context.fillRect(x + 8, y + MIRROR.h - 19, MIRROR.w - 16, 11);
    context.fillRect(x + 20, y + MIRROR.h - 8, MIRROR.w + 2, 5);
    context.fillRect(x + 34, y + MIRROR.h - 3, MIRROR.w - 26, 3);
    context.drawImage(art.mirror, x, y);
    const stage = Math.min(
      HEAP.stages - 1,
      Math.floor(this.share * HEAP.stages) - (this.share < 0.08 ? 1 : 0)
    );
    if (stage >= 0 && glass.state.pane !== "Source") {
      context.drawImage(
        art.heap,
        0,
        stage * HEAP.h,
        HEAP.w,
        HEAP.h,
        x + (MIRROR.w - HEAP.w) / 2,
        y + MIRROR.h - HEAP.h + 2,
        HEAP.w,
        HEAP.h
      );
    }
  }

  private drawCells(context: Context, ridge: Ridge, left: number, top: number) {
    const { time, still, owls, owl } = ridge;
    const cells = this.cells(owls, owl);
    const board = this.board.getContext("2d");
    const moving: number[] = [];
    for (let index = 0; index < COUNT; index += 1) {
      const at = this.wiped[index] ?? 0;
      if (at === 0 || time < at || this.isPainted[index] === 1) {
        continue;
      }
      if (time - at < SNAP) {
        moving.push(index);
        continue;
      }
      this.isPainted[index] = 1;
      if (board) {
        board.fillStyle = cells[index] || tileAt(index);
        board.fillRect(...cubeAt(index), CUBE, CUBE);
      }
    }
    // Once it is out, the owl sees itself breathe in the mirror.
    if (!still && !this.isHolding(time)) {
      context.drawImage(this.empty, left, top);
      context.drawImage(
        owls,
        (Math.floor(time / 230) % 4) * BIRD + PART.x,
        owl * 2 * BIRD + PART.y,
        PART.size,
        PART.size,
        left,
        top,
        SIZE,
        SIZE
      );
      return;
    }
    context.drawImage(this.board, left, top);
    for (const index of moving) {
      // An ice cube: it jumps, flashes and clicks into the grid.
      const past = time - (this.wiped[index] ?? 0);
      const step = Math.floor((past / SNAP) * 3);
      const [x, y] = cubeAt(index);
      context.fillStyle = ["#ffffff", "#c8f2ff", "#7fdcf2"][step] ?? "#fff";
      context.fillRect(left + x, top + y - (2 - step), CUBE, CUBE);
      context.fillStyle = "#ffffff";
      context.fillRect(left + x, top + y - (2 - step), CUBE - 1, 1);
    }
  }

  /** Two hard strips of light that cross the glass now and then. */
  private static drawGleam(
    context: Context,
    left: number,
    top: number,
    time: number
  ) {
    const way = ((time / 5200) % 1) * 3;
    if (way > 1) {
      return;
    }
    const middle = Math.round(way * (SIZE + 90)) - 45;
    context.fillStyle = "rgba(255, 255, 255, 0.26)";
    for (let row = 0; row < SIZE; row += 3) {
      for (const [shift, width] of [
        [0, 12],
        [18, 5],
      ] as const) {
        const from = middle + shift + 36 - Math.floor(row / 6) * 3;
        const start = Math.max(0, from);
        const end = Math.min(SIZE, from + width);
        if (end > start) {
          context.fillRect(left + start, top + row, end - start, 3);
        }
      }
    }
  }

  /** What moves in front of the frame: snow, the cubes and the mitten. */
  public drawFront(context: Context, ridge: Ridge) {
    const { view, time, still, isHere } = ridge;
    if (!this.art || still) {
      return;
    }
    this.crumbs = this.crumbs.filter(({ born }) => time - born < 1500);
    for (const crumb of this.crumbs) {
      const t = (time - crumb.born) / 1000;
      const y = crumb.y + crumb.speedY * t + 150 * t * t;
      context.fillStyle = crumb.colour;
      context.fillRect(
        Math.round(crumb.x + crumb.speedX * Math.min(t, 0.9) - view.x),
        Math.round(Math.min(y, crumb.floor) - view.y),
        CUBE,
        CUBE
      );
    }
    this.drawCondense(context, ridge);
    if (isHere) {
      this.drawMitten(context, ridge, this.art.mitten);
    }
  }

  /** The large cubes fly out of the glass and close up to the real sprite. */
  private drawCondense(context: Context, { view, time, owls, owl }: Ridge) {
    const past = time - this.doneAt;
    if (past < 0 || past >= CONDENSE) {
      return;
    }
    const cells = this.cells(owls, owl);
    const toX = STEP[0] - 32 + PART.x;
    const toY = STEP[1] - 62 + PART.y;
    for (const [index, colour] of cells.entries()) {
      if (colour === "") {
        continue;
      }
      const column = index % PART.size;
      const row = Math.floor(index / PART.size);
      const wait = (1 - row / PART.size) * 380 + noise(index, 41) * 180;
      const t = clamp((past - wait) / 560);
      if (t === 0) {
        continue;
      }
      const eased = t * t * (3 - 2 * t);
      const arc = Math.sin(t * Math.PI);
      const size = [3, 2, 1][Math.min(2, Math.floor(eased * 3))] ?? 1;
      context.fillStyle = colour;
      context.fillRect(
        Math.round(
          mix(GLASS.x + column * CUBE, toX + column, eased) +
            arc * (noise(index, 42) - 0.5) * 60 -
            view.x
        ),
        Math.round(
          mix(GLASS.y + row * CUBE, toY + row, eased) - arc * 26 - view.y
        ),
        size,
        size
      );
    }
  }

  private drawMitten(context: Context, { view, time }: Ridge, art: Picture) {
    const isWiping = time - this.handledAt < 260;
    const isProud = this.doneAt < Infinity && time - this.doneAt < 3200;
    let frame = 4 + (Math.floor(time / 380) % 2);
    if (isWiping || (this.share > 0 && this.share < 1 && this.isMoving(time))) {
      frame = Math.floor(time / 90) % 4;
    } else if (isProud) {
      frame = 6 + (Math.floor(time / 260) % 2);
    }
    const bob = frame > 3 ? Math.round(Math.sin(time / 420) * 3) : 0;
    context.drawImage(
      art,
      frame * MITTEN,
      0,
      MITTEN,
      MITTEN,
      Math.round(GLASS.x + this.hand[0] * CUBE - 20 - view.x),
      Math.round(GLASS.y + this.hand[1] * CUBE - 20 - view.y) + bob,
      MITTEN,
      MITTEN
    );
  }

  private movedAt = -Infinity;
  private movedShare = 0;
  /** The scroll has pushed the hand just now. */
  private isMoving(time: number) {
    if (this.share !== this.movedShare) {
      this.movedShare = this.share;
      this.movedAt = time;
    }
    return time - this.movedAt < 200;
  }
}
