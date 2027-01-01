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
  TilesetDraft,
} from "../../tilesets/ui/tileset-models";
import { platformSets } from "../../tilesets/ui/tileset-tiles";
import extraStrip from "../images/tilesets/extra-strip.png?inline";
import grassBright from "../images/tilesets/grass-bright.png?inline";
import grassCalm from "../images/tilesets/grass-calm.png?inline";
import grassDirt from "../images/tilesets/grass-dirt-map.png?inline";
import grassPrepared from "../images/tilesets/grass-prepared.png?inline";
import grassSource from "../images/tilesets/grass-source.png?inline";
import platformTiles from "../images/tilesets/platform-tiles.png?inline";
import repeatBefore from "../images/tilesets/repeat-before.png?inline";
import stoneSnow from "../images/tilesets/stone-snow-map.png?inline";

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
  ...platformSets[23],
};
export const thinHills: PlatformSet = {
  name: "Forest hills",
  ...platformSets[47],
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
        "Walls open on the left need it. Tiles 1 and 16 each hold half of it, so this device can put it together.",
      fillable: true,
    },
  ],
};
export const filled: SetCheck = {
  state: "filled",
  joins,
  tiles: [
    { tile: 14, origin: "Top half from tile 16, bottom half from tile 1" },
  ],
};
const extraPicture = { width: 384, height: 424 };
export const extended: SetCheck = {
  state: "extended",
  joins,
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
  atlas: TileAtlas = atlas23,
  made?: PlatformCandidate["made"]
): PlatformCandidate => ({
  state: "ready",
  slot,
  id: label,
  label,
  atlas,
  cover,
  check,
  made,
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
    seams,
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
  terrain: { upper: "", lower: "" },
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
    name: "Grass on dirt",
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
