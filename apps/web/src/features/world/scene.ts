import {
  drawAir,
  drawButterflies,
  drawClouds,
  drawSmoke,
  drawWater,
  findWater,
} from "./ambient";
import { currentLook } from "./choices";
import type { Cut, Look, OnShow, Play, Shown, SlotState } from "./choices";
import { brewColours, owlColours, paletteColours, tintColours } from "./colour";
import type { PaletteId } from "./colour";
import { DIPS, INKS } from "./dips";
import { CELL, disc, drawCell, noise, outline } from "./draw";
import type { Land, View } from "./draw";
import { Effects } from "./effects";
import { fringed, loadImage, repaint, repaintInBands } from "./images";
import type { Picture, Rows } from "./images";
import { brush, Lake, land as painted } from "./land";
import type { Point, Route, WorldData } from "./route";
import { Showcase } from "./showcase";
import {
  drawLeaves,
  drawPlant,
  drawSkirt,
  Grass,
  isPlant,
  leavesOf,
} from "./wind";
import type { Skirt, Tree } from "./wind";

/** Everything the scroll timeline drives. */
export interface Walk {
  distance: number;
  /** World row up to which the map is drawn. */
  front: number;
  /** Where the wizard stands across the screen, 0–1. */
  focus: number;
  /** 0 day, 1 night. */
  dusk: number;
  /** 0 empty perches, 1 owl approved and on the road. */
  hatch: number;
  /** Steps through the palettes, then back to the drawn colours. */
  ink: number;
  /** 1 while the owl sits on the lens. */
  lens: number;
  /** Steps through the cauldrons, then back to the drawn brown. */
  dye: number;
  /** 1 while the spoken edit is on the bag. */
  wish: number;
  /** 1 while the owl hovers over the cauldrons. */
  brew: number;
  /** 1 while the court plays the picked clip. */
  flight: number;
  batch: number;
  /** Progress of the four kilns. */
  kilns: number;
  /** Views of the wizard that stand around the sundial. */
  dial: number;
  /** 1 while the wizard practises on the targets. */
  duel: number;
  /** 1 once the interface kit is on screen. */
  kit: number;
  /** 1 while a spell burns on the two grounds. */
  glare: number;
  /** 0 map, 1 the shelves with everything on them. */
  sheet: number;
}

export interface SceneImages {
  ground: Picture;
  terrain: Picture;
  props: Picture;
  hero: Picture;
  spell: Picture;
  owls: Picture;
  familiars: Picture;
  people: Picture;
  vfx: Picture;
  runes: Picture;
  blades: Picture;
  growth: Picture;
}

/** The lane in one palette: its rows of the map, and its grass. */
interface Lane {
  ground: Picture;
  terrain: Picture;
  blades: Picture;
}

/** A spell effect that plays once. */
interface Bloom {
  x: number;
  y: number;
  born: number;
  row: number;
  isRaw: boolean;
}

interface Actor {
  base: number;
  draw: (context: CanvasRenderingContext2D) => void;
}

const NIGHT = "22, 20, 68";
/** Frames in `hero.webp` leave room for the raised staff. */
const HERO = 80;
const SPELL = 112;
const BIRD = 64;
/** Row of `owls.webp` with the parcel; every owl has a rest and a fly row. */
const CARRY = 8;
const CAST_FRAME = 70;
interface Touch {
  column: number;
  row: number;
  since: number;
  until: number;
}
/** Where the owl is, and which cell shows it. */
interface Perch {
  x: number;
  y: number;
  base: number;
  row: number;
  frame: number;
}

const BEAMS = [
  "255, 206, 92",
  "120, 176, 255",
  "196, 122, 240",
  "84, 224, 196",
];
/** Cell of `vfx.webp`: one row per spell, standing on its own ground point. */
export const VFX = 144;
export const VFX_FRAMES = 10;
const VFX_FOOT = 112;
const BLOOM_FRAME = 72;
const RUNE = { width: 176, height: 88 };
/** Light each spell throws on the ground. */
const FLASH = [
  "255, 206, 92",
  "120, 224, 255",
  "190, 130, 255",
  "255, 138, 60",
];
const SPELL_COLOURS = [
  ["#fff0a0", "#ffbe3e", "#f0861c"],
  ["#ffffff", "#aef2ff", "#3ccbea"],
  ["#ffffff", "#dcc8ff", "#a77be0"],
  ["#fff0a0", "#ff8a3c", "#d9481a"],
];
/** Hues of the four hatchlings; the first keeps the drawn blue. */
export const HATCHLINGS = [null, 352, 128, 44];
/** Row of the dragonet in `familiars.webp`. */
const DRAGONET = 5;
/** Views in `hero.webp`, clockwise from the south; the sixth looks north-west. */
export const VIEWS = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];
export const REJECTED = 5;
/** The round glass of the scrying ball, inside its cut-out. */
const GLASS = { x: 44, y: 30, radius: 26 };
/** Middle of the arena, half snow and half stone. */
const ARENA: Point = [244, 4630];
/** Plinth in front of the library. */
const PLINTH: Point = [472, 5070];
/** World pixels per millisecond that a new palette travels. */
const WAVE = 0.5;
/** Rows around the lane in which its colours mix with the neighbours. */
const SEAM = 60;
const DYE_TIME = 460;
const DUST = ["#e0b070", "#c48a4c", "#f0d0a0"];
const MAGIC = ["#fff0a0", "#ffbe3e", "#f0861c"];

export const FAMILIARS = [
  "Moon moth",
  "Star cat",
  "Crowned toad",
  "Salamander",
  "Lilac fox",
  "Dragonet",
  "Spell book",
];
const limit = (value: number, max: number) =>
  Math.min(Math.max(0, max), Math.max(0, value));
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;
function settle(t: number) {
  const back = 1.4;
  return 1 + (back + 1) * (t - 1) ** 3 + back * (t - 1) ** 2;
}

/** Row in `hero.webp` for a downhill heading. */
function walkRow(heading: number) {
  const eighth = Math.round(heading / (Math.PI / 4));
  const rows: Record<number, number> = { 0: 3, 1: 1, 2: 0, 3: 2, 4: 4 };
  return rows[eighth] ?? 0;
}

/** State of each slot, from the scroll and the retry clock. */
function slotStates(progress: number, isRetried: boolean, refire: number) {
  return [0, 1, 2, 3].map((index): SlotState => {
    if (progress < 0.06 + index * 0.05) {
      return "Waiting";
    }
    if (index < 3) {
      return progress < 0.36 + index * 0.05 ? "Running" : "Verified";
    }
    if (progress < 0.5) {
      return "Running";
    }
    if (!isRetried) {
      return "Failed";
    }
    return refire < 1 ? "Running" : "Verified";
  });
}

export class Scene {
  private readonly data: WorldData;
  private readonly images: SceneImages;
  private readonly route: Route;
  private readonly inked = new Map<PaletteId, Picture>();
  private readonly lanes = new Map<PaletteId, Lane>();
  private readonly laneRows: Rows;
  private readonly grass: Grass;
  private readonly trees: Tree[] = [];
  private readonly skirts: Skirt[][] = [];
  private readonly dyed = new Map<string, Picture>();
  private readonly brewed = new Map<number, Picture>();
  private last = 0;
  private movedAt = -1000;
  private uphill = false;
  private readonly showcase = new Showcase();
  private readonly lake = new Lake();
  private shapes: Picture | null = null;
  /** Cells the pointer uncovered, with the time it did. */
  private readonly touched = new Map<string, Touch>();
  private raised = 0;
  private raisedAt = 0;
  private readonly effects = new Effects();
  private water: Point[] = [];
  private readonly chimneys: Point[] = [];
  private readonly kinds = new Map<string, Cut & { x: number; y: number }>();
  /** The look on screen, and the one it replaces. */
  private look: Look = currentLook();
  private before: Look = this.look;
  private inkedAt = -Infinity;
  private dyedAt = -Infinity;
  private readonly landed = new Set<number>();
  private readonly risen = new Set<number>();
  private struckAt = -Infinity;
  private castAt = -Infinity;
  private stride = 0;
  private wizardBox: Point = [0, 0];
  /** The owl trails its target, so it leans into every turn. */
  private bird: Point | null = null;
  private birdAt = 0;
  private isLeft = false;
  /** Turns of the practice flight, and the frame it has reached. */
  private turns = 0;
  private beat = 0;
  private hover: Point | null = null;
  /** Read by the panels after every frame. */
  public readonly shown: Shown = {
    frame: 0,
    arrived: 0,
    slots: ["Waiting", "Waiting", "Waiting", "Waiting"],
    zone: "meadow",
    piece: null,
  };
  private blooms: Bloom[] = [];
  private bloomedAt = 0;
  private lastSpell = 0;
  private raw: Picture | null = null;
  private calledUntil = 0;
  private shownKey = "";
  private shownAt = 0;
  private castNext = 0;
  private refire = 0;
  private refiredAt = 0;
  private readonly hatchlings = new Map<number, Picture>();
  /** Distance at which the owl is approved. */
  public joinAt = 0;

  public constructor(data: WorldData, images: SceneImages, route: Route) {
    this.data = data;
    this.images = images;
    this.route = route;
    this.grass = new Grass(images.growth);
    const lane = data.regions.findIndex(({ id }) => id === "lane");
    const top = (data.regions[lane]?.top ?? 0) - SEAM;
    const end = (data.regions[lane + 1]?.top ?? data.height) + SEAM;
    this.laneRows = { top, height: end - top };
    for (const skirt of data.skirts) {
      (this.skirts[skirt[0]] ??= []).push(skirt);
    }
    for (const prop of data.props) {
      const leaves = leavesOf(prop.kind, this.region(prop.base).id);
      if (leaves) {
        this.trees.push({ ...prop, leaves });
      }
    }
    for (const { kind, u, v, w, h, x, y } of data.props) {
      // The map edge cuts some pieces, so the largest one stands for its kind.
      const known = this.kinds.get(kind);
      if (!known || known.w * known.h < w * h) {
        this.kinds.set(kind, { u, v, w, h, x, y });
      }
    }
    for (const { kind, ...cut } of data.spare) {
      this.kinds.set(kind, { ...cut, x: 0, y: 0 });
    }
    for (const [kind, dx, dy] of [
      ["ink-shop", 84, 6],
      ["ink-shop-2", 46, 6],
      ["academy-tower", 27, 36],
      ["academy", 92, 62],
      ["library", 48, 20],
      ["foundry", 48, 8],
    ] as const) {
      const place = this.kinds.get(kind);
      if (place) {
        this.chimneys.push([place.x + dx, place.y + dy]);
      }
    }
  }

  public get cuts(): Record<string, Cut> {
    return Object.fromEntries(this.kinds);
  }

  /**
   * Finds the water, then paints every palette and feather ahead of time.
   * @yields {void} After every band, so the caller can wait for a free frame.
   */
  public *prepare() {
    this.showcase.load();
    const loadLand = async () => {
      this.shapes = await loadImage("land");
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The lake stays open.
    loadLand().catch(() => null);
    this.water = findWater(this.images.terrain);
    yield;
    for (const palette of INKS) {
      if (palette && !this.inked.has(palette)) {
        const colours = paletteColours(palette);
        this.inked.set(
          palette,
          yield* repaintInBands(this.images.props, colours)
        );
        yield* this.paintLane(palette);
      }
    }
    for (const feather of DIPS) {
      this.owls({ ...this.look, feather });
      yield;
    }
  }

  private props(palette: PaletteId | null) {
    if (palette === null) {
      return this.images.props;
    }
    const known = this.inked.get(palette);
    if (known) {
      return known;
    }
    const next = repaint(this.images.props, paletteColours(palette));
    this.inked.set(palette, next);
    return next;
  }

  /**
   * Paints the ground of the lane. Its seams with the next regions are ragged,
   * so only colours that the middle of the lane holds change.
   * @yields {void} After every band.
   */
  private *paintLane(palette: PaletteId) {
    const { ground, terrain, blades } = this.images;
    const colours = paletteColours(palette, true);
    const { top, height } = this.laneRows;
    const middle = { top: top + SEAM * 2, height: height - SEAM * 4 };
    const seen = new Set<number>();
    const collect = (r: number, g: number, b: number) => {
      seen.add(r * 65_536 + g * 256 + b);
      return [r, g, b];
    };
    yield* repaintInBands(ground, collect, middle);
    yield* repaintInBands(terrain, collect, middle);
    const recolour = (r: number, g: number, b: number) =>
      seen.has(r * 65_536 + g * 256 + b) ? colours(r, g, b) : [r, g, b];
    const lane = {
      ground: yield* repaintInBands(ground, recolour, this.laneRows),
      terrain: yield* repaintInBands(terrain, recolour, this.laneRows),
      blades: repaint(blades, recolour),
    };
    this.lanes.set(palette, lane);
    return lane;
  }

  private lane(palette: PaletteId): Lane {
    const known = this.lanes.get(palette);
    if (known) {
      return known;
    }
    const steps = this.paintLane(palette);
    let step = steps.next();
    while (step.done !== true) {
      step = steps.next();
    }
    return step.value;
  }

  /** Whether a new palette has already run down the lane to a place. */
  private isInked(x: number, y: number, time: number) {
    const [wellX, wellY] = this.well();
    return Math.hypot(x - wellX, y - wellY) < (time - this.inkedAt) * WAVE;
  }

  /** The ground of the lane in its palette, over the ground as drawn. */
  private drawLane(
    context: CanvasRenderingContext2D,
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { top, height } = this.laneRows;
    if (view.y > top + height || view.y + view.height < top) {
      return;
    }
    const radius = (time - this.inkedAt) * WAVE;
    const isDone = radius > height * 1.2;
    const paint = (palette: PaletteId | null) => {
      if (palette === null) {
        Scene.drawGround(context, this.images, walk, view, still);
        return;
      }
      Scene.drawGround(context, this.lane(palette), walk, view, still, top);
    };
    if (isDone) {
      if (this.look.palette !== null) {
        paint(this.look.palette);
      }
      return;
    }
    if (this.before.palette !== null) {
      paint(this.before.palette);
    }
    const [wellX, wellY] = this.well();
    context.save();
    context.beginPath();
    for (let row = -Math.floor(radius); row < radius; row += 4) {
      const half = Math.round(Math.sqrt(radius ** 2 - row ** 2) / 4) * 4;
      context.rect(
        Math.round(wellX - view.x) - half,
        Math.round(wellY - view.y) + row,
        half * 2,
        4
      );
    }
    context.clip();
    paint(this.look.palette);
    context.restore();
  }

  /** The land the visitor painted, with a splash where it changes. */
  private drawLand(
    context: CanvasRenderingContext2D,
    view: View,
    time: number,
    still: boolean
  ) {
    if (!this.shapes) {
      return;
    }
    const { shapes, lake } = this;
    const changed = lake.draw(
      context,
      shapes,
      view,
      painted.state,
      time,
      still
    );
    for (const [x, y] of still ? [] : changed.slice(0, 12)) {
      this.effects.burst(x, y, time, {
        count: 12,
        colours: ["#ffffff", "#a8e4f0", "#4fb0c2"],
        speed: 46,
        lift: 46,
        life: 620,
        spread: [12, 8],
      });
    }
    if (brush.state) {
      Lake.drawBrush(context, shapes, view, brush.state);
    }
  }

  private drawGrass(
    context: CanvasRenderingContext2D,
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const sheetAt = (x: number, y: number) => this.bladesAt(x, y, time);
    this.grass.draw(context, sheetAt, view, walk.front, time, still);
  }

  /** The grass sheet for a place: the lane grows in its palette. */
  private bladesAt(x: number, y: number, time: number) {
    const { top, height } = this.laneRows;
    if (y < top || y > top + height) {
      return this.images.blades;
    }
    const { palette } = this.isInked(x, y, time) ? this.look : this.before;
    return palette === null ? this.images.blades : this.lane(palette).blades;
  }

  private owls({ owl, feather, bag }: Pick<Look, "owl" | "feather" | "bag">) {
    if (feather === null && bag === null) {
      return this.images.owls;
    }
    const key = `${owl}/${feather}/${bag}`;
    const known = this.dyed.get(key);
    if (known) {
      return known;
    }
    const next = repaint(this.images.owls, owlColours(owl, feather, bag));
    this.dyed.set(key, next);
    return next;
  }

  /** Top-left corner of the camera, in world pixels. */
  public camera(walk: Walk, width: number, height: number, rise: number): View {
    const { x, y } = this.route.at(walk.distance);
    return {
      width,
      height,
      x: limit(x - width * walk.focus, this.data.width - width),
      y: limit(y - height * rise, this.data.height - height),
    };
  }

  private region(y: number) {
    const { regions, height } = this.data;
    let index = 0;
    while (index < regions.length - 1 && (regions[index + 1]?.top ?? 0) <= y) {
      index += 1;
    }
    const top = regions[index]?.top ?? 0;
    const bottom = regions[index + 1]?.top ?? height;
    return {
      id: regions[index]?.id ?? "meadow",
      depth: clamp(Math.min(y - top + 40, bottom - y) / 120),
    };
  }

  public draw(
    back: CanvasRenderingContext2D,
    front: CanvasRenderingContext2D,
    walk: Walk,
    look: Look,
    play: Play,
    camera: View,
    time: number,
    still: boolean
  ) {
    const { x: roadX, y: roadY } = this.route.at(walk.distance);
    this.wizardBox = [roadX, roadY];
    this.follow(look, walk, time, still);
    this.fire(look, walk, time, still);
    const [shakeX, shakeY] = this.effects.offset(time);
    const view = { ...camera, x: camera.x + shakeX, y: camera.y + shakeY };
    const region = this.region(roadY);
    this.shown.zone = region.id;
    back.imageSmoothingEnabled = false;
    front.imageSmoothingEnabled = false;
    front.clearRect(0, 0, view.width, view.height);
    Scene.drawGround(back, this.images, walk, view, still);
    this.drawLane(back, walk, view, time, still);
    this.drawGrass(back, walk, view, time, still);
    this.drawRunes(back, view, time);
    if (!still) {
      drawWater(back, this.water, view, walk.front, time);
      this.drawTouched(back, front, this.images, walk, view, time);
    }
    this.drawLand(back, view, time, still);
    if (walk.sheet < 1) {
      this.drawStanding(front, walk, play, view, time, still);
    }
    if (!still && walk.sheet === 0) {
      drawLeaves(front, this.trees, view, walk.front, time);
      drawSmoke(front, this.chimneys, view, walk.front, time);
      drawClouds([back, front], view, time);
      if (region.id === "meadow" || region.id === "garden") {
        drawButterflies(front, view, walk.front, this.data.width, time);
      }
    }
    this.shown.piece = null;
    if (walk.sheet > 0) {
      const piece = this.showcase.draw({
        back,
        front,
        view,
        amount: walk.sheet,
        time,
        still,
        hover: this.hover,
        sent: play.sent,
      });
      this.shown.piece = piece;
    }
    this.drawNight(back, front, walk, view, time, still);
    if (!still) {
      const amount = region.depth * (1 - walk.sheet);
      drawAir(front, region.id, amount, view, time);
      this.effects.draw(front, view, time);
    }
    this.drawBlooms(back, front, walk, play, view, time, still);
  }

  /** Answers every change of the look with its own effect. */
  private follow(look: Look, walk: Walk, time: number, still: boolean) {
    const { look: now } = this;
    if (now.palette !== look.palette) {
      this.before = { ...this.before, palette: now.palette };
      this.inkedAt = still ? -Infinity : time;
      const [x, y] = this.well();
      if (!still) {
        this.effects.ring(x, y, time, "#ffbe3e", 150);
      }
    }
    if (now.feather !== look.feather || now.bag !== look.bag) {
      this.before = { ...this.before, feather: now.feather, bag: now.bag };
      this.dyedAt = still ? -Infinity : time;
      if (!still && walk.sheet === 0 && walk.hatch === 1) {
        const isPot = walk.brew > 0 && now.feather !== look.feather;
        this.splash(look, isPot, time);
      }
    }
    if (now.owl !== look.owl && walk.hatch === 1 && !still) {
      const [birdX, birdY] = this.bird ?? this.wizardBox;
      this.effects.burst(birdX, birdY - 20, time, {
        count: 30,
        colours: ["#ffffff", "#ffe9a8", "#c9b48a"],
        speed: 60,
        lift: 30,
        pull: 40,
        life: 1000,
      });
    }
    this.look = look;
  }

  /** Dye flies off the owl, or out of the pot it dips into. */
  private splash({ feather, bag }: Look, isPot: boolean, time: number) {
    const [x, y] = this.bird ?? this.wizardBox;
    const hue = (isPot ? feather : (bag ?? feather)) ?? 28;
    const colours = [`hsl(${hue} 70% 56%)`, `hsl(${hue} 90% 78%)`];
    this.effects.burst(x, y + (isPot ? 14 : -20), time, {
      count: 40,
      colours,
      speed: 70,
      lift: 80,
      pull: 320,
      life: 900,
      spread: [14, 3],
    });
    this.effects.ring(x, y - 16, time, colours[1] ?? "", 40);
  }

  /** The ink bottle over the shop door, where every palette starts. */
  private well(): Point {
    const shop = this.kinds.get("ink-shop");
    return shop ? [shop.x + 16, shop.y + 92] : [0, 0];
  }

  /** Sends a spell from the staff to a point on the map. */
  public cast(x: number, y: number, time: number, spell = 0) {
    const colours = SPELL_COLOURS[spell] ?? MAGIC;
    const [fromX, fromY] = this.wizardBox;
    const start: Point = [fromX - 20, fromY - 66];
    const span = Math.hypot(x - start[0], y - start[1]) * 2.4;
    this.castAt = time;
    // The bolt leaves on the bright frame of the staff.
    const born = time + CAST_FRAME * 4;
    this.effects.bolt({
      x: start[0],
      y: start[1],
      toX: x,
      toY: y,
      born,
      span: Math.min(620, Math.max(180, span)),
      colours,
      onHit: (at) => {
        this.effects.ring(x, y, at, colours[1] ?? "", 60);
        this.blooms.push({ x, y, born: at, row: spell, isRaw: false });
        this.effects.burst(x, y, at, {
          count: 26,
          colours,
          speed: 100,
          lift: 24,
        });
        const golem = this.kinds.get("golem");
        const isHit =
          golem !== undefined &&
          Math.abs(x - golem.x - golem.w / 2) < 40 &&
          Math.abs(y - golem.y - golem.h / 2) < 46;
        if (isHit) {
          this.struckAt = at;
          this.effects.shake(at, 110);
        }
      },
    });
  }

  /** The next target of the practice, one spell after the other. */
  public drill(time: number): { x: number; y: number; spell: number } | null {
    if (time < this.castNext) {
      return null;
    }
    this.castNext = time + 1700;
    const turn = Math.floor(time / 1700);
    const [x, y] = this.data.targets[turn % this.data.targets.length] ?? [0, 0];
    return { x, y, spell: turn % 4 };
  }

  /** Where a pressed skill goes: the arena, a target, or the open road. */
  public aim(walk: Walk, time: number): Point {
    this.castNext = time + 2600;
    if (walk.glare > 0) {
      return ARENA;
    }
    if (walk.duel > 0) {
      const turn = Math.floor(time / 700) % this.data.targets.length;
      return this.data.targets[turn] ?? ARENA;
    }
    const [x, y] = this.wizardBox;
    return [x + 86, y - 26];
  }

  /** The owl flies a lap around the wizard. */
  public call(time: number) {
    this.calledUntil = time + 5200;
  }

  /** Works out what the kilns hold, and lets a new result out with a puff. */
  private fire(look: Look, walk: Walk, time: number, still: boolean) {
    const past = Math.min(100, Math.max(0, time - this.refiredAt));
    this.refiredAt = time;
    const isBack = look.retried && walk.kilns >= 0.5;
    this.refire = isBack
      ? Math.min(1, this.refire + (still ? 1 : past / 1900))
      : 0;
    const next = slotStates(walk.kilns, look.retried, this.refire);
    for (const [index, state] of next.entries()) {
      const [x, y] = this.data.kilns[index] ?? [0, 0];
      const isNew = this.shown.slots[index] !== state;
      if (!isNew || still || walk.kilns === 1) {
        continue;
      }
      if (state === "Verified") {
        this.effects.ring(x, y + 6, time, "#ffbe3e", 34);
        this.effects.burst(x, y - 10, time, {
          count: 24,
          colours: MAGIC,
          speed: 70,
          lift: 40,
        });
      } else if (state === "Failed") {
        this.effects.burst(x, y - 34, time, {
          count: 34,
          colours: ["#5c5560", "#8a828c", "#2c262e"],
          speed: 40,
          lift: 50,
          pull: -30,
          life: 1500,
          size: 4,
          spread: [16, 10],
        });
        this.effects.shake(time, 120);
      }
    }
    this.shown.slots = next;
  }

  /** The circle a spell burns into the ground. */
  private drawRunes(
    context: CanvasRenderingContext2D,
    view: View,
    time: number
  ) {
    for (const { x, y, born, row } of this.blooms) {
      const age = (time - born) / (BLOOM_FRAME * VFX_FRAMES);
      if (age < 0) {
        continue;
      }
      const { width, height } = RUNE;
      context.globalAlpha = Math.min(1, age * 8, (1 - age) * 2.4);
      context.drawImage(
        this.images.runes,
        0,
        row * height,
        width,
        height,
        Math.round(x - view.x - width / 2),
        Math.round(y - view.y - height / 2),
        width,
        height
      );
      context.globalAlpha = 1;
    }
  }

  private drawBlooms(
    back: CanvasRenderingContext2D,
    front: CanvasRenderingContext2D,
    walk: Walk,
    play: Play,
    view: View,
    time: number,
    still: boolean
  ) {
    const [x, y] = ARENA;
    const row = play.spell;
    if (row !== this.lastSpell) {
      // A new pick goes off at once.
      this.lastSpell = row;
      this.bloomedAt = 0;
    }
    const isRaw = !play.isClean;
    if (walk.glare === 1 && still) {
      this.drawBloom(front, { x, y, born: 0, row, isRaw }, 4, view);
    } else if (walk.glare === 1 && time - this.bloomedAt > 1500) {
      this.bloomedAt = time;
      this.castAt = time;
      const born = time + CAST_FRAME * 4;
      this.blooms.push({ x, y, born, row, isRaw });
    }
    this.blooms = this.blooms.filter(
      ({ born }) => time - born < BLOOM_FRAME * VFX_FRAMES
    );
    for (const bloom of this.blooms) {
      const frame = Math.floor((time - bloom.born) / BLOOM_FRAME);
      if (frame < 0) {
        continue;
      }
      // The blast lights the stones around it, in steps like the art.
      const power =
        [0.3, 0.5, 1, 0.9, 0.7, 0.55, 0.36, 0.2, 0.1, 0][frame] ?? 0;
      for (const context of [back, front]) {
        context.globalCompositeOperation =
          context === back ? "lighter" : "source-atop";
        for (const [radius, strength] of [
          [96, 0.07],
          [66, 0.09],
          [38, 0.12],
        ] as const) {
          context.fillStyle = `rgba(${FLASH[bloom.row]}, ${strength * power})`;
          disc(context, bloom.x - view.x, bloom.y - view.y, radius);
        }
        context.globalCompositeOperation = "source-over";
      }
      this.drawBloom(front, bloom, frame, view);
    }
  }

  private drawBloom(
    context: CanvasRenderingContext2D,
    { x, y, row, isRaw }: Bloom,
    frame: number,
    view: View
  ) {
    if (isRaw) {
      this.raw ??= fringed(this.images.vfx);
    }
    context.drawImage(
      isRaw && this.raw ? this.raw : this.images.vfx,
      frame * VFX,
      row * VFX,
      VFX,
      VFX,
      Math.round(x - view.x - VFX / 2),
      Math.round(y - view.y - VFX_FOOT),
      VFX,
      VFX
    );
  }

  /** What the library has on show, floating over the plinth in its light. */
  private addShowpiece(
    actors: Actor[],
    onShow: OnShow,
    view: View,
    time: number,
    still: boolean
  ) {
    const [x, y] = PLINTH;
    if (Math.abs(y - view.y - view.height / 2) > view.height) {
      return;
    }
    const key = JSON.stringify(onShow);
    if (key !== this.shownKey) {
      if (this.shownKey !== "" && !still) {
        this.effects.burst(x, y - 50, time, {
          count: 34,
          colours: ["#aef2ff", "#ffffff", "#ffbe3e"],
          speed: 80,
          lift: 40,
        });
        this.effects.ring(x, y - 20, time, "#aef2ff", 46);
      }
      this.shownKey = key;
      this.shownAt = time;
    }
    const cut =
      "kind" in onShow
        ? this.kinds.get(onShow.kind)
        : { u: 4, v: onShow.row * BIRD + 4, w: 56, h: 58 };
    if (!cut) {
      return;
    }
    const figures = "sheet" in onShow ? onShow.sheet : null;
    const sheet =
      figures === "owls"
        ? this.owls(this.look)
        : this.images[figures ?? "props"];
    const v = figures === "owls" ? this.look.owl * 2 * BIRD + 4 : cut.v;
    const t = still ? 1 : clamp((time - this.shownAt) / 420);
    const bob = still ? 0 : Math.round(Math.sin(time / 520) * 2);
    actors.push({
      base: y + 1,
      draw: (context) => {
        const middle = Math.round(x - view.x);
        const foot = Math.round(y - view.y) - 23;
        for (const [half, strength] of [
          [30, 0.08],
          [20, 0.1],
          [10, 0.12],
        ] as const) {
          context.fillStyle = `rgba(150, 226, 255, ${strength})`;
          context.fillRect(middle - half, foot - 120, half * 2, 122);
        }
        context.drawImage(
          sheet,
          cut.u,
          v,
          cut.w,
          cut.h,
          middle - Math.round(cut.w / 2),
          foot - cut.h - 2 + bob - Math.round((1 - settle(t)) * 60),
          cut.w,
          cut.h
        );
      },
    });
  }

  /** The dragonet sheet in the colour of one candidate. */
  private hatchling(index: number) {
    const hue = HATCHLINGS[index] ?? null;
    if (hue === null) {
      return this.images.familiars;
    }
    const known = this.hatchlings.get(index);
    if (known) {
      return known;
    }
    const next = repaint(this.images.familiars, tintColours(hue));
    this.hatchlings.set(index, next);
    return next;
  }

  /** What stands in front of each kiln, and what still glows inside it. */
  private addHatchlings(
    actors: Actor[],
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    if (walk.kilns === 0) {
      return;
    }
    for (const [index, [x, y]] of this.data.kilns.entries()) {
      const state = this.shown.slots[index];
      const frame = still ? 0 : Math.floor(time / 200 + index * 1.7) % 4;
      actors.push({
        base: state === "Running" ? y + 1 : y + 26,
        draw: (context) => {
          const left = Math.round(x - 32 - view.x);
          const top = Math.round(y - view.y);
          if (state === "Verified") {
            context.fillStyle = "rgba(12, 8, 16, 0.42)";
            context.fillRect(left + 14, top + 21, 36, 4);
            context.drawImage(
              this.hatchling(index),
              frame * BIRD,
              DRAGONET * BIRD,
              BIRD,
              BIRD,
              left,
              top - 38,
              BIRD,
              BIRD
            );
          } else if (state === "Failed") {
            context.fillStyle = "#ff6b57";
            for (let i = -7; i <= 7; i += 1) {
              context.fillRect(left + 31 + i, top - 100 + i, 3, 3);
              context.fillRect(left + 31 + i, top - 100 - i, 3, 3);
            }
          }
        },
      });
    }
  }

  /** The eight views of the wizard on the rays of the sundial. */
  private addViews(actors: Actor[], walk: Walk, view: View) {
    if (walk.dial === 0) {
      return;
    }
    const [middleX, middleY] = this.data.dial;
    for (const [index] of VIEWS.entries()) {
      const t = clamp(walk.dial * 14 - index);
      if (t === 0) {
        continue;
      }
      const angle = Math.PI / 2 - (index * Math.PI) / 4;
      const x = middleX + Math.cos(angle) * 122;
      const y = middleY + Math.sin(angle) * 66 + 8;
      const isWrong = index === REJECTED && !this.look.turned;
      actors.push({
        base: y,
        draw: (context) => {
          const left = Math.round(x - view.x) - 40;
          const top = Math.round(y - view.y) - 72;
          const lift = Math.round((1 - settle(t)) * 40);
          context.fillStyle = "rgba(70, 40, 20, 0.36)";
          context.fillRect(left + 22, top + 69, 38, 4);
          context.save();
          if (isWrong) {
            // Mirroring the north-east view moves the staff to the wrong hand.
            context.translate(left * 2 + HERO, 0);
            context.scale(-1, 1);
          }
          drawCell(
            context,
            this.images.hero,
            HERO,
            isWrong ? 3 : index,
            5,
            left,
            top - lift
          );
          context.restore();
          if (isWrong) {
            outline(context, left + 8, top + 2, 64, 76, "#ff6b57");
          }
        },
      });
    }
  }

  /** Where the pointer rests on screen, in art pixels. */
  public point(at: Point | null) {
    this.hover = at;
  }

  /** Uncovers the finished map around a point for a moment. */
  public touch(x: number, y: number, time: number) {
    const middleX = Math.floor(x / CELL);
    const middleY = Math.floor(y / CELL);
    for (let row = middleY - 5; row <= middleY + 5; row += 1) {
      for (let column = middleX - 5; column <= middleX + 5; column += 1) {
        const away = Math.hypot(column - middleX, row - middleY);
        const grain = noise(column, row + 77);
        if (away > 3.6 + grain * 1.8) {
          continue;
        }
        const key = `${column}/${row}`;
        const known = this.touched.get(key);
        const until = time + 500 + grain * 900;
        if (known) {
          known.until = Math.max(known.until, until);
        } else {
          this.touched.set(key, { column, row, since: time, until });
        }
      }
    }
  }

  private drawTouched(
    back: CanvasRenderingContext2D,
    front: CanvasRenderingContext2D,
    land: Land,
    walk: Walk,
    view: View,
    time: number
  ) {
    if (this.touched.size === 0) {
      return;
    }
    front.save();
    front.beginPath();
    let count = 0;
    for (const [key, { column, row, since, until }] of this.touched) {
      const left = column * CELL;
      const top = row * CELL;
      if (time > until || top < walk.front - 130) {
        this.touched.delete(key);
        continue;
      }
      const x = left - view.x;
      const y = top - view.y;
      if (time - since < 90) {
        back.fillStyle = "#ffbe3e";
        back.fillRect(x + 4, y + 4, CELL - 8, CELL - 8);
        continue;
      }
      back.drawImage(land.terrain, left, top, CELL, CELL, x, y, CELL, CELL);
      front.rect(x, y, CELL, CELL);
      count += 1;
    }
    if (count > 0) {
      front.clip();
      for (const { u, v, w, h, x, y } of this.data.props) {
        const left = x - view.x;
        const top = y - view.y;
        if (
          left < view.width &&
          left + w > 0 &&
          top < view.height &&
          top + h > 0
        ) {
          front.drawImage(land.props, u, v, w, h, left, top, w, h);
        }
      }
    }
    front.restore();
  }

  private static drawGround(
    context: CanvasRenderingContext2D,
    land: { ground: Picture; terrain: Picture },
    walk: Walk,
    view: View,
    still: boolean,
    /** World row the pictures start at. */
    start = 0
  ) {
    const { x, y, width, height } = view;
    context.globalCompositeOperation = "source-over";
    const first = y - start;
    context.drawImage(
      land.ground,
      x,
      first,
      width,
      height,
      0,
      0,
      width,
      height
    );
    // Rows far behind the front are finished: copy them in one go.
    const done = still ? height : Math.floor(walk.front - 150 - y);
    if (done > 0) {
      const rows = Math.min(height, done);
      context.drawImage(land.terrain, x, first, width, rows, 0, 0, width, rows);
    }
    if (still) {
      return;
    }
    const top = Math.floor((y + Math.max(0, done)) / CELL);
    const bottom = Math.min(
      Math.ceil((y + height) / CELL),
      Math.ceil(walk.front / CELL)
    );
    for (let row = top; row < bottom; row += 1) {
      for (let column = Math.floor(x / CELL); column * CELL < x + width;) {
        const wait = noise(column, row) * 110;
        const age = walk.front - row * CELL - wait;
        const left = column * CELL;
        column += 1;
        if (age <= 0) {
          continue;
        }
        const from = Math.max(row * CELL, y + Math.max(0, done));
        const size = (row + 1) * CELL - from;
        if (size <= 0) {
          continue;
        }
        const cellX = left - x;
        const cellY = from - y;
        if (age < 14) {
          context.fillStyle = age < 7 ? "#fff0a0" : "#ffbe3e";
          const inset = age < 7 ? 5 : 2;
          context.fillRect(
            cellX + inset,
            cellY + inset,
            CELL - inset * 2,
            Math.max(1, size - inset * 2)
          );
          continue;
        }
        context.drawImage(
          land.terrain,
          left,
          from - start,
          CELL,
          size,
          cellX,
          cellY,
          CELL,
          size
        );
      }
    }
  }

  private drawStanding(
    context: CanvasRenderingContext2D,
    walk: Walk,
    play: Play,
    view: View,
    time: number,
    still: boolean
  ) {
    const actors: Actor[] = [];
    for (const [index, prop] of this.data.props.entries()) {
      const { kind, u, v, w, h, x, y, base } = prop;
      const outside =
        x > view.x + view.width ||
        x + w < view.x ||
        y - 120 > view.y + view.height ||
        y + h < view.y;
      const t = still
        ? 1
        : clamp((walk.front - base - noise(index, 3) * 70) / 70);
      if (outside) {
        continue;
      }
      if (t === 0) {
        if (w * h > 7000 && walk.sheet === 0) {
          outline(context, x - view.x, y - view.y, w, h);
        }
        continue;
      }
      const lift = Math.round((1 - settle(t)) * 90);
      const sway = kind === "golem" ? this.recoil(time) : 0;
      const image = this.atlasFor(prop, time);
      const cut = kind === "kiln" ? this.kiln(prop, time) : { u, v };
      actors.push({
        base,
        draw: (target) => {
          const isHit =
            kind === "idol" &&
            this.blooms.some(
              ({ x: hitX, born }) =>
                Math.abs(hitX - x - w / 2) < 20 &&
                time - born > BLOOM_FRAME * 2 &&
                time - born < BLOOM_FRAME * 6
            );
          const from = isHit ? (this.kinds.get("idol-hit") ?? cut) : cut;
          const left = Math.round(x - view.x) + sway;
          const top = Math.round(y - view.y) - lift;
          if (!still && isPlant(kind)) {
            drawPlant(target, image, prop, left, top, time);
          } else {
            target.drawImage(image, from.u, from.v, w, h, left, top, w, h);
          }
          if (kind === "scry" && t === 1) {
            this.drawLens(target, x - view.x, y - view.y);
          }
          const skirts = this.skirts[index];
          if (skirts !== undefined && t === 1) {
            const blades = this.bladesAt(x + w / 2, base, time);
            drawSkirt(target, blades, skirts, prop, view, time, still);
          }
        },
      });
    }
    this.addPeople(actors, walk, view, time, still);
    this.addFamiliars(actors, walk, view, time, still);
    this.addHatchlings(actors, walk, view, time, still);
    this.addViews(actors, walk, view);
    this.addShowpiece(actors, play.onShow, view, time, still);
    if (walk.hatch < 1) {
      this.addCandidates(actors, walk, view, time, still);
    }
    this.addWizard(actors, walk, play, view, time, still);
    if (walk.hatch > 0.72) {
      this.addOwl(actors, walk, play, view, time, still);
    }
    actors.sort((a, b) => a.base - b.base);
    context.globalAlpha = clamp(1 - walk.sheet * 2);
    for (const actor of actors) {
      actor.draw(context);
    }
    context.globalAlpha = 1;
  }

  /** A kiln is dark until its slot runs, and dark again when it fails. */
  private kiln({ u, v, x, w }: WorldData["props"][number], time: number) {
    const index = this.data.kilns.findIndex(
      ([kilnX]) => Math.abs(kilnX - x - w / 2) < 30
    );
    const state = this.shown.slots[index];
    const cold = this.kinds.get("kiln-cold");
    const isLit =
      state === "Verified" ||
      (state === "Running" && Math.sin(time / 90 + index * 2) > -0.8);
    return isLit || !cold ? { u, v } : cold;
  }

  /** Shake of the golem after a spell hits it. */
  private recoil(time: number) {
    const past = time - this.struckAt;
    return past < 420
      ? Math.round(Math.sin(past / 28) * 4 * (1 - past / 420))
      : 0;
  }

  /** The atlas a prop is drawn from: the lane and the pots change colour. */
  private atlasFor(
    { kind, x, w, base }: WorldData["props"][number],
    time: number
  ) {
    const { feather } = this.look;
    if (this.region(base).id === "lane") {
      // The new palette runs down the lane from the ink bottle.
      const isReached = this.isInked(x + w / 2, base, time);
      return this.props((isReached ? this.look : this.before).palette);
    }
    return kind === "cauldron" && feather !== null
      ? this.brew(feather)
      : this.images.props;
  }

  /** The prop atlas with every pot holding the picked colour. */
  private brew(hue: number) {
    const known = this.brewed.get(hue);
    if (known) {
      return known;
    }
    const next = repaint(this.images.props, brewColours(hue));
    this.brewed.set(hue, next);
    return next;
  }

  /** The glass shows the owl three times larger, pixel by pixel. */
  private drawLens(context: CanvasRenderingContext2D, x: number, y: number) {
    const middleX = Math.round(x) + GLASS.x;
    const middleY = Math.round(y) + GLASS.y;
    const { radius } = GLASS;
    const sheet = this.owls(this.look);
    context.save();
    context.beginPath();
    for (let row = -radius; row <= radius; row += 1) {
      const half = Math.round(Math.sqrt(radius ** 2 - row ** 2));
      context.rect(middleX - half, middleY + row, half * 2, 1);
    }
    context.clip();
    context.fillStyle = "#141414";
    context.fillRect(middleX - 27, middleY - 27, 54, 54);
    context.drawImage(
      sheet,
      23,
      this.look.owl * 2 * BIRD + 20,
      18,
      18,
      middleX - 27,
      middleY - 27,
      54,
      54
    );
    context.fillStyle = "rgba(255, 255, 255, 0.14)";
    for (let line = 0; line < 54; line += 3) {
      context.fillRect(middleX - 27, middleY - 27 + line, 54, 1);
      context.fillRect(middleX - 27 + line, middleY - 27, 1, 54);
    }
    context.restore();
    const gloss = this.kinds.get("scry-gloss");
    if (gloss) {
      const { u, v, w, h } = gloss;
      const left = Math.round(x);
      const top = Math.round(y);
      context.drawImage(this.images.props, u, v, w, h, left, top, w, h);
    }
  }

  private addPeople(
    actors: Actor[],
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    for (const [row, [x, y]] of this.data.people.entries()) {
      if (!still && walk.front < y + 60) {
        continue;
      }
      const frame = still ? 0 : Math.floor(time / 220 + row) % 4;
      actors.push({
        base: y,
        draw: (context) => {
          drawCell(
            context,
            this.images.people,
            BIRD,
            frame,
            row,
            Math.round(x - 32 - view.x),
            Math.round(y - 62 - view.y)
          );
        },
      });
    }
  }

  /** The rest of the recipe, each one landing in its own puff of stars. */
  private addFamiliars(
    actors: Actor[],
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { yard } = this.data;
    const raised = this.raise(time, still);
    let count = 0;
    const yardY = yard[0]?.[1] ?? 0;
    const isNear = walk.sheet === 0 && Math.abs(view.y - yardY + 150) < 500;
    for (const [index, [x, y]] of yard.entries()) {
      const t = clamp((raised * (yard.length + 1) - index) / 1.1);
      if (t === 0) {
        this.risen.delete(index);
        continue;
      }
      count += t === 1 ? 1 : 0;
      if (!this.risen.has(index)) {
        this.risen.add(index);
        if (isNear && !still) {
          this.effects.ring(x, y - 4, time, "#c3aeff", 34);
          this.effects.burst(x, y - 20, time, {
            count: 18,
            colours: ["#c3aeff", "#ffffff", "#ffbe3e"],
            speed: 66,
            lift: 40,
          });
        }
      }
      const frame = still ? 0 : Math.floor(time / 190 + index * 1.7) % 4;
      const lift = Math.round((1 - settle(t)) * 54);
      const block = t < 0.6 && !still ? 2 ** Math.ceil((0.6 - t) * 5) : 1;
      actors.push({
        base: y,
        draw: (context) => {
          const left = Math.round(x - 32 - view.x);
          const top = Math.round(y - 62 - view.y);
          context.fillStyle = "rgba(12, 10, 34, 0.4)";
          context.fillRect(left + 16, top + 59, 32, 4);
          Scene.drawBlocks(
            context,
            this.images.familiars,
            frame * BIRD,
            index * BIRD,
            left,
            top - lift,
            block
          );
        },
      });
    }
    this.shown.arrived = count;
  }

  /** Coarse blocks resolve into a sprite, as candidates do in the app. */
  private static drawBlocks(
    context: CanvasRenderingContext2D,
    sheet: Picture,
    u: number,
    v: number,
    left: number,
    top: number,
    block: number,
    gone = 0
  ) {
    if (block === 1 && gone === 0) {
      context.drawImage(sheet, u, v, BIRD, BIRD, left, top, BIRD, BIRD);
      return;
    }
    const middle = Math.floor(block / 2);
    for (let y = 0; y < BIRD; y += block) {
      for (let x = 0; x < BIRD; x += block) {
        if (noise(x + u, y + v) < gone) {
          continue;
        }
        context.drawImage(
          sheet,
          u + x + middle,
          v + y + middle,
          1,
          1,
          left + x,
          top + y,
          block,
          block
        );
      }
    }
  }

  /** Raises or sinks the familiars on the clock, whoever approved it. */
  private raise(time: number, still: boolean) {
    const past = Math.min(100, Math.max(0, time - this.raisedAt));
    this.raisedAt = time;
    const goal = this.look.approved ? 1 : 0;
    const step = still ? 1 : past / 2300;
    this.raised += Math.min(step, Math.max(-step, goal - this.raised));
    return this.raised;
  }

  private addCandidates(
    actors: Actor[],
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    for (const [index, [x, y]] of this.data.perches.entries()) {
      const born = clamp((walk.hatch - index * 0.07) / 0.3);
      const isKept = index === this.look.owl;
      const gone = isKept ? 0 : clamp((walk.hatch - 0.72) / 0.2);
      const light = BEAMS[index] ?? "";
      if (born < 1) {
        this.landed.delete(index);
      } else if (!this.landed.has(index)) {
        this.landed.add(index);
        if (!still && gone === 0) {
          this.effects.ring(x, y - 60, time, `rgb(${light})`, 36);
          this.effects.burst(x, y - 70, time, {
            count: 20,
            colours: [`rgb(${light})`, "#ffffff"],
            speed: 60,
            lift: 30,
            spread: [14, 8],
          });
        }
      }
      if (born === 0 || gone === 1 || (isKept && walk.hatch > 0.72)) {
        continue;
      }
      const block = born < 1 && !still ? 2 ** Math.ceil((1 - born) * 4) : 1;
      const frame = still ? 0 : Math.floor(time / 240 + index * 1.3) % 4;
      actors.push({
        base: y + 2,
        draw: (context) => {
          const left = Math.round(x - 32 - view.x);
          const top = Math.round(y - 112 - view.y);
          if (born < 1 && !still) {
            // A beam comes down first and thins out as the owl settles.
            for (const [half, strength] of [
              [26, 0.14],
              [17, 0.22],
              [8, 0.5],
            ] as const) {
              const width = Math.round(half * Math.min(1, (1 - born) * 1.6));
              context.fillStyle = `rgba(${light}, ${strength})`;
              context.fillRect(left + 32 - width, 0, width * 2, top + 60);
            }
          }
          if (isKept && born === 1) {
            outline(context, left + 6, top + 14, 52, 50);
          }
          Scene.drawBlocks(
            context,
            this.owls(this.look),
            frame * BIRD,
            index * 2 * BIRD,
            left,
            top,
            block,
            gone
          );
        },
      });
    }
  }

  private addWizard(
    actors: Actor[],
    walk: Walk,
    play: Play,
    view: View,
    time: number,
    still: boolean
  ) {
    const { x, y, heading } = this.route.at(walk.distance);
    const step = walk.distance - this.last;
    this.last = walk.distance;
    if (Math.abs(step) > 0.05) {
      this.movedAt = time;
      this.uphill = step < 0;
    }
    const walking = !still && time - this.movedAt < 140;
    const stride = Math.floor(walk.distance / 20);
    if (walking && stride !== this.stride && walk.sheet === 0) {
      const isSnow = this.shown.zone === "snow";
      this.effects.burst(x, y - 1, time, {
        count: isSnow ? 7 : 4,
        colours: isSnow ? ["#ffffff", "#d9e7f5"] : DUST,
        speed: 22,
        lift: 12,
        pull: 60,
        life: 460,
        spread: [8, 1],
      });
    }
    this.stride = stride;
    actors.push({
      base: y,
      draw: (context) => {
        const left = Math.round(x - view.x) - 32;
        const top = Math.round(y - view.y) - 62;
        context.fillStyle = "rgba(20, 24, 30, 0.38)";
        context.fillRect(left + 14, top + 59, 38, 4);
        context.fillRect(left + 18, top + 58, 30, 6);
        const spell = Math.floor((time - this.castAt) / CAST_FRAME);
        const { hero } = this.images;
        if (walking) {
          const frame = Math.floor(walk.distance / 5.5) % 8;
          const row = this.uphill ? 6 : walkRow(heading);
          drawCell(context, hero, HERO, frame, row, left - 8, top - 10);
        } else if (spell >= 0 && spell < 8) {
          const { spell: sheet } = this.images;
          drawCell(context, sheet, SPELL, spell, 0, left - 24, top - 48);
        } else {
          const turn = still ? 0 : Math.floor(time / 420) % 8;
          const side = walk.dial > 0 ? (play.facing ?? turn) : 0;
          drawCell(context, hero, HERO, side, 5, left - 8, top - 10);
        }
      },
    });
  }

  /** Where the owl wants to be. The scroll decides, never the clock. */
  private owlGoal(walk: Walk, play: Play, time: number, still: boolean) {
    const [x, y] = this.wizardBox;
    const rest: Point = [x + 36, y + 1];
    const beside: Point = [x + 30, y - 40];
    const isResting = still || time - this.movedAt > 420;
    let goal = isResting ? rest : beside;
    let isOnGround = isResting;
    const perch = this.data.perches.at(this.look.owl);
    const join = clamp((walk.distance - this.joinAt) / 70);
    if (perch && join < 1) {
      const from: Point = [perch[0], perch[1] - 50];
      goal = [mix(from[0], goal[0], join), mix(from[1], goal[1], join)];
      isOnGround = join === 0;
    }
    const lens = this.kinds.get("scry");
    if (lens && walk.lens > 0) {
      goal = [lens.x + GLASS.x, lens.y + 6];
      isOnGround = true;
    }
    if (walk.brew > 0) {
      const step = this.look.feather === null ? 1 : Math.round(walk.dye) % 3;
      const pots = this.data.props.filter(({ kind }) => kind === "cauldron");
      const pot = pots.toSorted((a, b) => a.x - b.x).at(step);
      // It ducks towards the brew each time the colour changes.
      const dip = clamp(1 - Math.abs(time - this.dyedAt - 160) / 200);
      if (pot) {
        goal = [pot.x + pot.w / 2, pot.y + 2 + (still ? 0 : dip * 14)];
        isOnGround = false;
      }
    }
    if (walk.dial > 0) {
      goal = [x + 44, y + 12];
      isOnGround = true;
    }
    if (!still && time < this.calledUntil && walk.sheet === 0) {
      const angle = (this.calledUntil - time) / 420;
      goal = [x + Math.cos(angle) * 74, y - 62 + Math.sin(angle) * 30];
      isOnGround = false;
    }
    if (walk.flight > 0 && play.clip !== "rest") {
      const angle = this.turns * Math.PI * 2;
      goal = [
        x + 36 + Math.cos(angle) * 118,
        y - 96 + Math.sin(angle) * 34 + Math.sin(angle * 2) * 8,
      ];
      isOnGround = false;
    }
    return { goal, isOnGround };
  }

  /** Moves the practice clip on, unless the visitor holds a frame. */
  private playClip(play: Play, past: number, still: boolean) {
    if (play.frame === null && !still) {
      this.beat += (past / 1000) * play.speed;
      this.turns += past / 5200;
    }
    const length = play.clip === "rest" ? 4 : 8;
    const frame = play.frame ?? Math.floor(this.beat) % length;
    this.shown.frame = frame % length;
    return frame % length;
  }

  private addOwl(
    actors: Actor[],
    walk: Walk,
    play: Play,
    view: View,
    time: number,
    still: boolean
  ) {
    const past = Math.min(100, Math.max(0, time - this.birdAt));
    this.birdAt = time;
    const clipFrame = this.playClip(play, past, still);
    const { goal, isOnGround } = this.owlGoal(walk, play, time, still);
    const from = this.bird ?? goal;
    const isFar = Math.hypot(goal[0] - from[0], goal[1] - from[1]) > 420;
    const isDrill = walk.flight > 0 && play.clip !== "rest";
    // A held frame hangs still in the air.
    const isHeld = isDrill && play.frame !== null;
    const ease =
      still || isFar ? 1 : 1 - Math.exp(-past / (isDrill ? 90 : 170));
    const next: Point = isHeld
      ? from
      : [mix(from[0], goal[0], ease), mix(from[1], goal[1], ease)];
    const drift = next[0] - from[0];
    if (Math.abs(drift) > 0.25) {
      this.isLeft = drift < 0;
    }
    this.bird = next;
    const gap = Math.hypot(goal[0] - next[0], goal[1] - next[1]);
    const isSitting = isOnGround && gap < 5;
    const at = this.owlCell(walk, play, next, isSitting, clipFrame, time);
    const isFlipped = !isSitting && this.isLeft;
    const [, groundY] = this.wizardBox;
    actors.push({
      base: at.base,
      draw: (context) => {
        const left = Math.round(at.x - view.x) - 32;
        const top = Math.round(at.y - view.y) - 62;
        if (!isSitting && walk.brew === 0) {
          const shade = Math.round(Math.max(at.y, groundY) - view.y);
          context.fillStyle = "rgba(12, 14, 30, 0.26)";
          context.fillRect(left + 20, shade, 24, 3);
        }
        const share = clamp((time - this.dyedAt) / DYE_TIME);
        // The dye climbs from the claws to the brows.
        const line = Math.round(top + BIRD - share * BIRD);
        const cell = (sheet: Picture, y: number, h: number) => {
          if (h <= 0) {
            return;
          }
          context.save();
          if (isFlipped) {
            context.translate(left * 2 + BIRD, 0);
            context.scale(-1, 1);
          }
          context.drawImage(
            sheet,
            at.frame * BIRD,
            at.row * BIRD + y,
            BIRD,
            h,
            left,
            top + y,
            BIRD,
            h
          );
          context.restore();
        };
        if (share < 1) {
          cell(this.owls(this.before), 0, line - top);
        }
        cell(this.owls(this.look), Math.max(0, line - top), BIRD);
      },
    });
  }

  private owlCell(
    walk: Walk,
    play: Play,
    [x, y]: Point,
    isSitting: boolean,
    clipFrame: number,
    time: number
  ): Perch {
    const own = this.look.owl * 2;
    const isAway = walk.lens > 0 || walk.brew > 0 || walk.flight > 0;
    const base = isAway ? this.wizardBox[1] + 90 : y + 40;
    if (isSitting) {
      const frame = Math.floor(time / 230) % 4;
      return { x, y, base: isAway ? base : y + 1, row: own, frame };
    }
    if (walk.flight > 0) {
      const isCarrying = play.clip === "carry" && this.look.owl === 0;
      return {
        x,
        y,
        base,
        row: isCarrying ? CARRY : own + 1,
        frame: clipFrame,
      };
    }
    return { x, y, base, row: own + 1, frame: Math.floor(time / 85) % 8 };
  }

  private drawNight(
    back: CanvasRenderingContext2D,
    front: CanvasRenderingContext2D,
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { dusk } = walk;
    const depth = dusk * (1 - walk.sheet) * 0.42;
    if (depth < 0.01) {
      return;
    }
    for (const context of [back, front]) {
      context.globalCompositeOperation = "source-atop";
      // Figures keep more of their own colour than the ground does.
      const share = context === front ? 0.6 : 1;
      context.fillStyle = `rgba(${NIGHT}, ${depth * share})`;
      context.fillRect(0, 0, view.width, view.height);
    }
    // The wizard's own stone lights his way.
    const [heroX, heroY] = this.wizardBox;
    const glow: Point = [heroX - 22, heroY - 44];
    for (const context of [back, front]) {
      const lights = [...this.data.lights, ...(context === back ? [glow] : [])];
      context.globalCompositeOperation =
        context === back ? "lighter" : "source-atop";
      for (const [index, [x, y]] of lights.entries()) {
        const left = x - view.x;
        const top = y - view.y;
        if (
          left < -80 ||
          top < -80 ||
          left > view.width + 80 ||
          top > view.height + 80 ||
          walk.front < y + 70
        ) {
          continue;
        }
        const flicker = still ? 0 : Math.sin(time / 260 + index * 2) * 2;
        for (const [radius, strength] of [
          [62, 0.07],
          [44, 0.08],
          [28, 0.1],
          [14, 0.12],
        ] as const) {
          context.fillStyle = `rgba(255, 168, 70, ${strength * dusk * (1 - walk.sheet)})`;
          disc(context, left, top, radius + flicker);
        }
      }
      context.globalCompositeOperation = "source-over";
    }
  }
}
