import type { TileFact, TileSize, TilesetKind } from "./tileset-models";

export const kindLabels: Record<TilesetKind, string> = {
  platform: "Platform",
  texture: "Texture",
  terrain: "Terrain",
};

export const counted = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

export const sizeText = ({ width, height }: TileSize) => `${width} × ${height}`;

const list = new Intl.ListFormat("en", { type: "conjunction" });
export const listed = (names: readonly string[]) => list.format(names);

/** "Tile 14, open on the left, ground on the other three sides". */
export function tileName({ number, description }: TileFact) {
  return `Tile ${number}, ${description.charAt(0).toLowerCase()}${description.slice(1)}`;
}
