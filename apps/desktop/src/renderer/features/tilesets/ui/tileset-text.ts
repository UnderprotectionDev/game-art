import type {
  LocalStep,
  TileFact,
  TileSize,
  TilesetKind,
} from "./tileset-models";

export const kindLabels: Record<TilesetKind, string> = {
  platform: "Platform",
  texture: "Texture",
  terrain: "Terrain",
};

export const counted = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

export const sizeText = ({ width, height }: TileSize) => `${width} × ${height}`;

/** "2 joins break". */
export const breaksText = (count: number, noun: string) =>
  `${counted(count, noun)} ${count === 1 ? "breaks" : "break"}`;

const list = new Intl.ListFormat("en", { type: "conjunction" });
export const listed = (names: readonly string[]) => list.format(names);

const shownNumbers = 6;
/** "tile 4", "tiles 4 and 7", "tiles 1, 2, 3, 4, 5, 6 and 9 more". */
export function tilesText(tiles: readonly number[]) {
  const shown = tiles.slice(0, shownNumbers).map(String);
  const rest = tiles.length - shown.length;
  return `${tiles.length === 1 ? "tile" : "tiles"} ${listed(rest === 0 ? shown : [...shown, `${rest} more`])}`;
}

export const undoLabels: Record<LocalStep["step"], string> = {
  fill: "Undo fill",
  extraTiles: "Remove extra tiles",
  thinPieces: "Remove thin pieces",
  edit: "Undo the edits",
};

/** "Tile 14, open on the left, ground on the other three sides". */
export function tileName({ number, description }: TileFact) {
  return `Tile ${number}, ${description.charAt(0).toLowerCase()}${description.slice(1)}`;
}
