import type {
  GodotAtlasPlace,
  GodotTilesetCheckPoint,
  GodotTilesetContent,
} from "@gameartcraft/contracts";

import { sizeText } from "../../../tilesets/ui/tileset-text";
import type { Content, ContentWords, Delivery } from "./delivery-kind";
import { count, revisionName } from "./delivery-words";

export function tilesetOf(content: Content): GodotTilesetContent {
  if (!("tileSize" in content)) {
    throw new Error("A tileset delivery holds a tileset");
  }
  return content;
}

/** A terrain's four corners join two textures in every way. */
const cornerCases = 16;
/** The extra pictures of a platform set follow this tile. */
const lastPlatformTile = 47;
/** The tiles of a platform set that can have extra pictures. */
const flatTop = 3;
const solid = 10;

/** The numbers of the tiles, in reading order. */
export function tileNumbers({ tiles, rules }: GodotTilesetContent) {
  const plain = rules.kind === "corners" ? tiles : rules.set;
  return [
    ...Array.from({ length: plain }, (_, index) => index + 1),
    ...Array.from(
      { length: tiles - plain },
      (_, index) => lastPlatformTile + 1 + index
    ),
  ];
}

/** The tile an extra picture stands in for. */
export function extraOf(
  { rules }: GodotTilesetContent,
  tile: number
): number | null {
  if (rules.kind === "corners" || tile <= lastPlatformTile) {
    return null;
  }
  return tile <= lastPlatformTile + rules.extras.flatTop ? flatTop : solid;
}

export const placeOf = (
  { atlas: { columns } }: GodotTilesetContent,
  tile: number
): GodotAtlasPlace => ({
  x: (tile - 1) % columns,
  y: Math.floor((tile - 1) / columns),
});

export const tileAt = (
  { atlas: { columns } }: GodotTilesetContent,
  { x, y }: GodotAtlasPlace
) => y * columns + x + 1;

/** "2, 1", as Godot names a tile. */
export const placeText = ({ x, y }: GodotAtlasPlace) => `${x}, ${y}`;

/** "tile 2, 1" or "3 tiles". */
export const placesText = (places: readonly GodotAtlasPlace[]) =>
  places.length === 1
    ? `tile ${placeText(places[0])}`
    : count(places.length, "tile");

/** Terrains in the order Godot lists them. */
export const terrainsOf = ({ rules }: GodotTilesetContent) =>
  rules.kind === "corners" ? [rules.lower, rules.upper] : [rules.ground];

export const tileSizeText = (size: number) =>
  sizeText({ width: size, height: size });

export const pictureSize = ({
  atlas: { columns, rows },
  tileSize,
}: GodotTilesetContent) =>
  sizeText({ width: columns * tileSize, height: rows * tileSize });

export const casesText = ({ rules }: GodotTilesetContent) =>
  rules.kind === "corners"
    ? `${cornerCases} corner cases`
    : `${rules.set} side and corner cases`;

const checks = ({ tileSize, rules }: GodotTilesetContent) =>
  [
    {
      point: "import",
      name: "Import",
      expected: `Sharp, tiles of ${tileSizeText(tileSize)}`,
    },
    {
      point: "brush",
      name: "Terrain brush",
      expected:
        rules.kind === "corners"
          ? `${rules.lower.name} and ${rules.upper.name} meet at the right edges`
          : "Edges and corners in the right places",
    },
    { point: "joins", name: "Joins", expected: "No line between two tiles" },
    {
      point: "map",
      name: "Cells you painted",
      expected: "They still show their tiles",
    },
  ] as const satisfies readonly {
    point: GodotTilesetCheckPoint;
    name: string;
    expected: string;
  }[];

export function tilesetWords(content: Content): ContentWords {
  const tileset = tilesetOf(content);
  const { tiles } = tileset;
  const size = pictureSize(tileset);
  return {
    picture: `${size} · ${count(tiles, "tile")}`,
    pictureRead: `${size} · same pixels as ${revisionName(tileset)}`,
    resource: `${count(tiles, "tile")} · ${casesText(tileset)}`,
    resourceNew: `TileSet · ${count(terrainsOf(tileset).length, "terrain")} · ${casesText(tileset)}`,
    resourceRead: `${count(tiles, "tile")} · all pictures found`,
    replaced: "atlas",
    mismatch: "the TileSet would still be the old one",
    checks: checks(tileset),
  };
}

/** Tiles of `after` that `before` doesn't have. */
export function addedTiles(
  before: GodotTilesetContent,
  after: GodotTilesetContent
) {
  const had = new Set(tileNumbers(before));
  return tileNumbers(after).filter((tile) => !had.has(tile));
}

/** What a picture that is new makes of a TileSet that isn't. */
export function mismatchText(
  { content, resource }: Delivery,
  before: Delivery | undefined
) {
  if (resource.before === "nothing" || before === undefined) {
    return `${resource.name} is not there yet. Godot can import the picture now, but there is no TileSet to paint with.`;
  }
  const added = addedTiles(tilesetOf(before.content), tilesetOf(content));
  return added.length === 0
    ? `${resource.name} is still old. If Godot reads these two files now, your maps show the new pictures with the old rules.`
    : `${resource.name} is still old. If Godot reads these two files now, your maps show the new pictures, but the brush doesn’t know the ${count(added.length, "new tile")} yet.`;
}
