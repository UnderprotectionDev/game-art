import type { View } from "./draw";
import { loadImage } from "./images";
import type { Picture } from "./images";

type Context = CanvasRenderingContext2D;
type Point = [x: number, y: number];

/** Rows of `digits.webp`. */
export type Tone = "plain" | "gold" | "leaf";
const TONES: Tone[] = ["plain", "gold", "leaf"];

interface Label {
  x: number;
  y: number;
  born: number;
  text: string;
  tone: Tone;
}
interface Arc {
  from: Point;
  to: Point;
  born: number;
}
interface Mote {
  from: Point;
  born: number;
  span: number;
  bend: number;
}

/** Cell of `digits.webp`; the outlines of two neighbours overlap. */
const DIGIT = { w: 10, h: 12, step: 8 };
const LABEL_LIFE = 1000;
const ARC_LIFE = 340;
/** Cell of `levelup.webp`, with the feet in the middle of its ground line. */
const RISE = { w: 96, h: 128, foot: 112, frames: 12, span: 85 };
/** Where a number goes when the air over its target is taken. */
const PLACES = [
  [0, 0],
  [34, -6],
  [-34, -6],
  [0, -16],
  [34, -22],
  [-34, -22],
  [0, -32],
] as const;
/** Height of a number over its target, in steps of 60 ms. */
const HOP = [0, 9, 16, 21, 24, 25, 24, 22, 21, 21];

/** What a hit leaves in the air: numbers, sparks that jump, mana, a level. */
export class Strikes {
  private labels: Label[] = [];
  private arcs: Arc[] = [];
  private motes: Mote[] = [];
  private waiting: { at: number; act: (time: number) => void }[] = [];
  private roseAt = -Infinity;
  private digits: Picture | null = null;
  private light: Picture | null = null;

  public load() {
    const fetchArt = async () => {
      this.digits = await loadImage("digits");
      this.light = await loadImage("levelup");
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- Hits stay without numbers.
    fetchArt().catch(() => null);
  }

  /** Does something once the clock of the map gets there. */
  public later(at: number, act: (time: number) => void) {
    this.waiting.push({ at, act });
  }

  public number(x: number, y: number, time: number, text: string, tone: Tone) {
    // A number that would cover another one takes the next free place.
    const [asideX, asideY] =
      PLACES.find(([dx, dy]) =>
        this.labels.every(
          (label) =>
            time - label.born > 700 ||
            Math.abs(label.x - x - dx) > 30 ||
            Math.abs(label.y - y - dy) > 13
        )
      ) ?? PLACES[0];
    this.labels.push({ x: x + asideX, y: y + asideY, born: time, text, tone });
  }

  public arc(from: Point, to: Point, time: number) {
    this.arcs.push({ from, to, born: time });
  }

  /** Drops of mana on their way back to the staff. */
  public drain(from: Point, time: number, count: number) {
    for (let index = 0; index < count; index += 1) {
      this.motes.push({
        from: [
          from[0] + (Math.random() - 0.5) * 34,
          from[1] - Math.random() * 40,
        ],
        born: time + index * 46,
        span: 620 + Math.random() * 220,
        bend: (Math.random() - 0.5) * 70,
      });
    }
  }

  public rise(time: number) {
    this.roseAt = time;
  }

  public draw(context: Context, view: View, time: number, wizard: Point) {
    const due = this.waiting.filter(({ at }) => at <= time);
    this.waiting = this.waiting.filter(({ at }) => at > time);
    for (const { act } of due) {
      act(time);
    }
    this.drawArcs(context, view, time);
    this.drawMotes(context, view, time, [wizard[0] - 20, wizard[1] - 66]);
    this.drawRise(context, view, time, wizard);
    this.drawLabels(context, view, time);
  }

  private drawLabels(context: Context, view: View, time: number) {
    this.labels = this.labels.filter(({ born }) => time - born < LABEL_LIFE);
    if (!this.digits) {
      return;
    }
    for (const { x, y, born, text, tone } of this.labels) {
      const age = time - born;
      // It leaves by blinking; the art knows no half-transparent pixel.
      if (age < 0 || (age > 780 && Math.floor(age / 55) % 2 === 0)) {
        continue;
      }
      const hop = HOP[Math.min(HOP.length - 1, Math.floor(age / 60))] ?? 0;
      const left = Math.round(x - view.x - (text.length * DIGIT.step + 2) / 2);
      const top = Math.round(y - view.y - hop);
      for (const [index, letter] of text.split("").entries()) {
        const cell = letter === "!" ? 10 : Number(letter);
        context.drawImage(
          this.digits,
          cell * DIGIT.w,
          TONES.indexOf(tone) * DIGIT.h,
          DIGIT.w,
          DIGIT.h,
          left + index * DIGIT.step,
          top,
          DIGIT.w,
          DIGIT.h
        );
      }
    }
  }

  private drawArcs(context: Context, view: View, time: number) {
    this.arcs = this.arcs.filter(({ born }) => time - born < ARC_LIFE);
    for (const { from, to, born } of this.arcs) {
      if (time < born) {
        continue;
      }
      const step = Math.floor((time - born) / 55);
      const count = Math.max(4, Math.round(Math.abs(to[0] - from[0]) / 9));
      const points = Array.from({ length: count + 1 }, (_, index): Point => {
        const t = index / count;
        const shake =
          index === 0 || index === count
            ? 0
            : Math.sin(index * 91.7 + step * 47.3) * 9;
        return [
          Math.round(from[0] + (to[0] - from[0]) * t - view.x),
          Math.round(
            from[1] +
              (to[1] - from[1]) * t -
              Math.sin(t * Math.PI) * 34 +
              shake -
              view.y
          ),
        ];
      });
      for (const [colour, wide] of [
        ["#1b1230", 6],
        ["#f0a63c", 4],
        ["#fff9e0", 2],
      ] as const) {
        context.fillStyle = colour;
        for (const [index, [x, y]] of points.entries()) {
          const [nextX, nextY] = points[index + 1] ?? [x, y];
          const long = Math.max(Math.abs(nextX - x), Math.abs(nextY - y), 1);
          for (let dot = 0; dot <= long; dot += 1) {
            context.fillRect(
              Math.round(x + ((nextX - x) * dot) / long) - wide / 2,
              Math.round(y + ((nextY - y) * dot) / long) - wide / 2,
              wide,
              wide
            );
          }
        }
      }
    }
  }

  private drawMotes(context: Context, view: View, time: number, staff: Point) {
    this.motes = this.motes.filter(({ born, span }) => time - born < span);
    for (const { from, born, span, bend } of this.motes) {
      const t = (time - born) / span;
      if (t < 0) {
        continue;
      }
      const eased = t * t;
      const x = from[0] + (staff[0] - from[0]) * eased;
      const y =
        from[1] + (staff[1] - from[1]) * eased + Math.sin(t * Math.PI) * bend;
      const left = Math.round(x - view.x);
      const top = Math.round(y - view.y);
      context.fillStyle = "#1c3796";
      context.fillRect(left - 2, top - 1, 5, 3);
      context.fillRect(left - 1, top - 2, 3, 5);
      context.fillStyle = "#4fc0ff";
      context.fillRect(left - 1, top - 1, 3, 3);
      context.fillStyle = "#e8fbff";
      context.fillRect(left - 1, top - 1, 1, 1);
    }
  }

  private drawRise(context: Context, view: View, time: number, [x, y]: Point) {
    const frame = Math.floor((time - this.roseAt) / RISE.span);
    if (!this.light || frame < 0 || frame >= RISE.frames) {
      return;
    }
    context.drawImage(
      this.light,
      frame * RISE.w,
      0,
      RISE.w,
      RISE.h,
      Math.round(x - view.x - RISE.w / 2),
      Math.round(y - view.y - RISE.foot),
      RISE.w,
      RISE.h
    );
  }
}
