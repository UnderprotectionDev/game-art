import type { Cut } from "./choices";
import { parse, split } from "./colour";
import { noise } from "./draw";
import type { Picture } from "./images";
import { landColours, palettes, propColours, storeysOf } from "./palettes";
import type { Coat, Material, PaletteId } from "./palettes";
import { repaint, repaintInBands } from "./repaint";
import type { Rows } from "./repaint";
import type { Point, WorldData } from "./route";

type Context = CanvasRenderingContext2D;
type Prop = WorldData["props"][number];

/** A picture and where a piece begins in it. */
interface Piece {
  image: Picture;
  u: number;
  v: number;
}

/** The lane in one palette: its rows of the map, and its grass. */
interface Lane {
  ground: Picture;
  terrain: Picture;
  blades: Picture;
}

const COATS: Coat[] = ["fir", "tree", "bush"];
/** Width of the sheet the pieces of the lane are packed on. */
const SHEET = 1024;
/** Rows around the lane in which its colours mix with the neighbours. */
const SEAM = 60;
/** Row of `blades.webp` that grows in the lane, and its height. */
const TUFTS = { v: 22, h: 22 };
/** Palettes kept painted; each holds about seven megabytes. */
const KEPT = 6;

/** What a season leaves on the ground and on the roofs. */
interface Litter {
  /** Colours of a leaf or petal, with its shade first. */
  colours: (id: PaletteId) => [shade: number, light: number][];
  /** Pieces on the ground, and the share that lies under the trees. */
  count: number;
  share: number;
  /** One in this many places on a roof holds one; 0 leaves roofs clean. */
  roof: number;
}

const pair = (ramp: number[], step: number): [number, number] => [
  ramp[step - 1] ?? 0,
  ramp[step] ?? 0,
];

const LITTER: Partial<Record<PaletteId, Litter>> = {
  autumn: {
    colours: (id) => {
      const { tree, bush } = palettes[id].ramps;
      return [pair(tree, 3), pair(tree, 4), pair(bush, 3), pair(bush, 4)];
    },
    count: 1500,
    share: 0.7,
    roof: 60,
  },
  cherry: {
    colours: (id) => {
      const { tree } = palettes[id].ramps;
      return [pair(tree, 4), pair(tree, 5), pair(tree, 5)];
    },
    count: 1500,
    share: 0.72,
    roof: 54,
  },
  farm: {
    colours: (id) => {
      const { flower } = palettes[id].ramps;
      return [pair(flower, 6), pair(flower, 6), pair(flower, 3)];
    },
    count: 190,
    share: 0.1,
    roof: 0,
  },
  lagoon: {
    colours: (id) => {
      const { flower, bush } = palettes[id].ramps;
      return [pair(flower, 3), pair(bush, 3), pair(flower, 6)];
    },
    count: 170,
    share: 0.2,
    roof: 0,
  },
  moon: {
    colours: (id) => [pair(palettes[id].ramps.flower, 4)],
    count: 190,
    share: 0.35,
    roof: 0,
  },
};

/** Puddles of a warm shower: middle and half width on the map. */
export const RAIN: [x: number, y: number, half: number][] = [
  [352, 1016, 17],
  [404, 925, 15],
  [272, 914, 13],
  [296, 1030, 20],
  [440, 1008, 19],
  [150, 1018, 21],
  [84, 1006, 11],
  [286, 1108, 23],
  [262, 1178, 14],
  [506, 985, 10],
  [310, 1246, 21],
  [200, 1296, 17],
  [430, 1226, 19],
  [344, 1330, 16],
  [276, 1420, 22],
];

const css = (colour: number | undefined) =>
  `#${(colour ?? 0).toString(16).padStart(6, "0")}`;

/** A flat pool of rain with the sky in it. */
function drawPuddle(
  context: Context,
  id: PaletteId,
  place: Point,
  half: number
) {
  const { ramps, ink } = palettes[id];
  const [x, y] = place;
  const tall = Math.round(half * 0.42);
  for (const [grown, colour, lift] of [
    [1, ink[1], 0],
    [0, ramps.water[1], 1],
    [-2, ramps.water[2], 1],
    [-7, ramps.water[3], 0],
  ] as const) {
    context.fillStyle = css(colour);
    const high = tall + Math.sign(grown) - (grown < -1 ? 1 : 0);
    for (let row = -high; row <= high; row += 1) {
      const wave = Math.round(noise(x + Math.floor(row / 2), half) * 5) - 2;
      const wide =
        Math.round((half + grown) * Math.sqrt(1 - (row / (high + 0.6)) ** 2)) +
        wave;
      // The bright patch only lies in the upper half.
      if (wide > 1 && (grown > -7 || row < 0)) {
        context.fillRect(x - wide, y + row + lift, wide * 2, 1);
      }
    }
  }
  context.fillStyle = css(ramps.water[5]);
  context.fillRect(x - Math.round(half * 0.5), y - tall + 3, 5, 1);
  context.fillRect(x - Math.round(half * 0.5) + 7, y - tall + 3, 2, 1);
}

/** Snow settles on every edge that lies open to the sky. */
function settleSnow(
  data: Uint8ClampedArray,
  spots: Uint8Array,
  width: number,
  height: number,
  least: number
) {
  const [top, under] = parse("ffffff c4d8ee");
  for (let x = 0; x < width; x += 1) {
    const deep = least + Math.round(noise(Math.floor(x / 4), width) * least);
    let isOpen = true;
    let left = 0;
    for (let y = 0; y < height; y += 1) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) {
        isOpen = true;
        continue;
      }
      if (isOpen) {
        // The outline stays, the snow lies on the first rows below it.
        isOpen = false;
        left = y > height * 0.86 ? 0 : deep + 1;
        continue;
      }
      if (spots[y * width + x] === 3) {
        // Glass and flame stay free.
        left = 0;
      }
      if (left > 0) {
        left -= 1;
        const [r = 0, g = 0, b = 0] = split((left > 0 ? top : under) ?? 0);
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
    }
  }
}

function plot(
  data: Uint8ClampedArray,
  width: number,
  [x, y]: Point,
  colour: number
) {
  const i = (y * width + x) * 4;
  if (x >= 0 && x < width && i >= 0 && i < data.length && data[i + 3] === 255) {
    const [r = 0, g = 0, b = 0] = split(colour);
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}

/** Berries in the crown, or fallen leaves on the shingles. */
function sprinkle(
  data: Uint8ClampedArray,
  id: PaletteId,
  { w, h }: Cut,
  spots: Uint8Array
) {
  const { flower } = palettes[id].ramps;
  const litter = LITTER[id];
  const colours = litter?.colours(id) ?? [];
  for (let y = 2; y < h - 3; y += 1) {
    for (let x = 2; x < w - 3; x += 1) {
      const spot = spots[y * w + x] ?? 0;
      const chance = noise(x * 3 + w, y * 7 + h);
      if (spot === 1 && litter && litter.roof > 0 && chance < 1 / litter.roof) {
        const [shade, light] = colours[(x + y) % colours.length] ?? [0, 0];
        for (let across = 0; across < 3; across += 1) {
          plot(data, w, [x + across, y], light);
        }
        plot(data, w, [x + 1, y - 1], light);
        plot(data, w, [x + 1, y + 1], shade);
        plot(data, w, [x + 2, y + 1], shade);
      }
      if (spot === 2 && x % 9 === 0 && y % 8 === 0 && chance < 0.6) {
        const at: Point = [x + Math.round(chance * 6), y + (x % 5)];
        for (const [dx, dy, step] of [
          [0, 0, 5],
          [1, 0, 3],
          [0, 1, 3],
          [1, 1, 3],
          [2, 1, 2],
          [1, 2, 1],
        ] as const) {
          plot(data, w, [at[0] + dx, at[1] + dy], flower[step] ?? 0);
        }
      }
    }
  }
}

/** Palettes with fruit in the crowns, and the coats that bear it. */
const FRUIT: Partial<Record<PaletteId, string[]>> = {
  farm: ["tree", "bush"],
  frost: ["bush"],
};

/** What may lie on a pixel: 1 leaves, 2 berries, 3 nothing, for it glows. */
function spotOf(material: Material | "ink", fruit: Coat | null) {
  if (material === "roof" || material === "shop") {
    return 1;
  }
  if (material === "light") {
    return 3;
  }
  return material === fruit ? 2 : 0;
}

/** Paints one piece of the lane, with what the season leaves on it. */
export function paintPiece(
  props: Picture,
  { u, v, w, h }: Cut,
  kind: string,
  id: PaletteId,
  coat: Coat = "bush"
) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return canvas;
  }
  context.drawImage(props, u, v, w, h, 0, 0, w, h);
  if (id === "academy") {
    return canvas;
  }
  const pixels = context.getImageData(0, 0, w, h);
  const { data } = pixels;
  const spots = new Uint8Array(w * h);
  const bears = FRUIT[id]?.includes(coat) === true;
  const { eaves, foot } = storeysOf(kind, h);
  let { recolour, materialAt } = propColours(id, kind, coat);
  let known = new Map<number, [number[], number]>();
  for (let i = 0; i < data.length; i += 4) {
    const row = i / 4 / w;
    if (row === eaves || row === foot) {
      const storey = row === foot ? "foot" : "front";
      ({ recolour, materialAt } = propColours(id, kind, coat, storey));
      known = new Map();
    }
    if (data[i + 3] === 0) {
      continue;
    }
    const [r = 0, g = 0, b = 0] = data.subarray(i, i + 3);
    const key = r * 65_536 + g * 256 + b;
    let paint = known.get(key);
    if (!paint) {
      paint = [
        recolour(r, g, b),
        spotOf(materialAt(r, g, b), bears ? coat : null),
      ];
      known.set(key, paint);
    }
    const [colour, spot] = paint;
    data[i] = colour[0] ?? r;
    data[i + 1] = colour[1] ?? g;
    data[i + 2] = colour[2] ?? b;
    spots[i / 4] = spot;
  }
  sprinkle(data, id, { u, v, w, h }, spots);
  if (id === "frost") {
    settleSnow(data, spots, w, h, kind === "street-lamp" ? 1 : 2);
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

/** Runs work that is cut into small shares in one go. */
function finish<Result>(work: Generator<void, Result>) {
  let step = work.next();
  while (step.done !== true) {
    step = work.next();
  }
  return step.value;
}

/** The village of the lane, painted anew in every palette. */
export class Village {
  private readonly props: Picture;
  private readonly rows: Rows;
  private readonly places = new Map<string, Point>();
  private readonly pieces: { cut: Cut; kind: string; at: Point; coat: Coat }[] =
    [];
  private readonly trees: Point[] = [];
  private readonly coats = new Map<string, number>();
  private readonly sheets = new Map<PaletteId, Picture>();
  private readonly lanes = new Map<PaletteId, Lane>();
  private height = 0;

  public constructor(data: WorldData, props: Picture) {
    this.props = props;
    const index = data.regions.findIndex(({ id }) => id === "lane");
    const top = (data.regions[index]?.top ?? 0) - SEAM;
    const end = (data.regions[index + 1]?.top ?? data.height) + SEAM;
    this.rows = { top, height: end - top };
    const lane = data.props.filter(
      ({ base }) => base >= top + SEAM && base < end - SEAM
    );
    this.pack(lane);
  }

  /** A whole tree of the lane, for the previews. */
  public get tree(): Cut | undefined {
    return this.pieces
      .filter(({ kind }) => kind === "fir")
      .toSorted((a, b) => b.cut.w * b.cut.h - a.cut.w * a.cut.h)[0]?.cut;
  }

  /** Rows of the map that change with the palette. */
  public get band() {
    return this.rows;
  }

  /** Whether a row of the map changes with the palette. */
  public holds(y: number) {
    return y >= this.rows.top && y <= this.rows.top + this.rows.height;
  }

  private static key({ u, v }: { u: number; v: number }, coat: Coat) {
    return `${u}/${v}/${coat}`;
  }

  /** Lays every piece out once, and every tree once per coat. */
  private pack(lane: Prop[]) {
    let x = 0;
    let y = 0;
    let tall = 0;
    for (const prop of lane) {
      const { kind, u, v, w, h } = prop;
      if (kind === "fir") {
        this.coats.set(`${prop.x}/${prop.y}`, this.trees.length);
        this.trees.push([prop.x + w / 2, prop.base]);
      }
      for (const coat of kind === "fir" ? COATS : (["bush"] as const)) {
        const key = Village.key(prop, coat);
        if (this.places.has(key)) {
          continue;
        }
        if (x + w > SHEET) {
          x = 0;
          y += tall;
          tall = 0;
        }
        this.places.set(key, [x, y]);
        this.pieces.push({ cut: { u, v, w, h }, kind, at: [x, y], coat });
        x += w;
        tall = Math.max(tall, h);
      }
    }
    this.height = y + tall;
  }

  /** Where a prop of the lane is found in a palette. */
  public pieceOf(prop: Prop, id: PaletteId): Piece {
    const { mix } = palettes[id];
    const turn = this.coats.get(`${prop.x}/${prop.y}`);
    const coat =
      turn === undefined ? "bush" : (mix[turn % mix.length] ?? "fir");
    const [u, v] = this.places.get(Village.key(prop, coat)) ?? [0, 0];
    return { image: this.sheet(id), u, v };
  }

  private *paintSheet(id: PaletteId) {
    const canvas = document.createElement("canvas");
    canvas.width = SHEET;
    canvas.height = this.height;
    const context = canvas.getContext("2d");
    for (const [index, { cut, kind, at, coat }] of this.pieces.entries()) {
      context?.drawImage(paintPiece(this.props, cut, kind, id, coat), ...at);
      if (index % 8 === 7) {
        yield;
      }
    }
    this.sheets.set(id, canvas);
    return canvas;
  }

  private sheet(id: PaletteId): Picture {
    return this.sheets.get(id) ?? finish(this.paintSheet(id));
  }

  /**
   * Paints everything a palette needs, so a click has nothing to wait for.
   * @yields {void} After every small share of the work.
   */
  public *prepare(id: PaletteId, land: Lane) {
    if (!this.sheets.has(id)) {
      yield* this.paintSheet(id);
    }
    if (!this.lanes.has(id)) {
      yield* this.paintLane(id, land);
    }
  }

  public lane(id: PaletteId, land: Lane): Lane {
    const known = this.lanes.get(id);
    if (known) {
      // The one in use stays the youngest.
      this.lanes.delete(id);
      this.lanes.set(id, known);
      return known;
    }
    return finish(this.paintLane(id, land));
  }

  /**
   * Paints the ground of the lane. Its seams with the next regions are ragged,
   * so only colours that the middle of the lane holds change.
   * @yields {void} After every band.
   */
  private *paintLane(id: PaletteId, { ground, terrain, blades }: Lane) {
    const colours = landColours(id);
    const { top, height } = this.rows;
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
      ground: yield* repaintInBands(ground, recolour, this.rows),
      terrain: yield* repaintInBands(terrain, recolour, this.rows),
      blades: Village.paintBlades(blades, id),
    };
    this.strew(lane, id);
    this.lanes.set(id, lane);
    const [oldest] = this.lanes.keys();
    if (this.lanes.size > KEPT && oldest !== undefined) {
      this.lanes.delete(oldest);
      this.sheets.delete(oldest);
    }
    return lane;
  }

  /** The grass sheet, with the one row that grows in the lane repainted. */
  private static paintBlades(blades: Picture, id: PaletteId) {
    const canvas = document.createElement("canvas");
    canvas.width = blades.width;
    canvas.height = blades.height;
    const context = canvas.getContext("2d");
    const row = repaint(blades, landColours(id), {
      top: TUFTS.v,
      height: TUFTS.h,
    });
    context?.drawImage(blades, 0, 0);
    context?.clearRect(0, TUFTS.v, blades.width, TUFTS.h);
    context?.drawImage(row, 0, TUFTS.v);
    return canvas;
  }

  /** What the season leaves on the lawn and on the road. */
  private strew({ ground, terrain }: Lane, id: PaletteId) {
    const road =
      terrain instanceof HTMLCanvasElement ? terrain.getContext("2d") : null;
    const lawn =
      ground instanceof HTMLCanvasElement ? ground.getContext("2d") : null;
    if (!road || !lawn) {
      return;
    }
    const { top, height } = this.rows;
    if (id === "rain") {
      for (const [x, y, half] of RAIN) {
        drawPuddle(road, id, [x, y - top], half);
      }
    }
    if (id === "dunes") {
      Village.ripple(lawn, ground.width, height);
    }
    const litter = LITTER[id];
    if (!litter) {
      return;
    }
    const colours = litter.colours(id);
    const free = height - SEAM * 3;
    for (let index = 0; index < litter.count; index += 1) {
      const tree = this.trees[index % this.trees.length] ?? [0, 0];
      const isUnder = noise(index, 61) < litter.share;
      const angle = noise(index, 62) * Math.PI * 2;
      const reach = Math.sqrt(noise(index, 63)) * 62;
      const x = isUnder
        ? tree[0] + Math.cos(angle) * reach
        : noise(index, 64) * ground.width;
      const y = isUnder
        ? tree[1] - top + Math.sin(angle) * reach * 0.42 + 4
        : SEAM * 1.5 + noise(index, 65) * free;
      if (y < SEAM * 1.5 || y > height - SEAM * 1.5) {
        continue;
      }
      const [shade, light] = colours[index % colours.length] ?? [0, 0];
      Village.drop(road, [Math.round(x), Math.round(y)], index, shade, light);
    }
  }

  /** One leaf, petal or daisy in one of three shapes. */
  private static drop(
    context: Context,
    [x, y]: Point,
    index: number,
    shade: number,
    light: number
  ) {
    const shape = index % 4;
    if (shape === 3) {
      // A big one with its stalk.
      context.fillStyle = css(shade);
      context.fillRect(x - 1, y + 1, 4, 1);
      context.fillRect(x + 3, y + 2, 1, 1);
      context.fillStyle = css(light);
      context.fillRect(x, y - 1, 2, 1);
      context.fillRect(x - 1, y, 4, 1);
      return;
    }
    context.fillStyle = css(shade);
    context.fillRect(x + (shape === 1 ? 0 : 1), y + 1, 2, 1);
    context.fillStyle = css(light);
    context.fillRect(x, y, shape === 2 ? 3 : 2, 1);
    if (shape === 1) {
      context.fillRect(x + 1, y - 1, 1, 1);
    }
  }

  /** Lines that the wind draws into the sand. */
  private static ripple(context: Context, width: number, height: number) {
    const { grass } = palettes.dunes.ramps;
    for (let index = 0; index < 150; index += 1) {
      const x = Math.round(noise(index, 71) * width);
      const y = Math.round(SEAM * 1.5 + noise(index, 72) * (height - SEAM * 3));
      const wide = 12 + Math.round(noise(index, 73) * 26);
      for (let step = 0; step < wide; step += 1) {
        const lift = Math.round(Math.sin(step / 5 + index) * 1.4);
        context.fillStyle = css(grass[2]);
        context.fillRect(x + step, y + lift, 1, 1);
        context.fillStyle = css(grass[4]);
        context.fillRect(x + step, y + lift + 1, 1, 1);
      }
    }
  }
}
