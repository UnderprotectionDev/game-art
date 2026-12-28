// Throwaway state workbench: what the Tilesets screens show in Paper.
import buildHills from "../../tilesets/assets/build-hills.png?inline";
import extraTiles from "../../tilesets/assets/extra-tiles.png?inline";
import tiles47 from "../../tilesets/assets/tiles-47.png?inline";
import type {
  PlatformCandidate,
  PlatformSet,
  Picture,
  RailItem,
  RailStatus,
  SetCheck,
  TextureReviewModel,
  TileAtlas,
  TileFact,
  TileLayout,
  TilesetDraft,
} from "../../tilesets/ui/tileset-models";
import extraStrip from "../images/tilesets/extra-strip.png?inline";
import grassBright from "../images/tilesets/grass-bright.png?inline";
import grassCalm from "../images/tilesets/grass-calm.png?inline";
import grassDirt from "../images/tilesets/grass-dirt-map.png?inline";
import grassPrepared from "../images/tilesets/grass-prepared.png?inline";
import grassSource from "../images/tilesets/grass-source.png?inline";
import platformTiles from "../images/tilesets/platform-tiles.png?inline";
import repeatBefore from "../images/tilesets/repeat-before.png?inline";
import stoneSnow from "../images/tilesets/stone-snow-map.png?inline";

const ground = (rows: string[]): TileLayout =>
  rows.map((row) =>
    row.split(" ").map((cell) => (cell === "0" ? null : Number(cell)))
  );

const sample23 = ground([
  "0 0 0 1 2 0 1 3 3 3 3 2",
  "0 0 0 4 5 6 7 8 9 10 11 12",
  "1 3 3 13 0 14 15 0 14 10 15 0",
  "16 8 8 17 3 18 19 20 21 8 22 0",
  "0 0 0 16 8 8 8 12 0 0 23 2",
  "0 0 0 0 0 0 0 0 0 0 16 12",
]);
const shuffled23 = ground([
  "0 1 2 0 0 0 0 0 0 1 2 0",
  "1 7 5 6 3 3 3 3 20 21 17 2",
  "16 22 0 14 11 8 9 10 15 0 4 12",
  "0 23 3 18 15 0 14 10 19 3 13 0",
  "0 14 10 10 19 3 18 10 11 8 17 2",
  "0 16 8 8 8 8 8 8 12 0 16 12",
]);
const sample47 = ground([
  "29 31 35 27 0 24 0 0 0 0 24 0 1 2 0 29 31 27 0 25 0 0 26 27",
  "28 0 32 0 24 0 0 0 0 0 0 0 14 46 31 34 0 0 26 39 27 0 0 0",
  "0 0 23 2 0 0 0 26 30 0 25 0 14 15 0 0 0 24 0 32 0 0 1 2",
  "24 0 16 12 0 26 27 0 23 3 41 31 45 19 20 27 0 0 29 34 0 1 7 12",
  "0 0 0 0 24 0 0 1 18 10 15 0 14 10 15 0 25 0 32 0 29 21 12 0",
  "25 0 0 0 0 24 0 14 10 11 5 31 21 8 43 31 40 3 44 20 34 0 0 24",
  "23 2 0 24 0 0 1 7 8 12 0 0 0 0 28 0 16 47 8 22 0 25 0 0",
  "16 22 0 0 25 0 4 12 0 0 0 25 0 0 0 0 0 32 0 23 20 34 0 25",
  "0 33 30 0 33 31 34 0 29 27 0 33 6 2 0 25 0 36 31 21 22 0 1 13",
  "25 0 32 0 0 0 0 26 37 0 0 0 16 17 3 44 3 13 0 0 36 31 42 12",
  "33 31 39 27 0 24 0 0 28 0 0 24 0 16 8 8 9 15 0 26 37 0 32 0",
  "0 0 28 0 0 0 24 0 0 24 0 0 24 0 0 0 16 5 27 0 33 31 38 27",
]);
const shuffled47 = ground([
  "0 26 31 30 0 25 0 24 0 26 35 31 6 3 2 0 24 0 0 0 0 24 0 0",
  "0 0 0 36 31 39 27 0 0 0 28 0 14 10 46 27 0 1 3 2 0 0 0 25",
  "25 0 0 32 0 28 0 29 27 0 0 0 14 10 15 0 26 42 8 22 0 0 26 37",
  "23 3 3 44 2 0 0 32 0 25 0 0 14 11 5 30 0 28 0 28 0 25 0 28",
  "16 47 8 47 12 0 0 36 31 40 3 3 18 15 0 23 2 0 0 0 1 41 27 0",
  "0 28 0 32 0 24 0 32 0 16 8 8 8 43 31 45 15 0 1 3 7 12 0 25",
  "24 0 0 36 27 0 29 34 0 0 0 0 0 28 0 14 15 0 16 9 15 0 0 28",
  "0 0 1 13 0 26 37 0 0 0 0 26 30 0 26 21 22 0 0 14 19 3 2 0",
  "0 0 16 17 2 0 36 31 31 31 27 0 33 30 0 0 28 0 0 16 8 8 22 0",
  "26 30 0 4 12 0 32 0 0 0 0 0 0 32 0 24 0 26 30 0 0 0 32 0",
  "0 23 20 34 0 1 13 0 0 0 29 31 31 37 0 0 24 0 28 0 26 35 38 27",
  "0 16 12 0 0 16 5 31 27 0 28 0 0 28 0 24 0 0 0 24 0 28 0 0",
]);

// Tile 1 first.
const descriptions = [
  "Open on the top and left, ground on the other two sides",
  "Open on the top and right, ground on the other two sides",
  "Open on the top, ground on the other three sides",
  "Open on the left, ground on the other three sides, open at the lower right corner",
  "Open on the bottom, ground on the other three sides, open at the upper right corner",
  "Open on the top, ground on the other three sides, open at the lower left corner",
  "Ground on every side, open at the lower right and upper left corners",
  "Open on the bottom, ground on the other three sides",
  "Ground on every side, open at the lower left corner",
  "Solid ground",
  "Ground on every side, open at the lower right corner",
  "Open on the right and bottom, ground on the other two sides",
  "Open on the right, ground on the other three sides, open at the upper left corner",
  "Open on the left, ground on the other three sides",
  "Open on the right, ground on the other three sides",
  "Open on the bottom and left, ground on the other two sides",
  "Ground on every side, open at the upper right and lower left corners",
  "Ground on every side, open at the upper left corner",
  "Ground on every side, open at the upper right corner",
  "Open on the top, ground on the other three sides, open at the lower right corner",
  "Open on the bottom, ground on the other three sides, open at the upper left corner",
  "Open on the right, ground on the other three sides, open at the lower left corner",
  "Open on the left, ground on the other three sides, open at the upper right corner",
  "Open on every side",
  "Open on the top, right and left, ground on the bottom",
  "Open on the top, bottom and left, ground on the right",
  "Open on the top, right and bottom, ground on the left",
  "Open on the right, bottom and left, ground on the top",
  "Open on the top and left, ground on the other two sides, open at the lower right corner",
  "Open on the top and right, ground on the other two sides, open at the lower left corner",
  "Open on the top and bottom, ground on the other two sides",
  "Open on the right and left, ground on the other two sides",
  "Open on the bottom and left, ground on the other two sides, open at the upper right corner",
  "Open on the right and bottom, ground on the other two sides, open at the upper left corner",
  "Open on the top, ground on the other three sides, open at the lower right and lower left corners",
  "Open on the left, ground on the other three sides, open at the upper right and lower right corners",
  "Open on the right, ground on the other three sides, open at the lower left and upper left corners",
  "Open on the bottom, ground on the other three sides, open at the upper right and upper left corners",
  "Ground on every side, open at the upper right, lower right, lower left and upper left corners",
  "Ground on every side, open at the upper right, lower left and upper left corners",
  "Ground on every side, open at the upper right, lower right and upper left corners",
  "Ground on every side, open at the lower right, lower left and upper left corners",
  "Ground on every side, open at the upper right, lower right and lower left corners",
  "Ground on every side, open at the upper right and upper left corners",
  "Ground on every side, open at the lower left and upper left corners",
  "Ground on every side, open at the upper right and lower right corners",
  "Ground on every side, open at the lower right and lower left corners",
];
const facts: TileFact[] = descriptions.map((description, index) => ({
  number: index + 1,
  description,
}));

export const atlas23: TileAtlas = {
  src: platformTiles,
  width: 812,
  height: 132,
  tile: { width: 64, height: 64 },
  pitch: 68,
  columns: 12,
};
export const atlas47: TileAtlas = {
  src: tiles47,
  width: 712,
  height: 352,
  tile: { width: 64, height: 64 },
  pitch: 72,
  columns: 10,
};

export const hills: PlatformSet = {
  name: "Forest hills",
  tiles: facts.slice(0, 23),
  sample: sample23,
  shuffled: shuffled23,
};
export const thinHills: PlatformSet = {
  name: "Forest hills",
  tiles: facts,
  sample: sample47,
  shuffled: shuffled47,
};

const joins = 144;
export const passes: SetCheck = { state: "complete", joins };
export const breaks: SetCheck = {
  state: "breaks",
  joins,
  breaks: [
    { tile: 18, neighbour: 19, side: "right" },
    { tile: 9, neighbour: 14, side: "below" },
  ],
};
export const missing: SetCheck = {
  state: "missing",
  missing: [
    {
      tile: 14,
      reason:
        "Walls open on the left need it. Tiles 1 and 16 each hold half of it, so this Mac can put it together.",
      fillable: true,
    },
  ],
};
export const filled: SetCheck = {
  state: "filled",
  joins,
  tile: 14,
  origin: "Top half from tile 16, bottom half from tile 1",
  from: "C-404",
};
const extraPicture = { width: 384, height: 424 };
export const extended: SetCheck = {
  state: "extended",
  joins,
  from: "C-401",
  top: 3,
  solid: 3,
  before: { ...extraPicture, src: repeatBefore },
  after: { ...extraPicture, src: extraTiles },
  atlas: {
    src: extraStrip,
    width: 568,
    height: 64,
    tile: { width: 64, height: 64 },
    pitch: 72,
    columns: 8,
  },
  strips: [
    { label: "Top", tiles: [1, 2, 3, 4] },
    { label: "Solid ground", tiles: [5, 6, 7, 8] },
  ],
};

export const platformCandidate = (
  slot: string,
  label: string,
  cover: number,
  check: SetCheck = passes,
  atlas: TileAtlas = atlas23
): PlatformCandidate => ({
  state: "ready",
  slot,
  id: label,
  label,
  atlas,
  cover,
  check,
});

const grass = (src: string): Picture => ({ src, width: 64, height: 64 });
const seams = {
  leftToRight: { source: 64, prepared: 0 },
  topToBottom: { source: 64, prepared: 0 },
};
export const grassReview: TextureReviewModel = {
  name: "Short forest grass",
  size: { width: 64, height: 64 },
  repeats: "every",
  selectedId: "C-312",
  slots: [
    ["S1", "C-312", grassPrepared],
    ["S2", "C-313", grassCalm],
    ["S3", "C-314", grassBright],
    ["S4", "C-315", grassSource],
  ].map(([slot, label, src]) => ({
    state: "ready",
    slot,
    id: label,
    label,
    source: grass(grassSource),
    prepared: grass(src),
    current: true,
    seams,
    landmark: "the flowers",
  })),
};

export const newHills: TilesetDraft = {
  kind: "platform",
  platform: {
    surface: "Short mossy grass, hanging roots",
    inside: "Brown soil with small stones",
    build: "hills",
  },
  texture: {
    ground: "Forest floor with short grass and a few fallen leaves",
    repeats: "every",
  },
  output: {
    tileSize: "64",
    customSize: "48",
    artType: "pixelArt",
    styleId: "ormanci",
    candidates: 4,
  },
};
export const styles = [
  { id: "ormanci", label: "Ormancı pixel · Forest 24 locked" },
  { id: "", label: "No style" },
];

const map = { width: 1472, height: 640, scale: 0.5, x: -330, y: -60 };
export const savedItems: RailItem[] = [
  {
    id: "grass",
    name: "Short forest grass",
    kind: "texture",
    size: { width: 64, height: 64 },
    thumbnail: { ...grass(grassPrepared), scale: 0.75 },
    status: { state: "review", count: 4 },
  },
  {
    id: "dirt",
    name: "Grass Dirt",
    kind: "terrain",
    tiles: 32,
    thumbnail: { ...map, src: grassDirt },
    status: { state: "breaks", tiles: 1 },
  },
  {
    id: "snow",
    name: "Stone Snow",
    kind: "terrain",
    tiles: 32,
    thumbnail: { ...map, src: stoneSnow },
    status: { state: "approved" },
  },
];
const toReview: RailStatus = { state: "review", count: 4 };
export const hillsItem = (
  status: RailStatus = toReview,
  tiles = 23
): RailItem => ({
  id: "hills",
  name: "Forest hills",
  kind: "platform",
  tiles,
  thumbnail:
    status.state === "draft"
      ? null
      : { src: buildHills, width: 256, height: 192, scale: 0.25, x: -14 },
  status,
});
export const floorItem: RailItem = {
  id: "floor",
  name: "Forest floor",
  kind: "texture",
  size: { width: 64, height: 64 },
  thumbnail: null,
  status: { state: "draft" },
};
