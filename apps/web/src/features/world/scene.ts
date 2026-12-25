import {
  drawAir,
  drawButterflies,
  drawClouds,
  drawSmoke,
  drawWater,
  findWater,
} from "./ambient";
import type { BeatId } from "./beats";
import { Bridge } from "./bridge";
import { Camp } from "./camp";
import { Cats, paintPaws } from "./cats";
import { currentLook, plotted } from "./choices";
import type { Cut, Look, Play, Shown } from "./choices";
import { brewColours, owlColours } from "./colour";
import { DIPS, INKS } from "./dips";
import { CELL, disc, drawCell, noise } from "./draw";
import type { View } from "./draw";
import { Effects } from "./effects";
import { drawEntrance, entranceActors } from "./entrance";
import { loadImage } from "./images";
import type { Picture } from "./images";
import type { openStops, Stops } from "./late";
import { Meadow } from "./meadow";
import { SEAM } from "./meadow-front";
import type { HamletData } from "./meadow-hamlet";
import {
  dressSheet,
  drawDressed,
  hasWardrobe,
  openWardrobe,
  owlSheet,
  ROOM,
  trail,
} from "./outfits";
import { BIRD } from "./owl-clips";
import type { OwlNow } from "./owl-flight";
import { Wings } from "./owl-wings";
import type { Pose } from "./owl-wings";
import type { PaletteId } from "./palettes";
import { fringed, repaint, sketched } from "./repaint";
import type { Ridge } from "./ridge";
import type { Point, Route, WorldData } from "./route";
import type { Lit } from "./seasons";
import { Strikes } from "./strikes";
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
  /** Share of a phone's height by which the map sits lower. */
  drop: number;
  /** The same on every window, for the first screen only. */
  lift: number;
  /** 1 while the owl is a picture behind the frozen mirror. */
  lens: number;
  /** Share of the frost the scroll has wiped off. */
  thaw: number;
  /** Steps through the cauldrons, then back to the drawn brown. */
  dye: number;
  /** 1 while the spoken edit is on the bag. */
  wish: number;
  /** 1 while the owl hovers over the cauldrons. */
  brew: number;
  /** 1 while the court plays the picked clip. */
  flight: number;
  /** 0 map from above, 1 the same world from the side. */
  sky: number;
  /** Share of the way over the four lands. */
  voyage: number;
  batch: number;
  /** Progress of the four kilns. */
  kilns: number;
  /** Views of the wizard that have come up round the sun court. */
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
  crossing: Picture;
  camp: Picture;
  bridge: Picture;
  props: Picture;
  hero: Picture;
  spell: Picture;
  owls: Picture;
  familiars: Picture;
  people: Picture;
  exhibits: Picture;
  /** The stone owl of the meadow, from asleep to awake. */
  sleeper: Picture;
  /** The painter's cart and all that came out of it. */
  spill: Picture;
  cats: Picture;
  owlery: Picture;
  acts: Picture;
  critters: Picture;
  vfx: Picture;
  blades: Picture;
  growth: Picture;
  /** The painted place under the first meadow, and who lives there. */
  hamlet: Picture;
  folk: Picture;
  pencil: Picture;
}

/** A spell effect that plays once. */
interface Bloom {
  x: number;
  y: number;
  born: number;
  row: number;
  isRaw: boolean;
  /** The ghost of a spell, in every second pixel row. */
  isPale?: boolean;
  /** Roots that hold on: how long the young briar stays. */
  hold?: number;
  glow?: number;
}

/** What talents and clothes add to a cast. */
export interface CastExtras {
  colours?: string[] | undefined;
  glow?: number;
  isPale?: boolean;
  /** The owl throws it, not the wizard. */
  isOwl?: boolean;
  hasTrail?: boolean;
  /** It follows another spell, so the staff stays down. */
  isExtra?: boolean;
  onLand?: (time: number) => void;
}

interface Actor {
  base: number;
  draw: (context: CanvasRenderingContext2D) => void;
}

const NIGHT = "22, 20, 68";
/** Frames in `hero.webp` leave room for the raised staff. */
const HERO = 80;
const SPELL = 112;
const RABBITS: Point[] = [
  [262, 628],
  [392, 706],
];

const CAST_FRAME = 70;
/** From this row on large pieces show as an outline before they land. */
const SKETCHED = 760;
/** Cell of `vfx.webp`: one row per spell, standing on its own ground point. */
export const VFX = 144;
export const VFX_FRAMES = 12;
const VFX_FOOT = 112;
const BLOOM_FRAME = 95;
export function spellFrame(play: Play, time: number, still: boolean) {
  return (
    play.spellFrame ??
    (still
      ? 6
      : Math.floor(Math.max(0, time - play.spellStart) / BLOOM_FRAME) %
        VFX_FRAMES)
  );
}
const FLASH = [
  "255, 206, 106",
  "163, 201, 79",
  "127, 220, 242",
  "160, 100, 240",
  "255, 128, 56",
  "150, 226, 255",
  "190, 150, 255",
  "196, 206, 255",
];
const SPELL_COLOURS = [
  ["#fff9e0", "#ffe08a", "#f0a63c"],
  ["#a3c94f", "#e8536f", "#ffb39a"],
  ["#f0fdff", "#7fdcf2", "#2f9be0"],
  ["#d9ffb0", "#c58bff", "#7d45c9"],
  ["#fff3b0", "#ff9a3c", "#c9352b"],
  ["#ffffff", "#a8ecff", "#4a8fe0"],
  ["#e6fbff", "#e0b060", "#7d55d0"],
  ["#fff4cf", "#c9c6ff", "#7f86d8"],
];
/** Middle of the arena, half snow and half stone. */
const ARENA: Point = [244, 4630];
const DUST = ["#e0b070", "#c48a4c", "#f0d0a0"];
const MAGIC = ["#fff0a0", "#ffbe3e", "#f0861c"];

const limit = (value: number, max: number) =>
  Math.min(Math.max(0, max), Math.max(0, value));
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;
function settle(t: number) {
  const back = 1.4;
  return 1 + (back + 1) * (t - 1) ** 3 + back * (t - 1) ** 2;
}

/** The old library, and what stood in the way of the new one. */
const CLEARED: Record<string, [top: number, bottom: number]> = {
  library: [4860, 4880],
  pedestal: [5020, 5040],
  candles: [4980, 5020],
  "book-stack": [5040, 5060],
  grimoire: [5060, 5070],
  "street-lamp": [4860, 4870],
};
const isCleared = (kind: string, y: number) => {
  const [top, bottom] = CLEARED[kind] ?? [0, 0];
  return (
    (y > top && y < bottom) || (kind === "fir" && (y === 5055 || y === 5072))
  );
};

/** What lay scattered over the sands before the sun court. */
const SANDS = new Set([
  "palm",
  "cactus",
  "sand-rock",
  "tent",
  "obelisk",
  "hourglass",
  "sundial",
  "rune-sword",
]);

/** Pieces of the baked map that newer scenes stand in for. */
const isReplaced = (kind: string, y: number, stops: Stops | null) =>
  (kind === "signpost" && y < 500) ||
  (kind === "perch" && y < 1500) ||
  Camp.isMine(kind, y) ||
  stops?.Foundry.isMine(kind, y) === true ||
  isCleared(kind, y) ||
  (SANDS.has(kind) && y > 2680 && y < 3180) ||
  kind === "scry";

/** Off the screen. */
const isUnseen = ({ x, y, w, h }: WorldData["props"][number], view: View) =>
  x > view.x + view.width ||
  x + w < view.x ||
  y - 120 > view.y + view.height ||
  y + h < view.y;

/** Row in `hero.webp` for a downhill heading. */
function walkRow(heading: number) {
  const eighth = Math.round(heading / (Math.PI / 4));
  const rows: Record<number, number> = { 0: 3, 1: 1, 2: 0, 3: 2, 4: 4 };
  return rows[eighth] ?? 0;
}

// The route is laid out right before the scene, so it comes in the same file.
export { createRoute } from "./route";

export class Scene {
  /** The stops down the road; the first screen does without their code. */
  private stops: Stops | null = null;
  private readonly data: WorldData;
  private readonly images: SceneImages;
  private readonly route: Route;
  private readonly treed = new Map<PaletteId, Picture>();
  /** Lamps and windows of the village, lit at night. */
  private glass: Lit[] = [];
  private readonly grass: Grass;
  /** What the map will hold, as an outline on the empty field. */
  private sketch: Picture | null = null;
  private readonly trees: Tree[] = [];
  private readonly skirts: Skirt[][] = [];
  private readonly dyed = new Map<string, Picture>();
  private readonly brewed = new Map<number, Picture>();
  private last = 0;
  private movedAt = -1000;
  private uphill = false;
  private isInside = false;
  private wornAt = -Infinity;
  /** When the outfit in the air touches the owl. */
  private landsAt = Infinity;
  private readonly cats: Cats;
  private lights: Point[];
  private readonly camp = new Camp();
  private readonly bridge = new Bridge();
  /** Model on the map table under the pointer. */
  private modelled: BeatId | null = null;
  private readonly paws: Picture;
  private strokedAt = -Infinity;
  private readonly meadow: Meadow;
  private shapes: Picture | null = null;
  public readonly effects = new Effects();
  public readonly strikes = new Strikes();
  private water: Point[] = [];
  private readonly chimneys: Point[] = [];
  private readonly kinds = new Map<string, Cut & { x: number; y: number }>();
  /** The look on screen, and the one it replaces. */
  private look: Look = currentLook();
  private before: Look = this.look;
  /** The part of the map on screen. */
  private seen: View | null = null;
  private dyedAt = -Infinity;
  private readonly landed = new Set<number>();
  private struckAt = -Infinity;
  private castAt = -Infinity;
  private stride = 0;
  private wizardBox: Point = [0, 0];
  /** The owl trails its target, so it leans into every turn. */
  private bird: Point | null = null;
  private birdAt = 0;
  private isLeft = false;
  /** How the owl flies the clip on the timeline. */
  private flying: OwlNow = {
    clip: "fly",
    frame: 0,
    x: 0,
    y: 0,
    perch: 0,
    marked: -1,
  };
  private readonly wings = new Wings();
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
  private raw: Picture | null = null;
  private calledUntil = 0;
  private castNext = 0;
  /** Distance at which the owl is approved. */
  public joinAt = 0;
  /** Distance at which the recipe machine stands beside the road. */
  public worksAt = Infinity;
  /** Distance at which the stone owl is wide awake. */
  public wakeAt = 1;

  public constructor(
    data: WorldData,
    images: SceneImages,
    route: Route,
    hamlet: HamletData
  ) {
    this.data = data;
    this.images = images;
    this.route = route;
    this.grass = new Grass(images.growth);
    this.lights = data.lights;
    const road = data.road.filter(([, y]) => y > 640 && y < 1560);
    this.cats = new Cats((y) => {
      const point = road.find(([, row]) => row >= y) ?? road.at(-1);
      return point?.[0] ?? 0;
    });
    this.paws = paintPaws(images.spill);
    this.meadow = new Meadow(images, data, hamlet);
    for (const skirt of data.skirts) {
      (this.skirts[skirt[0]] ??= []).push(skirt);
    }
    for (const prop of data.props) {
      const leaves = leavesOf(prop.kind, this.region(prop.base).id);
      if (leaves && !Meadow.isMine(prop.x, prop.base)) {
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
      // The two chimneys over the hearth.
      ["library", 87, -25],
      ["library", 131, -25],
    ] as const) {
      const place = this.kinds.get(kind);
      if (place) {
        this.chimneys.push([place.x + dx, place.y + dy]);
      }
    }
  }

  /** Sets up the stops down the road, once their code is here. */
  public open(make: typeof openStops) {
    const { data } = this;
    const stops = make(data, this.images.props, this.well());
    const { top, height } = stops.village.band;
    this.glass = [
      ...data.lights
        .filter(([, y]) => y > top && y < top + height)
        .map(([x, y]): Lit => [x, y, y]),
      ...stops.windowsOf(data.props),
    ];
    this.lights = data.lights.filter(stops.keepsLight);
    this.stops = stops;
  }

  public get cuts(): Record<string, Cut> {
    const tree = this.stops?.village.tree;
    const known = Object.fromEntries<Cut>(this.kinds);
    return tree ? { ...known, "lane-fir": tree } : known;
  }

  /**
   * Finds the water, then paints every palette and feather ahead of time.
   * @yields {void} After every band, so the caller can wait for a free frame.
   */
  public *prepare() {
    const { stops } = this;
    if (!stops) {
      return;
    }
    stops.harbour.load();
    this.strikes.load();
    stops.voyage.load();
    stops.mirror.load();
    stops.dresser.load();
    // oxlint-disable-next-line promise/prefer-await-to-then -- The owl stays undressed.
    openWardrobe().catch(() => null);
    stops.archive.load();
    stops.foundry.load();
    stops.chosen.load();
    stops.court.load(this.images.ground);
    stops.oasis.load();
    stops.works.load();
    const loadLand = async () => {
      this.shapes = await loadImage("land");
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The lake stays open.
    loadLand().catch(() => null);
    this.water = findWater(this.images.terrain);
    yield;
    this.sketch = sketched(this.images.props);
    yield;
    for (const palette of INKS) {
      if (palette) {
        yield* stops.village.prepare(palette, this.images);
      }
    }
    for (const feather of DIPS) {
      this.owls({ ...this.look, feather });
      yield;
    }
  }

  /** The ground of the lane in its palette, over the ground as drawn. */
  private drawLane(
    context: CanvasRenderingContext2D,
    view: View,
    time: number
  ) {
    const { stops } = this;
    if (!stops) {
      return;
    }
    const { village, wave } = stops;
    const { band } = village;
    if (view.y > band.top + band.height || view.y + view.height < band.top) {
      return;
    }
    const paint = (palette: PaletteId | null) => {
      if (palette === null) {
        Scene.drawGround(context, this.images, view);
        return;
      }
      const lane = village.lane(palette, this.images);
      Scene.drawGround(context, lane, view, undefined, band.top);
      stops.drawGroundSeason(context, palette, view, time);
    };
    if (wave.isOver(time, band.height * 1.2)) {
      if (this.look.palette !== null) {
        paint(this.look.palette);
      }
      return;
    }
    if (this.before.palette !== null) {
      paint(this.before.palette);
    }
    context.save();
    wave.clip(context, view, time);
    paint(this.look.palette);
    context.restore();
    const next = this.look.palette ?? "academy";
    wave.drawRim(context, next, { view, band }, time);
    wave.splash(this.effects, next, time);
  }

  /** The air of a region; the village has the season of its palette. */
  private drawSign(
    back: CanvasRenderingContext2D,
    front: CanvasRenderingContext2D,
    { id, depth }: { id: string; depth: number },
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
    const { palette } = this.look;
    if (!stops || id !== "lane" || palette === null) {
      if (!still) {
        drawAir(front, id, depth * (1 - walk.sheet), view, time);
      }
      return;
    }
    // The season comes once its ink has run over the village.
    if (walk.sheet > 0 || !(still || stops.wave.isOver(time, 260))) {
      return;
    }
    if (palette === "moon") {
      // A window shines once its house has landed.
      const lit = still
        ? this.glass
        : this.glass.filter((light) => walk.front > light[2] + 140);
      stops.drawWindows([back, front], lit, view, still ? 0 : time);
    }
    if (!still) {
      front.globalAlpha = depth;
      stops.drawSeason(front, palette, view, time);
      front.globalAlpha = 1;
    }
  }

  /** Waypoints on the road, below the editable island and its shoreline. */
  private drawCrossing(
    context: CanvasRenderingContext2D,
    view: View,
    time: number,
    reveal = Number.POSITIVE_INFINITY
  ) {
    const stamp = (
      index: number,
      x: number,
      y: number,
      size: number,
      mirror = false
    ) => {
      if (y > reveal) {
        return;
      }
      context.save();
      context.translate(Math.round(x - view.x), Math.round(y - view.y));
      if (mirror) {
        context.scale(-1, 1);
      }
      context.drawImage(
        this.images.crossing,
        (index % 3) * 96,
        Math.floor(index / 3) * 96,
        96,
        96,
        -size / 2,
        -size / 2,
        size,
        size
      );
      context.restore();
    };
    if (view.y < 850) {
      stamp(3, 248, 767, 38);
      stamp(3, 335, 767, 38);
    }
    if (view.y > 3920 || view.y + view.height < 3620) {
      return;
    }
    this.bridge.drawDeck(
      context,
      this.images.bridge,
      view,
      this.wizardBox[1],
      time,
      time === 0
    );
    const phase = time / 2100;
    stamp(2, 172, 3748, 34);
    stamp(2, 361, 3789, 34);
    stamp(2, 110, 3856, 28);
    stamp(
      Math.sin(phase * 3) > 0.72 ? 1 : 0,
      134 + Math.sin(phase) * 21,
      3794 + Math.cos(phase) * 9,
      76
    );
    stamp(0, 403 + Math.cos(phase) * 24, 3824 + Math.sin(phase) * 6, 66, true);
  }

  /** The land the visitor painted, with a splash where it changes. */
  private drawLand(
    context: CanvasRenderingContext2D,
    view: View,
    time: number,
    still: boolean
  ) {
    const { shapes, stops } = this;
    if (!shapes || !stops) {
      return;
    }
    const { brush, lake, painted } = stops;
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
      stops.Lake.drawBrush(context, shapes, view, brush.state);
    }
  }

  private drawGrass(
    context: CanvasRenderingContext2D,
    walk: Walk,
    view: View,
    time: number,
    still: boolean,
    rows?: readonly [number, number]
  ) {
    const sheetAt = (x: number, y: number) => this.bladesAt(x, y, time);
    this.grass.draw(context, sheetAt, view, walk.front, time, still, rows);
  }

  /** The palette a place of the lane wears right now. */
  private inkAt(x: number, y: number, time: number) {
    const { stops } = this;
    return stops?.wave.has([x, y], time) === false
      ? this.before.palette
      : this.look.palette;
  }

  /** The grass sheet for a place: the lane grows in its palette. */
  private bladesAt(x: number, y: number, time: number) {
    const { stops } = this;
    const palette =
      stops?.village.holds(y) === true ? this.inkAt(x, y, time) : null;
    return stops === null || palette === null
      ? this.images.blades
      : stops.village.lane(palette, this.images).blades;
  }

  /** The sheet in the feathers of a look, without the outfit. */
  private plumage({ owl, feather }: Pick<Look, "owl" | "feather">) {
    return this.keep(`${owl}/${feather}`, () =>
      owlSheet(
        this.images.owls,
        owl,
        feather === null ? null : owlColours(owl, feather)
      )
    );
  }

  /** The owls at rest, one in the feathers and the outfit of a look. */
  private owls(look: Pick<Look, "owl" | "feather" | "outfit">) {
    const { owl, feather, outfit } = look;
    const plain = this.plumage(look);
    if (outfit === null || !hasWardrobe()) {
      return plain;
    }
    return this.keep(`${owl}/${feather}/${outfit}`, () =>
      dressSheet(plain, owl, outfit)
    );
  }

  private keep(key: string, paint: () => Picture) {
    const known = this.dyed.get(key);
    if (known) {
      return known;
    }
    const next = paint();
    // Each tinted atlas is 3 MiB. Keep the recent looks used by the dye wipe.
    if (this.dyed.size >= 8) {
      const oldest = this.dyed.keys().next().value;
      if (oldest !== undefined) {
        this.dyed.delete(oldest);
      }
    }
    this.dyed.set(key, next);
    return next;
  }

  /** Top-left corner of the camera, in world pixels. */
  public camera(walk: Walk, width: number, height: number, rise: number): View {
    const { stops } = this;
    const { x, y } = this.route.at(walk.distance);
    const near = 1.4 - Math.abs(walk.distance - this.worksAt) / 200;
    const base: Point = [x - width * walk.focus, y - height * rise];
    const [left, top] = stops?.works.frame(base, near, width, height) ?? base;
    return {
      width,
      height,
      x: limit(left, this.data.width - width),
      y: limit(top, this.data.height - height),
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
    this.fire(look, walk, camera, time, still);
    this.operate(walk, camera, time, still);
    const [shakeX, shakeY] = this.effects.offset(time);
    const view = { ...camera, x: camera.x + shakeX, y: camera.y + shakeY };
    this.seen = view;
    const region = this.region(roadY);
    this.shown.zone = region.id;
    back.imageSmoothingEnabled = false;
    front.imageSmoothingEnabled = false;
    front.clearRect(0, 0, view.width, view.height);
    // Only the opening meadow is painted by the pointer. Later roads stay connected.
    const reveal =
      still || roadY >= (this.data.stops[1]?.[1] ?? 0) ? undefined : walk.front;
    Scene.drawGround(back, this.images, view, reveal);
    this.drawLane(back, view, time);
    this.drawFloor(back, walk, play, view, time, still);
    this.drawCrossing(back, view, still ? 0 : time, reveal);
    this.drawLand(back, view, time, still);
    if (walk.sheet < 1) {
      this.drawStanding(front, walk, play, view, time, still);
    }
    if (!still && walk.sheet === 0) {
      this.drawWeather(back, front, walk, view, time);
    }
    this.shown.piece = null;
    if (this.stops && walk.sheet > 0) {
      const piece = this.stops.harbour.draw({
        back,
        front,
        view,
        amount: walk.sheet,
        time,
        still,
        hover: this.hover,
      });
      this.shown.piece = piece;
    }
    this.drawNight(back, front, walk, view, time, still);
    this.drawSign(back, front, region, walk, view, time, still);
    if (!still) {
      this.effects.draw(front, view, time);
    }
    this.drawBlooms(back, front, walk, play, view, time, still);
    this.drawVoyage(front, walk, play, view, time, still);
  }

  /** Shadows, prints and everything flat on the ground, below the figures. */
  private drawFloor(
    back: CanvasRenderingContext2D,
    walk: Walk,
    play: Play,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
    this.cats.watch(this.pointed(view), time);
    if (!still) {
      this.cats.step(time, view);
    }
    if (still || walk.front > 850) {
      drawEntrance(back, this.images.spill, view);
      this.cats.drawPrints(back, this.paws, view, time);
      stops?.Owlery.drawShade(back, this.images.owlery, view);
    }
    stops?.archive.drawShade(back, view, walk.front, still);
    stops?.foundry.drawShade(back, view, walk.front, still);
    if (stops) {
      const sands = this.sands(stops, walk, play, view, time, still);
      stops.court.follow(sands, this.effects);
      stops.court.drawFloor(back, sands);
      stops.oasis.drawShade(back, sands);
    }
    const opening = this.opening(walk, view, time, still);
    if (this.meadow.step(opening)) {
      this.castAt = time;
    }
    this.meadow.drawBelow(back, opening);
    this.drawGrass(back, walk, view, time, still);
    this.meadow.drawPicture(back, opening);
    if (view.y < SEAM) {
      // The grass below the picture hangs over its last rows.
      this.drawGrass(back, walk, view, time, still, [SEAM, SEAM + 24]);
    }
    stops?.works.drawShade(back, view);
    if (!still) {
      drawWater(back, this.water, view, walk.front, time);
    }
  }

  /** Leaves, smoke, clouds and butterflies over the figures. */
  private drawWeather(
    back: CanvasRenderingContext2D,
    front: CanvasRenderingContext2D,
    walk: Walk,
    view: View,
    time: number
  ) {
    const { stops } = this;
    drawLeaves(front, this.trees, view, walk.front, time);
    if (stops?.Works.isOutside(view) !== false) {
      drawSmoke(front, this.chimneys, view, walk.front, time);
    }
    drawClouds([back, front], view, time);
    if (this.shown.zone === "meadow" || this.shown.zone === "garden") {
      drawButterflies(front, view, walk.front, this.data.width, time);
    }
  }

  /** What the meadow of the first screen needs to know of the walk. */
  private opening(walk: Walk, view: View, time: number, still: boolean) {
    return {
      view,
      time,
      still,
      front: walk.front,
      pointer: this.pointed(view),
      effects: this.effects,
    };
  }

  /** What the sun court and its oasis need to know of the walk. */
  private sands(
    stops: Stops,
    walk: Walk,
    play: Play,
    view: View,
    time: number,
    still: boolean
  ) {
    return {
      view,
      time,
      still,
      dial: walk.dial,
      front: walk.front,
      isHere: walk.dial > 0,
      isTurned: this.look.turned,
      facing: play.facing,
      side: stops.court.facing,
      pointer: this.pointed(view),
    };
  }

  /** The pointer on the map. */
  private pointed(view: View): Point | null {
    const { hover } = this;
    return hover && [hover[0] + view.x, hover[1] + view.y];
  }

  /** From the court on, the owl shows the world from the side. */
  private drawVoyage(
    front: CanvasRenderingContext2D,
    walk: Walk,
    play: Play,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
    if (!stops) {
      return;
    }
    if (walk.sky === 0 || !stops.voyage.isReady) {
      return;
    }
    const [birdX, birdY] = this.bird ?? this.wizardBox;
    stops.voyage.draw(
      front,
      view,
      {
        amount: walk.sky,
        progress: walk.voyage,
        from: [birdX - view.x, birdY - view.y - 30],
        pointer: this.hover,
        play,
        look: this.look,
        now: this.flying,
        owls: this.plumage(this.look),
      },
      time,
      still
    );
    if (walk.sky > 0.5) {
      this.shown.zone = stops.landAt(walk.voyage).zone;
    }
  }

  /**
   * What a click on the map touches before it becomes a spell: the owl in the
   * sky, a cat, the stone owl, or a candidate, whose number comes back.
   */
  public poke(x: number, y: number, walk: Walk, view: View, time: number) {
    const { stops } = this;
    if (this.pokeStops(x, y, walk, view, time)) {
      return true;
    }
    const purr = this.cats.stroke(x, y, time);
    if (purr) {
      this.effects.burst(purr[0], purr[1], time, {
        count: 12,
        colours: ["#ff7aa8", "#ffc0d6", "#ffffff"],
        speed: 26,
        lift: 34,
        pull: -20,
        life: 1100,
        size: 3,
        spread: [10, 4],
      });
      return true;
    }
    const model = Camp.isOutside(view) ? null : Camp.at(x, y);
    const spot = model && Camp.placeOf(model);
    if (spot && this.camp.isRaised) {
      this.effects.ring(spot[0], spot[1] + 12, time, "#ffe08a", 30);
      this.effects.burst(spot[0], spot[1], time, {
        count: 26,
        colours: ["#fff6c8", "#ffcf5a", "#8fe4ff"],
        speed: 62,
        lift: 46,
      });
      return true;
    }
    if (this.meadow.poke(x, y, view, time, this.effects)) {
      return true;
    }
    if (this.pokeStatue(x, y, time)) {
      return true;
    }
    return stops && walk.distance < this.joinAt + 70 && walk.hatch > 0.5
      ? stops.owlery.at(x, y)
      : null;
  }

  /** The same for what stands at the stops down the road. */
  private pokeStops(
    x: number,
    y: number,
    walk: Walk,
    view: View,
    time: number
  ) {
    const { stops } = this;
    if (!stops) {
      return false;
    }
    if (walk.sky > 0) {
      if (!stops.voyage.cheer(x - view.x, y - view.y, time)) {
        stops.flight.trick();
      }
      return true;
    }
    // The library answers through its own hook; no spell goes off there.
    if (!stops.Archive.isOutside(view) && stops.spotAt(x, y, view.width)) {
      return true;
    }
    if (walk.lens > 0 && stops.mirror.rub(x, y, time)) {
      return true;
    }
    if (walk.dial > 0) {
      this.pokeSands(stops, x, y, view, time);
      return true;
    }
    if (!stops.Works.isOutside(view) && stops.works.poke(x, y, time)) {
      return true;
    }
    return stops.foundry.poke(x, y, view, time, this.effects);
  }

  /** The figures and the table of the court answer through their own hook. */
  private pokeSands(
    stops: Stops,
    x: number,
    y: number,
    view: View,
    time: number
  ) {
    const ring = stops.ringOf(view.width, view.height);
    if (!stops.isCourt(x, y) && stops.figureAt(x, y, ring) === null) {
      stops.oasis.poke(x, y, view, time, this.effects);
    }
  }

  private pokeStatue(x: number, y: number, time: number) {
    const statue = this.kinds.get("owl-statue");
    if (
      statue &&
      x > statue.x &&
      x < statue.x + statue.w &&
      y > statue.y &&
      y < statue.y + statue.h
    ) {
      this.strokedAt = time;
      this.effects.burst(statue.x + 50, statue.y + 20, time, {
        count: 30,
        colours: ["#ffffff", "#ffd65a", "#a6cf3c"],
        speed: 60,
        lift: 60,
        pull: 90,
        life: 1300,
        spread: [40, 16],
      });
      return true;
    }
    return false;
  }

  /** The sleeper opens its eyes for the visitor, and then keeps them on you. */
  private gaze(walk: Walk, view: View, time: number, still: boolean) {
    const statue = this.kinds.get("owl-statue");
    const wake = clamp(1.6 - (this.wakeAt - walk.distance) / 130);
    if (!statue || wake === 0) {
      return 0;
    }
    if (wake < 1) {
      return wake < 0.5 ? 1 : 2;
    }
    if (still) {
      return 6;
    }
    if (time - this.strokedAt < 1500) {
      return 7;
    }
    const wink = time % 4700;
    if (wink < 190) {
      return wink > 60 && wink < 130 ? 1 : 2;
    }
    const at = this.pointed(view) ?? this.wizardBox;
    const dx = at[0] - statue.x - 52;
    const dy = at[1] - statue.y - 47;
    if (Math.abs(dx) < 46 && Math.abs(dy) < 40) {
      return 3;
    }
    if (dy > Math.abs(dx) * 0.8) {
      return 6;
    }
    return dx < 0 ? 4 : 5;
  }

  /** Another palette runs over the village from the ink bottle. */
  private pour(stops: Stops, time: number, still: boolean) {
    this.before = { ...this.before, palette: this.look.palette };
    if (still) {
      stops.wave.skip();
    } else {
      const lane = this.data.props.filter(
        ({ kind, base }) =>
          this.region(base).id === "lane" && !isReplaced(kind, base, stops)
      );
      const places = lane.map(({ x, w, base }): Point => [x + w / 2, base]);
      const area = this.seen ?? { x: 0, y: 0, width: 0, height: 0 };
      stops.wave.start(time, places, area);
      this.effects.ring(...this.well(), time, "#ffbe3e", 150);
      // The wizard sends the ink on its way.
      this.castAt = time;
    }
  }

  /** Another outfit flies to the owl and lands on it. */
  private dress(
    stops: Stops,
    look: Look,
    walk: Walk,
    time: number,
    still: boolean
  ) {
    if (this.look.outfit !== look.outfit) {
      this.wornAt = still ? -Infinity : time;
      this.landsAt =
        still || walk.brew === 0 ? Infinity : time + stops.Dresser.landing;
    }
    if (time >= this.landsAt) {
      this.landsAt = Infinity;
      if (look.outfit !== null) {
        stops.Dresser.land(this.effects, look.outfit, stops.dresser.spot, time);
      }
    }
  }

  /** Answers every change of the look with its own effect. */
  private follow(next: Look, walk: Walk, time: number, still: boolean) {
    const { look: now, stops } = this;
    // The inks come with the stops; until then the village is as drawn.
    const look = stops ? next : { ...next, palette: null };
    if (stops && now.palette !== look.palette) {
      this.pour(stops, time, still);
    }
    if (now.feather !== look.feather) {
      this.before = { ...this.before, feather: now.feather };
      this.dyedAt = still ? -Infinity : time;
      if (!still && walk.sheet === 0 && walk.hatch === 1 && walk.brew === 0) {
        this.splash(look, time);
      }
    }
    if (stops) {
      this.dress(stops, look, walk, time, still);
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

  /** Dye flies off the owl. */
  private splash({ feather }: Look, time: number) {
    const [x, y] = this.bird ?? this.wizardBox;
    const hue = feather ?? 28;
    const colours = [`hsl(${hue} 70% 56%)`, `hsl(${hue} 90% 78%)`];
    this.effects.burst(x, y - 20, time, {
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
  public cast(
    x: number,
    y: number,
    time: number,
    spell = 0,
    extras: CastExtras = {}
  ) {
    const colours = extras.colours ?? SPELL_COLOURS[spell] ?? MAGIC;
    const [fromX, fromY] = this.wizardBox;
    const [owlX, owlY] = this.bird ?? this.wizardBox;
    const start: Point =
      extras.isOwl === true ? [owlX, owlY - 34] : [fromX - 20, fromY - 66];
    const span = Math.hypot(x - start[0], y - start[1]) * 2.4;
    if (extras.isExtra !== true) {
      this.castAt = time;
    }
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
      hasTrail: extras.hasTrail === true,
      onHit: (at) => {
        if (spell === 2) {
          this.effects.ring(x, y, at, colours[1] ?? "", 68);
        }
        this.bloom([x, y], at, spell, extras);
        const count = spell === 0 ? 32 : 16;
        this.effects.burst(x, y, at, {
          count: Math.round(count * (extras.glow ?? 1)),
          colours,
          speed: spell === 2 ? 122 : 66,
          lift: spell === 3 ? 94 : 36,
          pull: spell === 3 ? -40 : 110,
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
        extras.onLand?.(at);
      },
    });
  }

  /** A spell opens on the ground, without a bolt before it. */
  public bloom(
    [x, y]: Point,
    born: number,
    row: number,
    extras: Pick<Bloom, "glow" | "hold" | "isPale"> = {}
  ) {
    const { glow = 1, hold = 0, isPale = false } = extras;
    this.blooms.push({ x, y, born, row, isRaw: false, glow, hold, isPale });
  }

  /** Whether an idol, or the arena, stands where a spell comes down. */
  public isTarget(x: number, y: number) {
    return [...this.data.targets, ARENA].some(
      ([atX, atY]) => Math.abs(x - atX) < 62 && Math.abs(y - atY) < 44
    );
  }

  /** Where a spark jumps from here: the other idols, then the open ground. */
  public others(x: number, y: number, count: number): Point[] {
    const near = this.data.targets.filter(
      ([atX, atY]) => Math.abs(x - atX) > 60 && Math.abs(y - atY) < 90
    );
    const ground: Point[] = [
      [x + 104, y - 6],
      [x - 92, y + 16],
    ];
    return [...near, ...ground].slice(0, count);
  }

  /** The idols take turns; on a low screen the panel covers the second one. */
  private idol(turn: number): Point {
    const { targets } = this.data;
    const free = innerHeight > 1000 ? targets.length : 1;
    return targets[turn % free] ?? ARENA;
  }

  /** The next target of the practice, one spell after the other. */
  public drill(time: number): { x: number; y: number; spell: number } | null {
    if (time < this.castNext) {
      return null;
    }
    this.castNext = time + 1700;
    const turn = Math.floor(time / 1700);
    const [x, y] = this.idol(turn);
    return { x, y, spell: turn % 8 };
  }

  /** Where a pressed skill goes: the arena, a target, or the open road. */
  public aim(walk: Walk, time: number): Point {
    this.castNext = time + 6000;
    if (walk.glare > 0) {
      return ARENA;
    }
    if (walk.duel > 0) {
      return this.idol(Math.floor(time / 700));
    }
    const [x, y] = this.wizardBox;
    return [x + 86, y - 26];
  }

  /** The owl flies a lap around the wizard. */
  public call(time: number) {
    this.calledUntil = time + 5200;
  }

  /** The town works out what the kilns hold; the wizard helps when asked. */
  private fire(
    look: Look,
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
    if (!stops) {
      return;
    }
    const [x, y] = this.wizardBox;
    const isHere = walk.kilns > 0.9 && Math.abs(y - stops.GROUND) < 50;
    this.shown.slots = stops.foundry.follow({
      progress: walk.kilns,
      isRetried: look.retried,
      isHere,
      time,
      still,
      view,
      effects: this.effects,
    });
    const favour = isHere ? stops.foundry.wish(time) : null;
    if (favour) {
      this.castAt = time;
      const { to, colours } = favour;
      this.effects.bolt({
        x: x - 20,
        y: y - 66,
        toX: to[0],
        toY: to[1],
        born: time + CAST_FRAME * 4,
        span: 340,
        colours,
        onHit: (at) => {
          const spark = { count: 22, colours, speed: 60, lift: 30 };
          this.effects.burst(to[0], to[1], at, spark);
        },
      });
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
    // A held atlas frame replaces the live preview without freezing other casts.
    const active = this.blooms.filter(
      ({ born, hold = 0 }) =>
        time - born < Math.max(hold, BLOOM_FRAME * VFX_FRAMES)
    );
    this.blooms = active;
    const visible = [...active];
    if (walk.glare === 1) {
      const [x, y] = ARENA;
      const frame = spellFrame(play, time, still);
      visible.push({
        x,
        y,
        born: time - frame * BLOOM_FRAME,
        row: play.spell,
        isRaw: !play.isClean,
      });
      if (
        !still &&
        play.spellFrame === null &&
        frame === 0 &&
        time - this.castAt > 600
      ) {
        this.castAt = time;
      }
    }
    if (still && walk.duel > 0) {
      // A still page shows the picked spell on the idol beside the wizard.
      const [x, y] = this.data.targets[0] ?? ARENA;
      const born = time - 6 * BLOOM_FRAME;
      visible.push({ x, y, born, row: play.spell, isRaw: false });
    }
    for (const bloom of visible) {
      const age = Math.floor((time - bloom.born) / BLOOM_FRAME);
      const isHeld = (bloom.hold ?? 0) > 0;
      const frame = isHeld ? 1 + (Math.floor(age / 3) % 2) : age;
      if (frame < 0) {
        continue;
      }
      // The blast lights the stones around it, in steps like the art.
      const power =
        [0.1, 0.15, 0.25, 0.4, 0.6, 0.9, 1, 0.8, 0.5, 0.25, 0.1, 0][frame] ?? 0;
      for (const context of [back, front]) {
        context.globalCompositeOperation =
          context === back ? "lighter" : "source-atop";
        for (const [radius, strength] of [
          [96, 0.07],
          [66, 0.09],
          [38, 0.12],
        ] as const) {
          const light = strength * power * (bloom.glow ?? 1);
          context.fillStyle = `rgba(${FLASH[bloom.row]}, ${light})`;
          disc(context, bloom.x - view.x, bloom.y - view.y, radius);
        }
        context.globalCompositeOperation = "source-over";
      }
      this.drawBloom(front, bloom, frame, view);
    }
    if (!still) {
      this.strikes.draw(front, view, time, this.wizardBox);
    }
  }

  private drawBloom(
    context: CanvasRenderingContext2D,
    { x, y, row, isRaw, isPale }: Bloom,
    frame: number,
    view: View
  ) {
    if (isPale === true) {
      // Every second row only: a ghost without half-transparent pixels.
      const left = Math.round(x - view.x - VFX / 2);
      const top = Math.round(y - view.y - VFX_FOOT);
      for (let line = 0; line < VFX; line += 2) {
        context.drawImage(
          this.images.vfx,
          frame * VFX,
          row * VFX + line,
          VFX,
          1,
          left,
          top + line,
          VFX,
          1
        );
      }
      return;
    }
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

  /** The Night Library, with the owl in the colours the visitor gave it. */
  private addArchive(
    actors: Actor[],
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
    if (!stops) {
      return;
    }
    if (stops.Archive.isOutside(view)) {
      return;
    }
    const { owl, feather, outfit } = this.look;
    const isDyed = feather !== null || outfit !== null;
    actors.push(
      ...stops.archive.actors({
        view,
        time,
        still,
        front: walk.front,
        exhibits: this.images.exhibits,
        owls: {
          plain: this.images.owls,
          // Nothing dyed yet: the second Revision brings colours of its own.
          dyed: this.owls(isDyed ? this.look : { ...this.look, feather: 188 }),
          row: owl * 2,
        },
        pointer: this.pointed(view),
      })
    );
  }

  /** The foundry town around the four kilns. */
  private addFoundry(
    actors: Actor[],
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
    if (!stops) {
      return;
    }
    actors.push(
      ...stops.foundry.actors({
        view,
        time,
        still,
        front: walk.front,
        familiars: this.images.familiars,
        effects: this.effects,
        pointer: this.pointed(view),
      })
    );
  }

  /** Where the pointer rests on screen, in art pixels. */
  public point(at: Point | null) {
    this.hover = at;
  }

  /** The brush of the first screen goes over points of the map. */
  public touch(points: Point[]) {
    this.meadow.touch(points);
  }

  /** The pointer has left the window. */
  public lift() {
    this.meadow.lift();
  }

  private static drawGround(
    context: CanvasRenderingContext2D,
    land: { ground: Picture; terrain: Picture },
    view: View,
    front = Number.POSITIVE_INFINITY,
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
    const done = Math.floor(front - 150 - y);
    if (done > 0) {
      const rows = Math.min(height, done);
      context.drawImage(land.terrain, x, first, width, rows, 0, 0, width, rows);
    }
    if (done >= height) {
      return;
    }
    const top = Math.floor((y + Math.max(0, done)) / CELL);
    const bottom = Math.min(
      Math.ceil((y + height) / CELL),
      Math.ceil(front / CELL)
    );
    for (let row = top; row < bottom; row += 1) {
      for (let column = Math.floor(x / CELL); column * CELL < x + width;) {
        const wait = noise(column, row) * 110;
        const age = front - row * CELL - wait;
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
    const { stops } = this;
    const actors: Actor[] = [];
    for (const [index, prop] of this.data.props.entries()) {
      const { kind, x, y, base } = prop;
      const isGone =
        isReplaced(kind, y, stops) ||
        Meadow.isMine(x, base) ||
        stops?.Works.clears(kind, y, view.width) === true;
      if (isGone || isUnseen(prop, view)) {
        continue;
      }
      // What the brush has met stands there already.
      const isMet = !still && this.meadow.hasMet(index);
      const isThere = still || isMet;
      const landed =
        kind === "owl-statue" ? this.meadow.landing(time, still) : 1;
      const t = isThere
        ? landed
        : clamp((walk.front - base - noise(index, 3) * 70) / 70);
      if (t === 0) {
        if (walk.sheet === 0) {
          this.drawSketch(context, prop, view);
        }
        continue;
      }
      const paint = (target: CanvasRenderingContext2D, inner: View) => {
        const skirts = this.skirts[index];
        this.drawProp(target, prop, skirts, t, walk, inner, time, still);
      };
      actors.push({
        base,
        draw: (target) => {
          if (isMet) {
            const isPassed = walk.front > base;
            this.meadow.drawPiece(index, target, view, isPassed, paint);
          } else {
            paint(target, view);
          }
        },
      });
    }
    this.addMirror(actors, walk, view, time, still);
    this.addDresser(actors, walk, view, time, still);
    this.addPeople(actors, walk, view, time, still);
    actors.push(...this.meadow.actors(this.opening(walk, view, time, still)));
    this.addVillage(actors, walk, view, time, still);
    this.addCamp(actors, walk, view, time, still);
    if (!Bridge.isOutside(view)) {
      actors.push(...Bridge.actors(this.images.bridge, view, still ? 0 : time));
    }
    this.addCritters(actors, view, time, still);
    if (stops) {
      const sands = this.sands(stops, walk, play, view, time, still);
      actors.push(
        ...stops.works.actors(view, time),
        ...stops.court.actors(sands, this.images.hero),
        ...stops.oasis.actors(sands, this.effects)
      );
    }
    this.addFoundry(actors, walk, view, time, still);
    this.addArchive(actors, walk, view, time, still);
    if (walk.distance < this.joinAt + 70) {
      this.addCandidates(actors, walk, view, time, still);
    }
    this.addChosen(actors, walk, view, time, still);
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

  /** What a large piece will be, as an outline on the empty field. */
  private drawSketch(
    context: CanvasRenderingContext2D,
    { u, v, w, h, x, y, base }: WorldData["props"][number],
    view: View
  ) {
    // The first screen starts without a trace of what will come.
    if (!this.sketch || w * h <= 7000 || base < SKETCHED) {
      return;
    }
    const left = Math.round(x - view.x);
    const top = Math.round(y - view.y);
    context.globalAlpha = 0.42;
    context.drawImage(this.sketch, u, v, w, h, left, top, w, h);
    context.globalAlpha = 1;
  }

  /** One piece of the baked map; `t` is how far it has landed. */
  private drawProp(
    target: CanvasRenderingContext2D,
    prop: WorldData["props"][number],
    skirts: Skirt[] | undefined,
    t: number,
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { kind, w, h, x, y, base } = prop;
    const hop = still ? 0 : this.hopOf(prop, time);
    const lift = Math.round((1 - settle(t)) * 90) + hop;
    const sway = kind === "golem" ? this.recoil(time) : 0;
    const left = Math.round(x - view.x) + sway;
    const top = Math.round(y - view.y) - lift;
    if (kind === "owl-statue") {
      const eyes = this.gaze(walk, view, time, still);
      const { sleeper } = this.images;
      target.drawImage(sleeper, eyes * w, 0, w, h, left, top, w, h);
      return;
    }
    const { image, ...cut } = this.atlasFor(prop, time);
    if (!still && isPlant(kind)) {
      drawPlant(target, image, { ...prop, ...cut }, left, top, time);
    } else {
      const isHit = kind === "idol" && this.isBurning(x + w / 2, time);
      const { u, v } = isHit ? (this.kinds.get("idol-hit") ?? cut) : cut;
      target.drawImage(image, u, v, w, h, left, top, w, h);
    }
    if (skirts !== undefined && t === 1) {
      const blades = this.bladesAt(x + w / 2, base, time);
      drawSkirt(target, blades, skirts, prop, view, time, still);
    }
  }

  /** Whether a spell burns on an idol. */
  private isBurning(middle: number, time: number) {
    return this.blooms.some(
      ({ x, born }) =>
        Math.abs(x - middle) < 20 &&
        time - born > BLOOM_FRAME * 2 &&
        time - born < BLOOM_FRAME * 6
    );
  }

  /** Shake of the golem after a spell hits it. */
  private recoil(time: number) {
    const past = time - this.struckAt;
    return past < 420
      ? Math.round(Math.sin(past / 28) * 4 * (1 - past / 420))
      : 0;
  }

  /** Pieces of the lane jump as the ink runs under them. */
  private hopOf({ x, w, base }: WorldData["props"][number], time: number) {
    const { stops } = this;
    return stops && this.region(base).id === "lane"
      ? stops.wave.hop([x + w / 2, base], time)
      : 0;
  }

  /** The atlas a prop is drawn from: the lane and the pots change colour. */
  private atlasFor(prop: WorldData["props"][number], time: number) {
    const { stops } = this;
    const { kind, x, w, base, u, v } = prop;
    const { feather } = this.look;
    if (this.region(base).id === "lane") {
      // The new palette runs down the lane from the ink bottle.
      const palette = this.inkAt(x + w / 2, base, time);
      return stops === null || palette === null
        ? { image: this.images.props, u, v }
        : stops.village.pieceOf(prop, palette);
    }
    const image =
      kind === "cauldron" && feather !== null
        ? this.brew(feather)
        : this.images.props;
    return { image, u, v };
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

  /** The owl as drawn beside the visitor's own, under the dye bottles. */
  private addDresser(
    actors: Actor[],
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
    if (!stops) {
      return;
    }
    if (stops.Dresser.isOutside(view)) {
      return;
    }
    actors.push(
      ...stops.dresser.actors({
        view,
        time,
        still,
        owls: this.images.owls,
        owl: this.look.owl,
        feather: this.look.feather,
        dyedAt: walk.brew > 0 ? this.dyedAt : -Infinity,
        arrived: still ? 1 : clamp((walk.front - stops.dresser.spot[1]) / 70),
      })
    );
  }

  /** The frozen mirror on the ridge, with the picture that turns to pixels. */
  private addMirror(
    actors: Actor[],
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
    if (!stops) {
      return;
    }
    if (stops.Mirror.isOutside(view)) {
      return;
    }
    const { mirror } = stops;
    const ridge: Ridge = {
      view,
      time,
      still,
      thaw: walk.thaw,
      isHere: walk.lens > 0,
      pointer: this.pointed(view),
      owls: this.plumage(this.look),
      owl: this.look.owl,
    };
    mirror.follow(ridge, this.effects);
    actors.push(
      {
        base: mirror.base,
        draw: (context) => {
          mirror.draw(context, ridge);
        },
      },
      {
        base: mirror.step[1] + 60,
        draw: (context) => {
          mirror.drawFront(context, ridge);
        },
      }
    );
  }

  /** The painter's cart at the entrance, and the cats that found it. */
  private addVillage(
    actors: Actor[],
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const arrived = still ? 1 : clamp((walk.front - 790) / 70);
    if (arrived > 0) {
      const lift = Math.round((1 - settle(arrived)) * 90);
      const { cats } = this.images;
      actors.push(
        ...entranceActors(this.images.spill, view, still ? 0 : time, lift),
        ...this.cats.actors(cats, view, time, still)
      );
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

  /** Rabbits nibble in the meadow, and now and then a fox trots across. */
  private addCritters(
    actors: Actor[],
    view: View,
    time: number,
    still: boolean
  ) {
    if (view.y > 760) {
      return;
    }
    const add = (
      row: number,
      frame: number,
      x: number,
      y: number,
      isLeft: boolean
    ) => {
      actors.push({
        base: y,
        draw: (context) => {
          context.save();
          context.translate(Math.round(x - view.x), Math.round(y - view.y));
          if (isLeft) {
            context.scale(-1, 1);
          }
          context.fillStyle = "rgba(20, 24, 40, 0.28)";
          context.fillRect(-14, -1, 28, 2);
          const { critters } = this.images;
          context.drawImage(
            critters,
            frame * 64,
            row * 48,
            64,
            48,
            -32,
            row === 0 ? -48 : -45,
            64,
            48
          );
          context.restore();
        },
      });
    };
    for (const [index, [x, y]] of RABBITS.entries()) {
      const turn = still ? 0 : time / 3400 + index * 0.37;
      const isBack = Math.floor(turn) % 2 === 1;
      // Two hops at the end of every rest, there and back again.
      const hop = clamp(((turn % 1) - 0.62) / 0.38) * 2;
      const way = (isBack ? 2 - hop : hop) * 17;
      add(1, Math.floor((hop % 1) * 6), x + way, y, isBack);
    }
    if (still) {
      return;
    }
    for (const [index, y] of [648].entries()) {
      const turn = time / 13_000 + 0.9 + index * 0.5;
      const isBack = Math.floor(turn) % 2 === 1;
      const way = (turn % 1) * 1.5 * (this.data.width + 160) - 80;
      const x = isBack ? this.data.width - way : way;
      add(0, Math.floor(time / 85) % 6, x, y, isBack);
    }
  }

  /** Runs the recipe machine; its flash comes from the wizard's staff. */
  private operate(walk: Walk, view: View, time: number, still: boolean) {
    const { stops } = this;
    if (!stops) {
      return;
    }
    const { works } = stops;
    works.follow(
      {
        view,
        time,
        still,
        isApproved: this.look.approved,
        isHere: walk.sheet === 0 && !stops.Works.isOutside(view),
        owl: this.bird,
        wizard: this.wizardBox,
        pointer: this.pointed(view),
      },
      this.effects
    );
    if (works.isRaising) {
      this.castAt = time;
    }
    this.shown.arrived = works.arrived;
  }

  /** The storyteller's camp; its table and the board show the same piece. */
  private addCamp(
    actors: Actor[],
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    // Without motion the tent would already stand in the first picture.
    if (Camp.isOutside(view) || (still && this.meadow.isAtRest)) {
      return;
    }
    const at = this.pointed(view);
    const found = at && this.camp.isRaised ? Camp.at(...at) : null;
    if (found !== this.modelled) {
      this.modelled = found;
      plotted.setState(() => found);
    }
    actors.push(
      ...this.camp.actors({
        camp: this.images.camp,
        owls: this.plumage({ owl: this.look.owl, feather: null }),
        owl: this.look.owl,
        view,
        time,
        still,
        front: walk.front,
        isHere: Math.abs(walk.distance - this.wakeAt) < 130,
        plotted: plotted.state,
      })
    );
  }

  /** The owl-post tree with the four candidates at work in its hollows. */
  private addCandidates(
    actors: Actor[],
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
    if (!stops) {
      return;
    }
    const t = still ? 1 : clamp((walk.front - stops.owlery.base) / 90);
    if (t === 0 || stops.Owlery.isOutside(view)) {
      return;
    }
    const lift = Math.round((1 - settle(t)) * 120);
    const palette = this.inkAt(420, 1400, time);
    actors.push(
      ...stops.owlery.actors({
        tree: this.tree(palette),
        acts: this.images.acts,
        owls: this.owls(this.look),
        view,
        time,
        still,
        lift,
        hatch: walk.hatch,
        gone: clamp((walk.distance - this.joinAt) / 70),
        kept: this.look.owl,
        late: still ? null : stops.chosen.returning(time),
        isDyed: this.look.feather !== null || this.look.outfit !== null,
        hover: this.pointed(view),
      })
    );
    for (const [index, [x, y]] of this.data.perches.entries()) {
      if (walk.hatch < 0.2 + index * 0.07) {
        this.landed.delete(index);
      } else if (!this.landed.has(index)) {
        this.landed.add(index);
        if (!still) {
          // It pops out of its hollow in a cloud of leaves.
          this.effects.burst(x, y - 30, time, {
            count: 26,
            colours: ["#7fb93a", "#3f8a3c", "#d6e36a", "#ffffff"],
            speed: 74,
            lift: 40,
            pull: 120,
            life: 1100,
            size: 3,
            spread: [18, 10],
          });
        }
      }
    }
  }

  /** The chosen owl beside the wizard, and the light it stands in. */
  private addChosen(
    actors: Actor[],
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
    if (!stops) {
      return;
    }
    const stays = 1 - clamp((walk.distance - this.joinAt) / 70);
    const isOpen = walk.hatch > 0.72 && stays > 0;
    const { owl } = this.look;
    if (stops.chosen.follow(owl, isOpen, view.width, time) && !still) {
      this.castAt = time;
    }
    if (!isOpen) {
      return;
    }
    if (!still) {
      stops.chosen.land(this.effects, time);
    }
    actors.push(
      ...stops.chosen.actors({
        view,
        time,
        still,
        stays,
        above: stops.owlery.base,
        plain: (index) => this.plumage({ owl: index, feather: null }),
      })
    );
  }

  /** The tree stands in the lane, so it wears the palette of the lane. */
  private tree(palette: PaletteId | null) {
    const { stops } = this;
    if (!stops || palette === null) {
      return this.images.owlery;
    }
    const known = this.treed.get(palette);
    if (known) {
      return known;
    }
    const next = repaint(
      this.images.owlery,
      stops.propColours(palette, "owlery").recolour
    );
    this.treed.set(palette, next);
    return next;
  }

  private addWizard(
    actors: Actor[],
    walk: Walk,
    play: Play,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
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
          const side = walk.dial > 0 ? (stops?.court.facing ?? 0) : 0;
          drawCell(context, hero, HERO, side, 5, left - 8, top - 10);
        }
      },
    });
  }

  /** Where the owl wants to be. The scroll decides, never the clock. */
  private owlGoal(
    stops: Stops,
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const [x, y] = this.wizardBox;
    // The stone golem takes the place at his right, so it sits in front.
    const isCramped = this.shown.zone === "cavern";
    // In the foundry the easel stands there, and the owl sits before it.
    const isCrowded = isCramped || Math.abs(y - stops.GROUND) < 40;
    const rest: Point = isCrowded ? [x + 34, y + 25] : [x + 36, y + 1];
    const beside: Point = [x + 30, y - 40];
    const isResting = still || time - this.movedAt > 420;
    let goal = isResting ? rest : beside;
    let isOnGround = isResting;
    const join = clamp((walk.distance - this.joinAt) / 70);
    if (join < 1) {
      const from = stops.chosen.home(this.look.owl);
      goal = [mix(from[0], goal[0], join), mix(from[1], goal[1], join)];
      isOnGround = join === 0;
    }
    if (walk.lens > 0 && stops.mirror.isReady) {
      isOnGround = !stops.mirror.isHolding(time);
      goal = isOnGround ? stops.mirror.step : stops.mirror.middle;
    }
    if (walk.brew > 0) {
      goal = stops.dresser.spot;
      isOnGround = true;
    }
    if (walk.dial > 0) {
      goal = stops.owlSpot(view);
      isOnGround = true;
    }
    if (!still && time < this.calledUntil && walk.sheet === 0) {
      const angle = (this.calledUntil - time) / 420;
      goal = [x + Math.cos(angle) * 74, y - 62 + Math.sin(angle) * 30];
      isOnGround = false;
    }
    if (walk.flight > 0) {
      goal = stops.placeOwl(this.flying, [x + 36, y - 80], [x + 56, y + 3]);
      return { goal, isOnGround: this.flying.clip === "rest" };
    }
    const { seat } = stops.works;
    return seat
      ? { goal: [...seat.at] as Point, isOnGround: true }
      : { goal, isOnGround };
  }

  /** One step of the owl towards its place. */
  private moveOwl(
    goal: Point,
    isPlaced: boolean,
    pace: number,
    past: number,
    still: boolean
  ): Point {
    const from = this.bird ?? goal;
    const isFar = Math.hypot(goal[0] - from[0], goal[1] - from[1]) > 420;
    const ease = still || isFar || isPlaced ? 1 : 1 - Math.exp(-past / pace);
    const next: Point = [
      mix(from[0], goal[0], ease),
      mix(from[1], goal[1], ease),
    ];
    const drift = next[0] - from[0];
    if (Math.abs(drift) > 0.25) {
      this.isLeft = drift < 0;
    }
    this.bird = next;
    return next;
  }

  /** The drawing of the owl: a clip in the sky, or its own way of flying. */
  private poseOwl(
    stops: Stops,
    walk: Walk,
    isOnGround: boolean,
    gap: number,
    time: number,
    still: boolean
  ): Pose {
    if (walk.flight > 0) {
      this.isLeft = false;
      return { clip: this.flying.clip, frame: this.flying.frame, drop: 0 };
    }
    if (still) {
      return { clip: isOnGround ? "rest" : "fly", frame: 0, drop: 0 };
    }
    const swoop = stops.chosen.swoop(time);
    if (swoop) {
      this.wings.settle();
      return swoop.pose;
    }
    return this.wings.follow(time, isOnGround, gap);
  }

  /** The owl is the picture behind the glass until the frost is gone. */
  private staysInGlass(
    stops: Stops,
    walk: Walk,
    [x, y]: Point,
    gap: number,
    time: number,
    still: boolean
  ) {
    const isFrozen =
      walk.lens > 0 && stops.mirror.isReady && stops.mirror.isHolding(time);
    if (!isFrozen || !(this.isInside || still || gap < 14)) {
      this.isInside = false;
      return false;
    }
    if (!this.isInside && !still) {
      this.effects.ring(x, y - 30, time, "#ffffff", 70);
    }
    this.isInside = true;
    this.bird = stops.mirror.step;
    this.wings.settle();
    return true;
  }

  private addOwl(
    actors: Actor[],
    walk: Walk,
    play: Play,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
    if (!stops) {
      return;
    }
    const past = Math.min(100, Math.max(0, time - this.birdAt));
    this.birdAt = time;
    const { room } = stops.skyPlace(view.width, view.height);
    this.flying = stops.flight.follow({ past, still, play, room });
    this.shown.frame = this.flying.marked;
    const { goal, isOnGround } = this.owlGoal(stops, walk, view, time, still);
    const swoop = still ? null : stops.chosen.swoop(time);
    const isHeld = swoop !== null || stops.works.seat?.isFixed === true;
    // It slows down on the last steps to its seat.
    let pace = isOnGround ? 240 : 170;
    if (walk.flight > 0) {
      pace = 60;
    }
    const aim = swoop?.at ?? goal;
    const next = this.moveOwl(aim, isHeld, pace, past, still);
    const gap = Math.hypot(goal[0] - next[0], goal[1] - next[1]);
    if (this.staysInGlass(stops, walk, next, gap, time, still)) {
      return;
    }
    const pose = this.poseOwl(stops, walk, isOnGround, gap, time, still);
    const isSitting = pose.clip === "rest";
    if (walk.sky > 0 && stops.voyage.isReady) {
      // From here on the sky draws it; two of them must never be seen.
      return;
    }
    const { outfit } = this.look;
    if (!still && walk.sheet === 0 && walk.sky === 0) {
      trail(this.effects, outfit, [next[0], next[1] - 40], time);
    }
    // Without motion it holds one pose, whenever the map is painted again.
    const clock = still ? 0 : time;
    const base = this.owlBase(stops, walk, next, isSitting);
    const isFlipped = isSitting
      ? stops.mirror.shakes(time) === true
      : this.isLeft;
    const [, groundY] = this.wizardBox;
    actors.push({
      base,
      draw: (context) => {
        const left = Math.round(next[0] - view.x) - 32;
        const top = Math.round(next[1] - view.y) - 62 + pose.drop;
        if (!isSitting && walk.brew === 0) {
          const shade = Math.round(Math.max(next[1], groundY) - view.y);
          context.fillStyle = "rgba(12, 14, 30, 0.26)";
          context.fillRect(left + 20, shade, 24, 3);
        }
        if (outfit === "lantern") {
          const power = 0.8 + walk.dusk * 1.6;
          stops.drawGlow(context, left + 32, top + 48, clock, power);
        }
        // The dye runs down from the brows to the claws.
        const share = stops.Dresser.soak(time, this.dyedAt);
        const crown = top - ROOM.top;
        const line = crown + Math.round(share * (BIRD + ROOM.top));
        const paint = (look: Look, start: number, end: number, dip = 0) => {
          if (end <= start) {
            return;
          }
          context.save();
          context.beginPath();
          context.rect(
            left - ROOM.side - 8,
            start + dip,
            BIRD + 40,
            end - start
          );
          context.clip();
          if (isFlipped) {
            context.translate(left * 2 + BIRD, 0);
            context.scale(-1, 1);
          }
          const { owl } = look;
          const { clip, frame } = pose;
          const age = still ? Infinity : time - this.wornAt;
          const dressed = { owl, clip, frame, outfit, clock, age };
          drawDressed(context, this.plumage(look), dressed, left, top + dip);
          context.restore();
        };
        if (share < 1) {
          const { feather } = this.before;
          paint({ ...this.look, feather }, line, top + BIRD + 8);
        }
        const { bow } = stops.works;
        const waist = top + 46;
        if (bow > 0 && isSitting) {
          // The upper half comes down over the lower one.
          paint(this.look, waist, top + BIRD + 8);
          paint(this.look, crown, waist, bow);
        } else {
          paint(this.look, crown, share < 1 ? line : top + BIRD + 8);
        }
      },
    });
  }

  /** The ground line of the owl, which sorts it among what stands there. */
  private owlBase(stops: Stops, walk: Walk, [, y]: Point, isSitting: boolean) {
    const { seat } = stops.works;
    if (seat) {
      return seat.base;
    }
    if (walk.distance < this.joinAt + 70) {
      // Between the hollow and its rail, then in front of the whole tree.
      return stops.owlery.base + 1;
    }
    if (walk.lens > 0 || walk.brew > 0 || walk.flight > 0) {
      return this.wizardBox[1] + 90;
    }
    return y + (isSitting ? 1 : 40);
  }

  private drawNight(
    back: CanvasRenderingContext2D,
    front: CanvasRenderingContext2D,
    walk: Walk,
    view: View,
    time: number,
    still: boolean
  ) {
    const { stops } = this;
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
      const lights = [
        ...this.lights,
        ...(stops?.works.lights ?? []),
        ...(context === back ? [glow] : []),
      ];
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
