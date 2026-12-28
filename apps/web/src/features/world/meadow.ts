import type { View } from "./draw";
import type { Effects } from "./effects";
import type { Picture } from "./images";
import { Cover } from "./meadow-cover";
import type { Dweller } from "./meadow-dweller";
import { Front, SEAM } from "./meadow-front";
import { Guide } from "./meadow-guide";
import type { HamletData } from "./meadow-hamlet";
import { Pencil } from "./meadow-pencil";
import { dawn } from "./meadow-state";
import { Strip } from "./meadow-strip";
import { BLOCK, isMet, Veil } from "./meadow-veil";
import type { Box, Pane, Spot } from "./meadow-veil";
import { Walker } from "./meadow-walker";
import { Wave } from "./meadow-wave";
import type { Point, WorldData } from "./route";

type Context = CanvasRenderingContext2D;

/** Last map row the brush reaches; from there on the walk is ahead of it. */
const REACH = 760;
/** Half the width of the brush. */
const RADIUS = 34;
/** The same when the pencil paints by itself, so it leaves fewer holes. */
const WIDE = 42;
/** A click on the grass opens this much. */
const SPLASH = { reach: 88, pace: 380 };
/** Share of the window that has to be open before the rest follows. */
const ENOUGH = 0.65;
const RUSH = 620;
/** Milliseconds without a pointer until the pencil goes on by itself. */
const WAITS = { first: 1500, later: 4000 };
/** From this camera row on the pencil stays behind. */
const LEAVING = 250;
const TOP = 80;
/** Where it rests, beside the wizard. */
const HOME: Point = [410, 212];
const INKS = ["#ffffff", "#fff0a0", "#7fe0ff", "#2f9be0", "#ffd65a"];
/** Milliseconds the stone owl takes to land. */
const LANDING = 480;
const RIPPLE = { span: 420, reach: 64 };
/** A tree of the baked map behind the first words, with its shadow. */
const CLEARED = { base: 490, x: 24, shade: [28, 466, 124, 38] } as const;

export interface MeadowSheets {
  hamlet: Picture;
  folk: Picture;
  pencil: Picture;
  ground: Picture;
  terrain: Picture;
}

interface Visit {
  view: View;
  time: number;
  still: boolean;
  /** Row the painted map has reached. */
  front: number;
  pointer: Point | null;
  effects: Effects;
}

const middleOf = ({ x, y, width, height }: Box): Point => [
  x + width / 2,
  y + height / 2,
];

/**
 * The first screen: an empty meadow with one finished place under it. A
 * pencil opens it, led by the pointer or by itself, and it stays open.
 */
export class Meadow {
  private readonly sheets: MeadowSheets;
  private readonly veil: Veil;
  private readonly cover: Cover;
  private readonly front: Front;
  private readonly pencil = new Pencil(HOME);
  private readonly guide = new Guide();
  private readonly dwellers: Dweller[];
  /** Panes of what stands still, and of the baked pieces below the seam. */
  private readonly panes = new Map<Dweller, Pane>();
  private readonly pieces = new Map<number, { box: Box; pane: Pane }>();
  private waves: Wave[] = [];
  /** Pulls of the brush since the last frame. */
  private trail: Point[] = [];
  private from: Point | null = null;
  private ripples: { at: Point; since: number }[] = [];
  private movedAt = -Infinity;
  private startedAt: number | null = null;
  /** Camera row at the start, and when the walk left it. */
  private rest: number | null = null;
  private walkedAt = Infinity;
  private isDone = false;
  /** Opened in one go, for a page without motion. */
  private isWhole = false;
  private last = 0;

  public constructor(
    sheets: MeadowSheets,
    data: WorldData,
    { strips, walkers }: HamletData
  ) {
    this.sheets = sheets;
    this.veil = new Veil(data.width, REACH);
    const { hamlet: scene, ground, terrain } = sheets;
    this.cover = new Cover(
      this.veil,
      { scene, ground, terrain },
      data.width,
      REACH
    );
    this.front = new Front(this.veil);
    const standing = strips.map((strip) => new Strip(strip));
    for (const strip of standing) {
      this.panes.set(strip, this.veil.watch(strip.box));
    }
    this.dwellers = [
      ...standing,
      ...walkers.map((walker) => new Walker(walker)),
    ];
    for (const [index, { x, y, w, h, base }] of data.props.entries()) {
      if (base < REACH && !Meadow.isMine(x, base)) {
        // Grass grows a little over its foot.
        const box = { x: x - 8, y, width: w + 16, height: h + 8 };
        this.pieces.set(index, { box, pane: this.veil.watch(box) });
      }
    }
  }

  /** Pieces of the baked map the picture stands in for. */
  public static isMine(x: number, base: number) {
    return base <= SEAM || (base === CLEARED.base && x === CLEARED.x);
  }

  public static isOutside(view: View) {
    return view.y > REACH;
  }

  /** The brush goes over points of the map. */
  public touch(points: Point[]) {
    this.trail.push(...points);
  }

  /** The pointer has left; the next pull starts somewhere else. */
  public lift() {
    this.from = null;
  }

  private open(spots: Spot[], time: number | null) {
    const fresh = spots.filter((spot) => this.veil.open(spot));
    this.cover.open(fresh, time);
  }

  /**
   * One step of the whole scene. True in the frame it begins, when the wizard
   * raises his staff.
   */
  public step(visit: Visit) {
    const { view, time, still, front } = visit;
    const past = Math.min(60, Math.max(0, time - this.last));
    this.last = time;
    this.rest ??= view.y;
    this.walkedAt =
      view.y > this.rest + 6 ? Math.min(this.walkedAt, time) : Infinity;
    if (still) {
      if (!this.isWhole) {
        this.isWhole = true;
        this.isDone = true;
        this.open(Front.picture(this.veil, SEAM), null);
      }
      return false;
    }
    if (Meadow.isOutside(view)) {
      this.open(this.front.pass(front), null);
      this.trail = [];
      this.from = null;
      return false;
    }
    this.open(this.front.pass(front), time);
    if (!dawn.state && this.startedAt === null) {
      this.trail = [];
      return false;
    }
    const isFirst = this.startedAt === null;
    this.startedAt ??= time;
    this.lead(visit, past);
    this.flow(visit);
    for (const dweller of this.dwellers) {
      dweller.step(past, time);
    }
    return isFirst;
  }

  /** The pencil follows the pointer, goes its own way, or rests. */
  private lead(visit: Visit, past: number) {
    const { time, view, pointer } = visit;
    const { pencil, trail } = this;
    this.trail = [];
    if (view.y > LEAVING) {
      this.from = null;
      pencil.isDrawing = false;
      pencil.follow(HOME, past, 160);
      return;
    }
    if (trail.length > 0) {
      this.movedAt = time;
      this.guide.rest();
      for (const to of trail) {
        this.stroke(this.from ?? to, to, RADIUS, visit);
        this.from = to;
      }
    }
    const isLed = this.movedAt > -Infinity;
    const since = isLed ? this.movedAt : (this.startedAt ?? time);
    const isResting = time - since > (isLed ? WAITS.later : WAITS.first);
    const target = pointer ?? this.from;
    if (isLed && !isResting && target) {
      pencil.isDrawing = time - this.movedAt < 160;
      pencil.follow(target, past, 34);
      return;
    }
    if (isResting && !this.isDone && view.y < TOP) {
      const next = this.guide.step(this.veil, view, pencil.tip, past);
      pencil.isDrawing = true;
      this.stroke(pencil.tip, next, WIDE, visit);
      pencil.follow(next, past, 0.001);
      return;
    }
    pencil.isDrawing = false;
    const [x, y] = HOME;
    const bob: Point = [Math.sin(time / 900) * 5, Math.sin(time / 520) * 4];
    pencil.follow([x + bob[0], y + bob[1]], past, 260);
  }

  private stroke(
    from: Point,
    to: Point,
    radius: number,
    { time, effects }: Visit
  ) {
    const fresh = this.veil.stroke(from, to, radius);
    this.cover.open(fresh, time);
    Meadow.spark(fresh, time, effects, 3);
  }

  /** Ink flies off some of the blocks that have just opened. */
  private static spark(
    spots: Spot[],
    time: number,
    effects: Effects,
    most: number
  ) {
    const count = Math.min(most, Math.ceil(spots.length / 7));
    for (let index = 0; index < count; index += 1) {
      const place = Math.floor((index / count) * spots.length);
      const [column, row] = spots[place] ?? [0, 0];
      effects.burst(column * BLOCK + 4, row * BLOCK + 4, time, {
        count: 2,
        colours: INKS.slice(index % 3),
        speed: 46,
        lift: 26,
        pull: 170,
        life: 520,
        spread: [4, 4],
      });
    }
  }

  /** Waves run on, and the last one starts once enough is open. */
  private flow(visit: Visit) {
    const { time, view, effects } = visit;
    if (!this.isDone && view.y < TOP && this.veil.share(view) >= ENOUGH) {
      this.finish(visit);
    }
    for (const wave of this.waves) {
      const spots = wave.step(time);
      this.open(spots, time);
      Meadow.spark(spots, time, effects, 5);
    }
    this.waves = this.waves.filter(({ isOver }) => !isOver);
    this.ripples = this.ripples.filter(
      ({ since }) => time - since < RIPPLE.span
    );
  }

  /** The rest opens from the pencil outwards, and everybody is glad. */
  private finish({ time, view, effects }: Visit) {
    const { tip } = this.pencil;
    this.isDone = true;
    const bottom = Math.max(SEAM, view.y + view.height);
    const dues = this.veil
      .around(tip, 1200)
      .filter(({ spot }) => Front.isWithin(spot, bottom));
    if (dues.length === 0) {
      return;
    }
    this.waves.push(new Wave(dues, time, RUSH));
    for (const reach of [46, 90, 150]) {
      effects.ring(...tip, time, "#fff8d8", reach);
    }
    for (const dweller of this.dwellers) {
      const [x, y] = middleOf(dweller.box);
      const away = Math.hypot(x - tip[0], y - tip[1]);
      dweller.react(time + 160 + (away / RUSH) * 1000);
    }
  }

  /** A click on the meadow; false when it belongs to somebody else. */
  public poke(
    x: number,
    y: number,
    view: View,
    time: number,
    effects: Effects
  ) {
    const isGone = view.y > LEAVING || y > REACH;
    if (this.startedAt === null || isGone) {
      return false;
    }
    const isOpen = this.veil.isOpenAt(x, y);
    // Below the picture, and on the way down it, a click is a spell again.
    if (isOpen && (y > 420 || view.y > 150)) {
      return false;
    }
    const hit = isOpen
      ? this.dwellers
          .toSorted((one, other) => other.base - one.base)
          .find((dweller) => dweller.isLively && dweller.covers(x, y))
      : undefined;
    if (hit) {
      hit.react(time);
    } else {
      this.waves.push(
        new Wave(this.veil.around([x, y], SPLASH.reach), time, SPLASH.pace)
      );
      this.ripples.push({ at: [x, y], since: time });
      effects.ring(x, y, time, "#fff8d8", isOpen ? 40 : SPLASH.reach);
    }
    effects.burst(x, y, time, {
      count: isOpen ? 16 : 30,
      colours: INKS,
      speed: isOpen ? 52 : 96,
      lift: 40,
      pull: 190,
      life: 700,
      spread: [6, 4],
    });
    return true;
  }

  /** The first screen, before the first step of the walk. */
  public get isAtRest() {
    return this.walkedAt === Infinity;
  }

  /**
   * How far the stone owl has landed. Only its ear would show on the first
   * screen, so it waits for the first step of the walk.
   */
  public landing(time: number, still: boolean) {
    if (still) {
      return this.isAtRest ? 0 : 1;
    }
    return Math.min(1, Math.max(0, time - this.walkedAt) / LANDING);
  }

  /** Whether the brush has met a baked piece below the picture. */
  public hasMet(index: number) {
    const piece = this.pieces.get(index);
    return piece !== undefined && isMet(piece.pane);
  }

  /** Draws a met piece as far as it is open; the walk opens all of it. */
  public drawPiece(
    index: number,
    context: Context,
    view: View,
    isPassed: boolean,
    paint: (target: Context, view: View) => void
  ) {
    const piece = this.pieces.get(index);
    if (!piece || piece.pane.closed === 0) {
      paint(context, view);
      return;
    }
    if (isPassed) {
      this.open(this.veil.closedIn(piece.box), this.last);
    }
    this.cover.through(context, view, piece.box, paint);
  }

  /** What the brush opened below the picture; grass grows over it. */
  public drawBelow(context: Context, { view }: Visit) {
    const [x, y, w, h] = CLEARED.shade;
    if (view.y > REACH) {
      return;
    }
    this.cover.draw(context, view, SEAM, REACH);
    const { ground } = this.sheets;
    context.drawImage(ground, x, y, w, h, x - view.x, y - view.y, w, h);
  }

  /** The painted picture as far as it is open. */
  public drawPicture(context: Context, { view, time, still }: Visit) {
    if (view.y > REACH) {
      return;
    }
    this.cover.draw(context, view, 0, SEAM);
    if (still) {
      return;
    }
    for (const { at, since } of this.ripples) {
      const age = (time - since) / RIPPLE.span;
      const radius = 8 + age * RIPPLE.reach;
      this.cover.ripple(context, view, at, radius);
    }
    this.cover.drawRim(context, view, time);
  }

  private drawDweller(dweller: Dweller, context: Context, view: View) {
    const { box } = dweller;
    const { folk } = this.sheets;
    const pane = this.panes.get(dweller) ?? this.veil.look(box);
    if (pane.closed === 0) {
      dweller.draw(context, folk, view);
    } else if (isMet(pane)) {
      this.cover.through(context, view, box, (target, inner) => {
        dweller.draw(target, folk, inner);
      });
    }
  }

  public actors({ view, time, still }: Visit) {
    if (view.y > REACH) {
      return [];
    }
    const actors = this.dwellers
      .filter(
        ({ box }) =>
          box.y < view.y + view.height &&
          box.y + box.height > view.y &&
          box.x < view.x + view.width &&
          box.x + box.width > view.x
      )
      .map((dweller) => ({
        base: dweller.base,
        draw: (context: Context) => {
          this.drawDweller(dweller, context, view);
        },
      }));
    if (this.startedAt === null && !still) {
      return actors;
    }
    return [
      ...actors,
      {
        base: Infinity,
        draw: (context: Context) => {
          this.pencil.draw(context, this.sheets.pencil, view, still ? 0 : time);
        },
      },
    ];
  }
}
