import { disc, drawCell } from "./draw";
import type { View } from "./draw";
import type { Picture } from "./images";

/** One cut-out on a shelf; `frames` cells of `cell` pixels make it move. */
export interface Piece {
  name: string;
  image: Picture;
  u: number;
  v: number;
  w: number;
  h: number;
  cell?: number;
  frames?: number;
}
/** What the shelves carry, by lane. */
export interface Stock {
  treasures: Piece[];
  cast: Piece[];
  places: Piece[];
}

interface Lane {
  pieces: Piece[];
  /** Ground line, in art pixels from the top of the screen. */
  base: number;
  tall: number;
  /** Art pixels per second; negative runs to the left. */
  speed: number;
  glow: string;
  gap: number;
  /** Where the shelf comes out of the dark, and where it is fully lit. */
  dark: number;
  lit: number;
}
interface Spell {
  lane: number;
  x: number;
  row: number;
  born: number;
}

export interface Stage {
  back: CanvasRenderingContext2D;
  front: CanvasRenderingContext2D;
  view: View;
  /** 0 map, 1 the shelves alone. */
  amount: number;
  time: number;
  still: boolean;
  hover: readonly [number, number] | null;
  /** Deliveries so far; every new one runs a wave along the shelves. */
  sent: number;
  vfx: Picture;
}

const TITLE_BAR = 20;
const VFX = { cell: 144, foot: 112, frames: 10, time: 72 };
/** Shelf edge from the light on top to the shadow under it. */
const RAIL = [
  ["#ffe2a0", 1],
  ["#e8a03e", 2],
  ["#a9621f", 2],
  ["#5b2f14", 1],
  ["#0d0b20", 3],
] as const;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const easeOut = (t: number) => 1 - (1 - t) ** 3;

function lengthOf({ pieces, gap }: Lane) {
  return pieces.reduce((sum, { w }) => sum + w + gap, 0);
}

/** Everything made on the road, passing by on lit shelves. */
export class Showcase {
  private offsets = [0, 0, 0];
  private pace = [1, 1, 1];
  private last = 0;
  private spells: Spell[] = [];
  private spelledAt = 0;
  private turn = 0;
  private sent = 0;
  private waveAt = -1e6;

  /** As many shelves as fit between the title bar and the edge or the panel. */
  private static lanes({ width, height }: View, stock: Stock): Lane[] {
    const isWide = width > 300;
    const top = isWide ? TITLE_BAR : Math.round(height * 0.17);
    const end = isWide ? height - 12 : Math.round(height * 0.535);
    // Words stand on the left of a wide screen, so shelves start in the dark
    // there; only the one between title and panel runs all the way.
    const half = isWide
      ? { dark: width * 0.37, lit: width * 0.49 }
      : { dark: -60, lit: -40 };
    const treasures = {
      ...half,
      gap: 14,
      pieces: stock.treasures,
      tall: 72,
      speed: -15,
      glow: "255, 190, 98",
    };
    const cast = {
      ...half,
      gap: 2,
      pieces: stock.cast,
      tall: 60,
      speed: 24,
      glow: "120, 214, 255",
    };
    const places = {
      ...half,
      gap: 12,
      pieces: stock.places,
      tall: 141,
      speed: -10,
      glow: "178, 132, 255",
    };
    let picked = [treasures, { ...cast, dark: -60, lit: -40 }, places];
    if (!isWide) {
      picked = [treasures, cast];
    } else if (end - top < 268) {
      picked = [cast, places];
    }
    const room =
      (end - top - picked.reduce((sum, { tall }) => sum + tall, 0)) /
      picked.length;
    let base = top;
    return picked.map((lane) => {
      base += lane.tall + room;
      return { ...lane, base: Math.round(base) };
    });
  }

  /** Draws the shelves and answers with the piece under the pointer. */
  public draw(stage: Stage, stock: Stock) {
    const { back, front, view, amount, time, still, sent } = stage;
    const past = Math.min(60, Math.max(0, time - this.last)) / 1000;
    this.last = time;
    if (sent !== this.sent) {
      this.sent = sent;
      this.waveAt = time;
    }
    const lanes = Showcase.lanes(view, stock);
    // The hall goes dark first; then the shelves roll in.
    Showcase.drawHall(back, view, lanes, clamp(amount * 2));
    const open = easeOut(clamp(amount * 2 - 1));
    if (open === 0) {
      return null;
    }
    if (!still && open === 1) {
      this.drawSpells(stage, lanes);
    }
    let found: (Piece & { x: number; y: number }) | null = null;
    for (const [index, lane] of lanes.entries()) {
      const total = lengthOf(lane);
      const side = Math.sign(lane.speed);
      const shift = Math.round((1 - open) * view.width * -side);
      const offset = this.offsets[index] ?? 0;
      Showcase.drawRail(front, view, lane, offset + shift, open);
      const { dark, lit } = lane;
      let isHeld = false;
      let at = (((offset % total) + total) % total) - total;
      for (let slot = 0; at < view.width; slot += 1) {
        const piece = lane.pieces.at(slot % lane.pieces.length);
        if (piece === undefined) {
          break;
        }
        const x = Math.round(at) + shift;
        at += piece.w + lane.gap;
        const share = clamp((x + piece.w / 2 - dark) / (lit - dark)) * open;
        if (x + piece.w < 0 || x > view.width || share === 0) {
          continue;
        }
        const isUnder =
          open === 1 && share > 0.5 && Showcase.isUnder(stage, piece, x, lane);
        if (isUnder) {
          isHeld = true;
          found = { ...piece, x, y: lane.base - piece.h - 8 };
        }
        this.drawPiece(stage, piece, x, lane, share, isUnder);
      }
      // A shelf waits while someone looks at it.
      const goal = isHeld ? 0 : 1;
      const pace = this.pace[index] ?? 1;
      this.pace[index] = pace + (goal - pace) * Math.min(1, past * 9);
      if (!still) {
        this.offsets[index] = offset + lane.speed * pace * past;
      }
    }
    return found;
  }

  private static isUnder(
    { hover }: Stage,
    { w, h }: Piece,
    x: number,
    { base }: Lane
  ) {
    return (
      hover !== null &&
      hover[0] >= x &&
      hover[0] < x + w + 4 &&
      hover[1] >= base - h - 6 &&
      hover[1] < base + 4
    );
  }

  private static drawHall(
    context: CanvasRenderingContext2D,
    { width, height }: View,
    lanes: Lane[],
    open: number
  ) {
    context.globalAlpha = open;
    context.fillStyle = "#14122e";
    context.fillRect(0, 0, width, height);
    for (const { base, tall, glow, dark, lit } of lanes) {
      // Clear ground, as in the app, only in the colours of the night.
      const top = base - tall - 4;
      context.fillStyle = "rgba(124, 112, 214, 0.075)";
      const from = Math.floor(Math.max(0, dark) / 12);
      for (let row = 0; row * 12 < tall + 4; row += 1) {
        for (let column = from; column * 12 < width; column += 1) {
          if ((row + column) % 2 === 0) {
            const high = Math.min(12, base - top - row * 12);
            context.fillRect(column * 12, top + row * 12, 12, high);
          }
        }
      }
      // Light climbs from the shelf.
      for (let step = 0; step < 5; step += 1) {
        const high = Math.round(tall * (0.16 + step * 0.17));
        const light = context.createLinearGradient(dark, 0, lit, 0);
        light.addColorStop(0, `rgba(${glow}, 0)`);
        light.addColorStop(1, `rgba(${glow}, 0.045)`);
        context.fillStyle = light;
        context.fillRect(0, base - high, width, high);
      }
    }
    context.globalAlpha = 1;
  }

  private static drawRail(
    context: CanvasRenderingContext2D,
    { width }: View,
    { base, dark, lit }: Lane,
    offset: number,
    open: number
  ) {
    let y = base;
    context.globalAlpha = open;
    for (const [colour, high] of RAIL) {
      const metal = context.createLinearGradient(dark, 0, lit, 0);
      metal.addColorStop(0, `${colour}00`);
      metal.addColorStop(1, colour);
      context.fillStyle = metal;
      context.fillRect(0, y, width, high);
      y += high;
    }
    // Studs ride along, so the shelf itself is seen to move.
    const first = ((Math.round(offset) % 72) + 72) % 72;
    for (let x = first - 72; x < width; x += 72) {
      context.globalAlpha = clamp((x - dark) / (lit - dark)) * open;
      context.fillStyle = "#5b2f14";
      context.fillRect(x - 3, base, 7, 6);
      context.fillStyle = "#fff0c0";
      context.fillRect(x - 1, base + 1, 3, 3);
      context.fillStyle = "#7fdcff";
      context.fillRect(x, base + 2, 1, 1);
    }
    context.globalAlpha = 1;
  }

  private drawPiece(
    { front, time, still }: Stage,
    { image, u, v, w, h, cell = 0, frames = 1 }: Piece,
    x: number,
    { base, glow }: Lane,
    share: number,
    isHeld: boolean
  ) {
    const wave = (time - this.waveAt - x * 1.3) / 460;
    const hop =
      wave > 0 && wave < 1 && !still ? Math.sin(wave * Math.PI) * 18 : 0;
    const lift = Math.round(hop) + (isHeld ? 6 : 0);
    front.globalAlpha = share;
    front.fillStyle = "rgba(8, 6, 22, 0.5)";
    front.fillRect(x + 6, base - 1, w - 12, 2);
    if (isHeld || hop > 0) {
      for (const [radius, strength] of [
        [w * 0.62, 0.1],
        [w * 0.46, 0.14],
      ] as const) {
        front.fillStyle = `rgba(${glow}, ${strength})`;
        disc(front, x + w / 2, base - h / 2 - lift, radius);
      }
    }
    const frame = still ? 0 : Math.floor(time / 110 + u) % frames;
    front.drawImage(image, u + frame * cell, v, w, h, x, base - h - lift, w, h);
    front.globalAlpha = 1;
  }

  /** The four spells go off behind the shelves, one after another. */
  private drawSpells({ front, view, time, vfx }: Stage, lanes: Lane[]) {
    if (time - this.spelledAt > 1900) {
      this.spelledAt = time;
      this.turn += 1;
      const start = Math.max(0, lanes[this.turn % lanes.length]?.lit ?? 0);
      const room = view.width - start;
      this.spells.push({
        lane: this.turn % lanes.length,
        x: start + room * (0.08 + ((this.turn * 0.37) % 0.84)),
        row: this.turn % 4,
        born: time,
      });
    }
    this.spells = this.spells.filter(
      ({ born }) => time - born < VFX.frames * VFX.time
    );
    for (const { lane, x, row, born } of this.spells) {
      drawCell(
        front,
        vfx,
        VFX.cell,
        Math.floor((time - born) / VFX.time),
        row,
        Math.round(x - VFX.cell / 2),
        (lanes[lane]?.base ?? 0) - VFX.foot
      );
    }
  }
}
