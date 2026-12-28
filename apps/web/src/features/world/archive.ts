import {
  archive,
  assets,
  FIRE,
  FRAME,
  frameAt,
  HALL,
  HEARTH,
  LATEST,
  matching,
  NICHES,
  RELIGHT,
  spotAt,
  PICTURES,
} from "./archive-state";
import type { Archive as Shelves, Asset } from "./archive-state";
import { swapColours } from "./colour";
import { disc, noise } from "./draw";
import type { View } from "./draw";
import { Effects } from "./effects";
import { loadImage } from "./images";
import type { Picture } from "./images";
import { repaint } from "./repaint";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** Where every piece lies in `archive.webp`. */
const STAND = { u: 256, v: 0 };
const BOOK = { u: 256, v: 88, w: 32, h: 24, frames: 6 };
const PILE = { u: 400, v: 0, w: 30, h: 24 };
const ASH = { u: 400, v: 24, w: 48, h: 24 };
const MINI = { v: 196, size: 32 };
const FLAME = { v: 228, w: 64, h: 56 };
const ROAR = { v: 284, size: 96 };
const BIRD = { v: 380, w: 96, h: 80, foot: 62 };
const SHEET = { owl: 64, exhibit: 80 };
/** The opening of a standing frame. */
const PANE = { x: 8, y: 12, w: 56, h: 62 };
const PERCH: Point = [HEARTH[0], HALL.y + 102];
const PILE_AT: Point = [334, 5056];
/** Frames of the fire are this long, and of a wing beat. */
const FLICKER = 95;
const BEAT = 80;
/** An asset that is opened jumps from its niche to its frame. */
const LEAP = 520;
/** The bird wakes in the ashes for this long. */
const WAKE = 100;
const REBIRTH = WAKE * 8;
const BOOKS = 6;
const EMBERS = ["#fff0a0", "#ffbe3e", "#f0601c"];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;
const smooth = (t: number) => t * t * (3 - 2 * t);
function settle(t: number) {
  return 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
}
/** A thrown thing on its way, highest in the middle. */
const toss = ([ax, ay]: Point, [bx, by]: Point, t: number, rise: number) =>
  [mix(ax, bx, t), mix(ay, by, t) - Math.sin(t * Math.PI) * rise] as Point;

/** Each figure stirs in its turn; the ones the word found keep dancing. */
function hopOf(time: number, index: number, isLively: boolean) {
  if (isLively) {
    return 3 + Math.round(Math.abs(Math.sin(time / 210 + index)) * 4);
  }
  const isTurn = Math.floor(time / 1300) % assets.length === index;
  const phase = clamp((time % 1300) / 520);
  return isTurn ? Math.round(Math.sin(phase * Math.PI) * 3) : 0;
}

/** Lamplight behind a figure, in two steps. */
function drawHalo(context: Context, x: number, y: number) {
  for (const [radius, strength] of [
    [17, 0.3],
    [12, 0.42],
  ] as const) {
    context.fillStyle = `rgba(255, 164, 52, ${strength})`;
    disc(context, x, y, radius);
  }
}

/** The frame the bird fills lights first, and then the others. */
function relitAt(index: number, picture: number) {
  const turn = index < picture ? index + 1 : index;
  return FIRE.back + (index === picture ? 0 : turn) * RELIGHT;
}

/** One picture of an asset inside its sheet; it stands on its lowest row. */
interface Figure {
  sheet: Picture;
  u: number;
  v: number;
  w: number;
  h: number;
}

export interface Visit {
  view: View;
  time: number;
  still: boolean;
  /** World row up to which the map is drawn. */
  front: number;
  exhibits: Picture;
  /** The owls as drawn, and as the visitor dyed them. */
  owls: { plain: Picture; dyed: Picture; row: number };
  /** The pointer, in world pixels. */
  pointer: Point | null;
}

/** The scratch canvas a burning picture falls apart on. */
function scratch(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function shaded(image: Picture, colour: string) {
  const canvas = scratch(image.width, image.height);
  const context = canvas.getContext("2d");
  if (context) {
    context.drawImage(image, 0, 0);
    context.globalCompositeOperation = "source-atop";
    context.fillStyle = colour;
    context.fillRect(0, 0, image.width, image.height);
  }
  return canvas;
}

/** The Night Library: shelves, a fire that takes things, a bird that does not. */
export class Archive {
  private art: Picture | null = null;
  private dim: Picture | null = null;
  private readonly swapped = new Map<number, Picture>();
  private readonly burning = scratch(SHEET.exhibit, SHEET.exhibit);
  private readonly effects = new Effects();
  private readonly books: Point[] = [];
  private bookAt = 0;
  /** What of the throw already had its sparks. */
  private cue = 0;
  private cueOf = 0;
  private shown: Shelves = archive.state;
  private turnedAt = -Infinity;
  private openedAt = -Infinity;

  public load() {
    const load = async () => {
      const art = await loadImage("archive");
      this.dim = shaded(art, "rgba(16, 14, 52, 0.62)");
      this.art = art;
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The square stays empty.
    load().catch(() => null);
  }

  public static isOutside(view: View) {
    return HALL.y - 60 > view.y + view.height || FRAME.base + 60 < view.y;
  }

  /** Contact shadows, on the ground canvas. */
  public drawShade(
    context: Context,
    view: View,
    front: number,
    still: boolean
  ) {
    const isThere = still || front > HALL.y + HALL.h + 22;
    if (!this.art || !isThere || Archive.isOutside(view)) {
      return;
    }
    const left = HALL.x - view.x;
    const base = HALL.y + HALL.h - view.y;
    for (const [inset, down, strength] of [
      [0, 3, 0.34],
      [5, 6, 0.24],
      [14, 9, 0.16],
    ] as const) {
      context.fillStyle = `rgba(14, 10, 40, ${strength})`;
      context.fillRect(left + inset, base - 3, HALL.w - inset + 6, down + 3);
    }
    for (const index of PICTURES.keys()) {
      const [x, y] = frameAt(index, view.width);
      const middle = Math.round(x - view.x);
      const foot = Math.round(y - view.y);
      context.fillStyle = "rgba(14, 10, 40, 0.3)";
      context.fillRect(middle - 34, foot - 4, 74, 6);
      context.fillRect(middle - 26, foot - 5, 66, 9);
    }
    context.fillStyle = "rgba(14, 10, 40, 0.34)";
    context.fillRect(PILE_AT[0] - view.x + 1, PILE_AT[1] - view.y - 3, 32, 5);
  }

  /** Everything of the stop that stands on the map, with its ground line. */
  public actors(visit: Visit) {
    const { art, dim } = this;
    const { view, time, still, front } = visit;
    const base = HALL.y + HALL.h;
    const arrived = still ? 1 : clamp((front - base) / 90);
    if (!art || !dim || arrived === 0 || Archive.isOutside(view)) {
      return [];
    }
    const { state } = archive;
    this.follow(state, visit);
    const lift = Math.round((1 - settle(arrived)) * 130);
    const past = state.thrown && !still ? time - state.thrown.at : Infinity;
    return [
      {
        base,
        draw: (context: Context) => {
          Archive.drawHall(context, art, dim, visit, past, lift);
          if (lift === 0) {
            Archive.drawFire(context, art, visit, past);
          }
        },
      },
      {
        base: PILE_AT[1],
        draw: (context: Context) => {
          const { u, v, w, h } = PILE;
          const [x, y] = PILE_AT;
          const top = y - h - view.y - lift;
          context.drawImage(art, u, v, w, h, x - view.x, top, w, h);
        },
      },
      {
        base: FRAME.base,
        draw: (context: Context) => {
          this.drawFrames(context, art, visit, past, lift);
        },
      },
      {
        base: FRAME.base + 30,
        draw: (context: Context) => {
          if (lift > 0) {
            return;
          }
          this.drawBooks(context, art, visit);
          this.drawLeap(context, art, visit);
          this.drawLoose(context, visit, past);
          this.drawBird(context, art, visit, past);
          if (!still) {
            this.effects.draw(context, view, time);
          }
        },
      },
    ];
  }

  /** Sparks for what the visitor just changed, and for each turn of the fire. */
  private follow(state: Shelves, { view, time, still }: Visit) {
    const { shown } = this;
    this.shown = state;
    if (still) {
      return;
    }
    if (shown.open !== state.open || shown.picture !== state.picture) {
      const isOpened = shown.open !== state.open;
      this.openedAt = isOpened ? time : -Infinity;
      this.turnedAt = isOpened ? time + LEAP : time;
      const [x, y] = frameAt(state.picture, view.width);
      this.effects.burst(x, y - 44, time, {
        count: 22,
        colours: ["#ffe9a8", "#ffffff", "#ffbe3e"],
        speed: 70,
        lift: 30,
        spread: [26, 24],
      });
      const niche = NICHES.at(state.open);
      if (isOpened && niche) {
        const [left, top, w, h] = niche;
        const middle = HALL.x + left + w / 2;
        this.effects.ring(middle, HALL.y + top + h / 2, time, "#ffe9a8", 30);
      }
    }
    const { thrown } = state;
    if (!thrown) {
      return;
    }
    if (this.cueOf !== thrown.at) {
      this.cueOf = thrown.at;
      this.cue = 0;
    }
    const [x, y] = HEARTH;
    const [frameX, frameY] = frameAt(state.picture, view.width);
    const cues: [at: number, act: () => void][] = [
      [
        FIRE.lit,
        () => {
          this.effects.burst(x, y - 20, time, {
            count: 60,
            colours: EMBERS,
            speed: 90,
            lift: 110,
            pull: 60,
            life: 1400,
            size: 3,
            spread: [22, 8],
          });
        },
      ],
      [
        FIRE.ash,
        () => {
          this.effects.burst(x, y - 10, time, {
            count: 26,
            colours: ["#5c5560", "#8a828c", "#2c262e"],
            speed: 24,
            lift: 34,
            pull: -26,
            life: 1500,
            size: 3,
            spread: [18, 4],
          });
        },
      ],
      [
        FIRE.rise + WAKE * 4,
        () => {
          this.effects.ring(x, y - 20, time, "#ffe08a", 92);
          this.effects.burst(x, y - 16, time, {
            count: 80,
            colours: ["#fffbe0", "#ffe08a", "#ff9d3c"],
            speed: 130,
            lift: 70,
            pull: 90,
            life: 1300,
            size: 3,
            spread: [16, 8],
          });
        },
      ],
      ...PICTURES.map((_, index): [number, () => void] => [
        relitAt(index, state.picture),
        () => {
          const [middle, foot] = frameAt(index, view.width);
          this.effects.ring(middle, foot - 42, time, "#ffe08a", 44);
        },
      ]),
      [
        FIRE.back + RELIGHT * PICTURES.length,
        () => {
          this.effects.burst(frameX, frameY - 44, time, {
            count: 30,
            colours: ["#ffe08a", "#ffffff"],
            speed: 80,
            lift: 40,
            spread: [24, 20],
          });
        },
      ],
    ];
    const inOrder = cues.toSorted(([a], [b]) => a - b);
    for (const [index, [at, act]] of inOrder.entries()) {
      const isDue = time - thrown.at >= at && this.cue <= index;
      if (isDue) {
        this.cue = index + 1;
        // Coming back to a hidden tab must not play everything at once.
        if (time - thrown.at < at + 400) {
          act();
        }
      }
    }
  }

  /** The pixels of an asset as its Source or a Revision. */
  private figure(
    { row, swap }: Asset,
    picture: number,
    { exhibits, owls }: Visit
  ): Figure {
    if (row === null) {
      const { owl: size } = SHEET;
      const sheet = picture === LATEST ? owls.dyed : owls.plain;
      return { sheet, u: 0, v: owls.row * size, w: size, h: 62 };
    }
    const { exhibit: size } = SHEET;
    if (picture < LATEST || !swap) {
      return { sheet: exhibits, u: 0, v: row * size, w: size, h: 74 };
    }
    let sheet = this.swapped.get(row);
    if (!sheet) {
      const rows = { top: row * size, height: size };
      sheet = repaint(exhibits, swapColours(swap), rows);
      this.swapped.set(row, sheet);
    }
    return { sheet, u: 0, v: 0, w: size, h: 74 };
  }

  /** The shelves; with a word in the search, only its niches stay lit. */
  private static drawHall(
    context: Context,
    art: Picture,
    dim: Picture,
    { view, time, still, pointer, owls }: Visit,
    past: number,
    lift: number
  ) {
    const left = HALL.x - view.x;
    const top = HALL.y - view.y - lift;
    const { word, open } = archive.state;
    const isSearching = word.trim() !== "";
    const found = new Set(matching(word));
    const { w, h } = HALL;
    context.drawImage(isSearching ? dim : art, 0, 0, w, h, left, top, w, h);
    const spot = pointer && spotAt(...pointer, view.width);
    for (const [index, asset] of assets.entries()) {
      const cell = NICHES.at(index);
      if (!cell) {
        continue;
      }
      const [x, y, wide, high] = cell;
      const isFound = found.has(asset);
      const isLit = isSearching && isFound;
      const isPointed = spot?.kind === "niche" && spot.index === index;
      const middle = left + x + wide / 2;
      if (isLit) {
        context.drawImage(
          art,
          x - 2,
          y - 2,
          wide + 4,
          high + 4,
          left + x - 2,
          top + y - 2,
          wide + 4,
          high + 4
        );
      }
      if (isLit || isPointed || (index === open && !isSearching)) {
        drawHalo(context, middle, top + y + high - 17);
      }
      const hop = still ? 0 : hopOf(time, index, isLit || isPointed);
      const { size, v } = MINI;
      if (index === open && past < FIRE.back) {
        continue;
      }
      const cellOf = asset.row === null ? 11 + owls.row / 2 : asset.mini;
      context.drawImage(
        isSearching && !isFound ? dim : art,
        cellOf * size,
        v,
        size,
        size,
        middle - size / 2,
        top + y + high - size - hop + 1,
        size,
        size
      );
    }
  }

  private static drawFire(
    context: Context,
    art: Picture,
    { view, time, still }: Visit,
    past: number
  ) {
    const x = HEARTH[0] - view.x;
    const y = HEARTH[1] - view.y;
    const isRoaring = past >= FIRE.lit && past < FIRE.lit + FLICKER * 8;
    // After the roar the fire is out until the bird has been.
    const isOut = past >= FIRE.ash - 200 && past < FIRE.back;
    const isAsh = past >= FIRE.ash - 200 && past < FIRE.rise + 120;
    const heat = isOut ? 0.4 : 1;
    const flutter = still ? 0 : Math.floor(time / FLICKER) % 3;
    for (const [radius, strength] of [
      [isRoaring ? 96 : 58, 0.07],
      [isRoaring ? 66 : 42, 0.1],
      [isRoaring ? 44 : 28, 0.13],
    ] as const) {
      context.fillStyle = `rgba(255, 170, 66, ${strength * heat})`;
      disc(context, x, y - 22, radius + flutter);
    }
    if (isAsh) {
      const { u, v, w, h } = ASH;
      const cold = Math.floor((past - FIRE.ash + 200) / 260);
      const frame = past > FIRE.dive ? 5 : Math.min(4, cold);
      context.drawImage(
        art,
        u + frame * w,
        v,
        w,
        h,
        x - w / 2,
        y - h + 1,
        w,
        h
      );
    }
    if (isRoaring) {
      const { v, size } = ROAR;
      const frame = Math.floor((past - FIRE.lit) / FLICKER);
      context.drawImage(
        art,
        frame * size,
        v,
        size,
        size,
        x - size / 2,
        y - size + 1,
        size,
        size
      );
    } else if (!isOut) {
      const { v, w, h } = FLAME;
      const frame = still ? 0 : Math.floor(time / FLICKER) % 8;
      context.drawImage(art, frame * w, v, w, h, x - w / 2, y - h + 1, w, h);
    }
  }

  /** Behind the glass: the pink of a Source, a lit night for a Revision. */
  private static drawPane(
    context: Context,
    x: number,
    y: number,
    index: number,
    isBack: boolean
  ) {
    const isPink = index === 0 && isBack;
    context.fillStyle = isPink ? "#ff5fc4" : "#1b1c4c";
    context.fillRect(x, y, PANE.w, PANE.h);
    if (isPink || !isBack) {
      return;
    }
    context.save();
    context.beginPath();
    context.rect(x, y, PANE.w, PANE.h);
    context.clip();
    for (const [radius, colour] of [
      [30, "#272a68"],
      [21, "#363c8a"],
    ] as const) {
      context.fillStyle = colour;
      disc(context, x + PANE.w / 2, y + 36, radius);
    }
    context.restore();
  }

  /** The Source and Revisions of the open asset, side by side in standing frames. */
  private drawFrames(
    context: Context,
    art: Picture,
    visit: Visit,
    past: number,
    lift: number
  ) {
    const { view, time, still, pointer } = visit;
    const { open, picture, held, dropped } = archive.state;
    const asset = assets.at(open);
    if (!asset) {
      return;
    }
    const spot = pointer && spotAt(...pointer, view.width);
    const isAway =
      held !== null || (dropped !== null && time - dropped.at < 320);
    // Nothing hangs in the frames while the miniature is still in the air.
    const isBare = this.isLeaping(time, still);
    for (const index of [0, 1, 2].toSorted((a) => (a === picture ? 1 : -1))) {
      const [x, y] = frameAt(index, view.width);
      const left = Math.round(x - view.x) - FRAME.w / 2;
      const top = Math.round(y - view.y) - FRAME.h - lift;
      const isBack = past >= relitAt(index, picture);
      const isChosen = index === picture && isBack;
      const isPointed = spot?.kind === "frame" && spot.index === index;
      const paneX = left + PANE.x;
      const paneY = top + PANE.y;
      Archive.drawPane(context, paneX, paneY, index, isBack);
      const cell = isChosen || (isPointed && isBack) ? FRAME.w : 0;
      context.drawImage(
        art,
        STAND.u + cell,
        STAND.v,
        FRAME.w,
        FRAME.h,
        left,
        top,
        FRAME.w,
        FRAME.h
      );
      if (!isBack || isBare || (index === picture && isAway)) {
        continue;
      }
      const { sheet, u, v, w, h } = this.figure(asset, index, visit);
      const drop = clamp((time - this.turnedAt - index * 70) / 300);
      const fall = still ? 0 : Math.round((1 - settle(drop)) * 14);
      const bob =
        isChosen && !still ? Math.round(1 + Math.sin(time / 420) * 1.4) : 0;
      context.drawImage(
        sheet,
        u,
        v,
        w,
        h,
        Math.round(x - view.x - w / 2),
        paneY + PANE.h - h - bob - fall + (w === SHEET.exhibit ? 0 : -1),
        w,
        h
      );
    }
  }

  private isLeaping(time: number, still: boolean) {
    return !still && time < this.openedAt + LEAP;
  }

  /** The miniature on its way from the shelf to the frame. */
  private drawLeap(
    context: Context,
    art: Picture,
    { view, time, still, owls }: Visit
  ) {
    const { open, picture } = archive.state;
    const t = (time - this.openedAt) / LEAP;
    const asset = assets.at(open);
    const niche = NICHES.at(open);
    if (still || t < 0 || t >= 1 || !asset || !niche) {
      return;
    }
    const [left, top, w, h] = niche;
    const [frameX, frameY] = frameAt(picture, view.width);
    const from: Point = [HALL.x + left + w / 2, HALL.y + top + h / 2];
    const [x, y] = toss(from, [frameX, frameY - 44], smooth(t), 40);
    const { size, v } = MINI;
    const cell = asset.row === null ? 11 + owls.row / 2 : asset.mini;
    context.drawImage(
      art,
      cell * size,
      v,
      size,
      size,
      Math.round(x - view.x) - size / 2,
      Math.round(y - view.y) - size / 2,
      size,
      size
    );
    this.effects.burst(x, y, time, {
      count: 2,
      colours: ["#ffe9a8", "#ffffff", "#ffbe3e"],
      speed: 14,
      pull: 60,
      life: 620,
      spread: [8, 8],
    });
  }

  /** The asset out of its frame: in the hand, in the air or in the fire. */
  private drawLoose(context: Context, visit: Visit, past: number) {
    const { view, time } = visit;
    const { open, picture, held, dropped, thrown } = archive.state;
    const asset = assets.at(open);
    if (!asset) {
      return;
    }
    const figure = this.figure(asset, picture, visit);
    const [frameX, frameY] = frameAt(picture, view.width);
    const home: Point = [frameX, frameY - 44];
    const put = (image: Picture, [x, y]: Point, u = 0, v = 0) => {
      const { w, h } = figure;
      const left = Math.round(x - view.x - w / 2);
      const top = Math.round(y - view.y - h / 2);
      context.drawImage(image, u, v, w, h, left, top, w, h);
    };
    if (held) {
      put(figure.sheet, held, figure.u, figure.v);
      return;
    }
    if (dropped && time - dropped.at < 320) {
      const t = smooth(clamp((time - dropped.at) / 320));
      const at = toss(dropped.from, home, t, 14);
      put(figure.sheet, at, figure.u, figure.v);
      return;
    }
    if (!thrown || past >= FIRE.back) {
      return;
    }
    const pit: Point = [HEARTH[0], HEARTH[1] - 30];
    if (past < FIRE.lit) {
      const from: Point = [thrown.from[0], Math.min(thrown.from[1], home[1])];
      const at = toss(from, pit, clamp(past / FIRE.lit), 34);
      put(figure.sheet, at, figure.u, figure.v);
    } else if (past < FIRE.ash) {
      const gone = (past - FIRE.lit) / (FIRE.ash - FIRE.lit);
      put(this.burn(figure, gone), pit);
    } else if (past >= FIRE.rise + REBIRTH - 200) {
      const [x, y] = Archive.birdAt(past, view.width);
      put(figure.sheet, [x, y + 44], figure.u, figure.v);
    }
  }

  /** The picture with a share of it eaten away, its rim still glowing. */
  private burn({ sheet, u, v, w, h }: Figure, gone: number) {
    const context = this.burning.getContext("2d");
    if (!context) {
      return this.burning;
    }
    context.globalCompositeOperation = "source-over";
    context.clearRect(0, 0, w, h);
    context.drawImage(sheet, u, v, w, h, 0, 0, w, h);
    context.globalCompositeOperation = "source-atop";
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        // The flames climb, so the lowest rows go first.
        const holds = noise(x, y + 5) * 0.4 + (1 - y / h) * 0.6;
        const left = holds - gone * 1.15;
        if (left < 0) {
          context.clearRect(x, y, 2, 2);
        } else if (left < 0.2) {
          context.fillStyle =
            EMBERS[Math.min(2, Math.floor(left / 0.06))] ?? "#f0601c";
          context.fillRect(x, y, 2, 2);
        }
      }
    }
    return this.burning;
  }

  /** The way of the phoenix: into the ash, up to the frame, home again. */
  private static birdAt(past: number, width: number): Point {
    const pit: Point = [HEARTH[0], HEARTH[1] - 43];
    const [frameX, frameY] = frameAt(archive.state.picture, width);
    const over: Point = [frameX, frameY - 88];
    if (past < FIRE.rise) {
      const t = clamp((past - FIRE.dive) / (FIRE.rise - FIRE.dive));
      return toss([PERCH[0], PERCH[1] - 22], pit, t * t, 26);
    }
    const up = FIRE.rise + REBIRTH;
    const rising = clamp((past - up) / (FIRE.back - up));
    if (rising < 1) {
      return toss(pit, over, smooth(rising), 46);
    }
    const from = FIRE.back + 160;
    const homeward = clamp((past - from) / (FIRE.end - from));
    return toss(over, [PERCH[0], PERCH[1] - 22], smooth(homeward), 30);
  }

  private drawBird(
    context: Context,
    art: Picture,
    { view, time, still }: Visit,
    past: number
  ) {
    const isAway = past >= FIRE.dive && past < FIRE.end;
    const clock = still ? 0 : time;
    let row = 0;
    // It looks around now and then, and holds still in between.
    const turn = Math.floor(clock / 170) % 26;
    let frame = turn < 8 ? turn : 0;
    const { v, w, h, foot } = BIRD;
    let ground: number = foot;
    let [x, y] = PERCH;
    let isRight = false;
    if (isAway) {
      const waking = past - FIRE.rise;
      frame = Math.floor(past / BEAT) % 8;
      [x, y] = Archive.birdAt(past, view.width);
      const [soonX] = Archive.birdAt(past + 60, view.width);
      isRight = soonX - x > 0.4;
      if (waking >= 0 && waking < REBIRTH) {
        [row, frame, ground] = [3, Math.floor(waking / WAKE), 78];
        [x, y] = HEARTH;
      } else {
        row = waking >= 0 && past < FIRE.back ? 2 : 1;
        ground = h / 2;
      }
    }
    context.save();
    context.translate(Math.round(x - view.x), Math.round(y - view.y));
    if (isRight) {
      context.scale(-1, 1);
    }
    context.drawImage(art, frame * w, v + row * h, w, h, -w / 2, -ground, w, h);
    context.restore();
    if (isAway && !still && Math.random() < 0.5) {
      this.effects.burst(x, y + 6, time, {
        count: 2,
        colours: EMBERS,
        speed: 16,
        pull: 50,
        life: 700,
        spread: [14, 10],
      });
    }
  }

  /** Books on the wing; a word calls them to the shelves it is found on. */
  private drawBooks(context: Context, art: Picture, visit: Visit) {
    const { view, time, still } = visit;
    const { word } = archive.state;
    const calls =
      word.trim() === ""
        ? []
        : matching(word).map((asset) => NICHES.at(assets.indexOf(asset)));
    const past = Math.min(100, Math.max(0, time - this.bookAt));
    this.bookAt = time;
    const ease = still ? 1 : 1 - Math.exp(-past / 260);
    for (let index = 0; index < BOOKS; index += 1) {
      const phase = (still ? 0 : time / 2600) + index * 1.7;
      const call = calls.at(index);
      const goal: Point = call
        ? [
            HALL.x + call[0] + (index % 2 === 0 ? -2 : call[2] + 2),
            HALL.y + call[1] + 4 + Math.sin(phase * 4) * 3,
          ]
        : [
            // Some circle the roof of the wing, two pass by the tower.
            index < 4
              ? HALL.x + 212 + Math.sin(phase) * 40
              : HALL.x - 14 + Math.sin(phase * 1.4) * 12,
            index < 4
              ? HALL.y + 22 + Math.cos(phase * 1.3) * 22
              : HALL.y + 30 + (index - 4) * 44 + Math.cos(phase * 2) * 8,
          ];
      const from = this.books[index] ?? goal;
      const at: Point = [
        mix(from[0], goal[0], ease),
        mix(from[1], goal[1], ease),
      ];
      this.books[index] = at;
      const { u, v, w, h, frames } = BOOK;
      const beat = still
        ? index % frames
        : Math.floor(time / 90 + index * 2) % frames;
      context.drawImage(
        art,
        u + beat * w,
        v + (index % 3) * h,
        w,
        h,
        Math.round(at[0] - view.x) - w / 2,
        Math.round(at[1] - view.y) - h / 2,
        w,
        h
      );
    }
  }
}
