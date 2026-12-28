import type { TerrainDetail } from "../tileset-data";
import type { TileLayout } from "../tileset-models";
import {
  corner,
  everyTile,
  firstSeed,
  groundSize,
  secondForm,
  terrainGround,
} from "./terrain-layout";
import type { GroundShape } from "./terrain-layout";

export type Side = "top" | "right" | "bottom" | "left";
type Direction = "sideBySide" | "stacked";

/** Two tiles that may stand next to each other. */
export interface TerrainJoin {
  direction: Direction;
  /** On the left or on top. */
  first: number;
  second: number;
  /** Pixels that differ; 0 when they meet. */
  pixels: number;
}

/** One side of one tile that causes broken joins. */
export interface BrokenEdge {
  tile: number;
  side: Side;
  joins: readonly TerrainJoin[];
}

/** A place on a ground. */
export interface Spot {
  column: number;
  row: number;
}
export interface BrokenSpot extends Spot {
  edge: BrokenEdge;
  join: TerrainJoin;
}

/** A tile without its second centre: 0 to 15. */
const shapeOf = (tile: number) => (tile - 1) % secondForm;
const covers = (tile: number, bit: number) =>
  Math.floor(shapeOf(tile) / bit) % 2 === 1;

function fits(direction: Direction, first: number, second: number) {
  return direction === "sideBySide"
    ? covers(first, corner.topRight) === covers(second, corner.topLeft) &&
        covers(first, corner.bottomRight) === covers(second, corner.bottomLeft)
    : covers(first, corner.bottomLeft) === covers(second, corner.topLeft) &&
        covers(first, corner.bottomRight) === covers(second, corner.topRight);
}

const isPair = (
  a: Pick<TerrainJoin, "first" | "second">,
  b: Pick<TerrainJoin, "first" | "second">
) => a.first === b.first && a.second === b.second;
export const isJoin = (a: TerrainJoin, b: TerrainJoin) =>
  a.direction === b.direction && isPair(a, b);

export const joinKey = ({ direction, first, second }: TerrainJoin) =>
  `${direction}-${first}-${second}`;

/** Every pair that may meet in one direction, broken or not. */
export function allJoins(
  joins: TerrainDetail["joins"],
  direction: Direction
): TerrainJoin[] {
  const { breaks } = joins[direction];
  return everyTile.flatMap((first) =>
    everyTile
      .filter((second) => fits(direction, first, second))
      .map((second) => ({
        direction,
        first,
        second,
        pixels:
          breaks.find((item) => isPair(item, { first, second }))?.pixels ?? 0,
      }))
  );
}

/** The joins a side takes part in, and its place in them. */
const roles = {
  right: { direction: "sideBySide", place: "first" },
  left: { direction: "sideBySide", place: "second" },
  bottom: { direction: "stacked", place: "first" },
  top: { direction: "stacked", place: "second" },
} as const satisfies Record<
  Side,
  { direction: Direction; place: "first" | "second" }
>;

const byNeighbour = (tile: number) => (a: TerrainJoin, b: TerrainJoin) => {
  const other = ({ first, second }: TerrainJoin) =>
    first === tile ? second : first;
  return shapeOf(other(a)) - shapeOf(other(b)) || other(a) - other(b);
};

/** The tile sides the core found wrong, with the joins each one breaks. */
export function brokenEdges({
  faults,
  joins,
}: Pick<TerrainDetail, "faults" | "joins">): BrokenEdge[] {
  return faults.map(({ tile, side }) => {
    const { direction, place } = roles[side];
    return {
      tile,
      side,
      joins: joins[direction].breaks
        .filter((item) => item[place] === tile)
        .map((item) => ({ ...item, direction }))
        .toSorted(byNeighbour(tile)),
    };
  });
}

/** Every broken join once, also when both of its sides are wrong. */
export function brokenJoins(edges: readonly BrokenEdge[]): TerrainJoin[] {
  const joins = edges.flatMap((edge) => edge.joins);
  return [...new Map(joins.map((join) => [joinKey(join), join])).values()];
}

const steps = {
  right: [1, 0],
  left: [-1, 0],
  bottom: [0, 1],
  top: [0, -1],
} as const satisfies Record<Side, readonly [number, number]>;

/** The join between a tile on a ground and its neighbour on one side. */
function joinAt(
  layout: TileLayout,
  { column, row }: Spot,
  side: Side
): Omit<TerrainJoin, "pixels"> | undefined {
  const [x, y] = steps[side];
  const tile = layout[row]?.[column];
  const other = layout[row + y]?.[column + x];
  if (typeof tile !== "number" || typeof other !== "number") {
    return undefined;
  }
  const [first, second] = x + y > 0 ? [tile, other] : [other, tile];
  return { direction: x === 0 ? "stacked" : "sideBySide", first, second };
}

const leftToRight = (a: Spot, b: Spot) => a.column - b.column || a.row - b.row;

export function spotsOf(layout: TileLayout, tile: number): Spot[] {
  return layout
    .flatMap((cells, row) =>
      cells.flatMap((cell, column) => (cell === tile ? [{ column, row }] : []))
    )
    .toSorted(leftToRight);
}

export function brokenSpots(
  layout: TileLayout,
  edges: readonly BrokenEdge[]
): BrokenSpot[] {
  return edges
    .flatMap((edge) =>
      spotsOf(layout, edge.tile).flatMap((spot) => {
        const here = joinAt(layout, spot, edge.side);
        const join = here && edge.joins.find((item) => isPair(item, here));
        return join === undefined ? [] : [{ ...spot, edge, join }];
      })
    )
    .toSorted(leftToRight);
}

/** How many joins of a ground are broken. Two wrong sides can meet in one. */
export function countBroken(spots: readonly BrokenSpot[]) {
  const places = spots.map(({ column, row, edge: { side } }) => {
    const { direction, place } = roles[side];
    const [x, y] = place === "first" ? [0, 0] : steps[side];
    return `${direction}-${column + x}-${row + y}`;
  });
  return new Set(places).size;
}

export const isSpot = (a: Spot | undefined, b: Spot | undefined) =>
  a?.column === b?.column && a?.row === b?.row;

/** The join to show close up for a tile that meets its neighbours. */
export function closeUpJoin(
  layout: TileLayout,
  tile: number,
  spot: Spot | undefined,
  side: Side = "right"
): TerrainJoin {
  const here =
    spot && (joinAt(layout, spot, side) ?? joinAt(layout, spot, "left"));
  return {
    ...(here ?? {
      direction: "sideBySide",
      first: tile,
      second:
        everyTile.find((other) => fits("sideBySide", tile, other)) ?? tile,
    }),
    pixels: 0,
  };
}

const lastSeed = 999;

/** The nearest sample ground on which a pair stands side by side. */
export function groundWith(
  { direction, first, second }: TerrainJoin,
  from: { shape: GroundShape; seed: number },
  tile: number
): { shape: GroundShape; seed: number; spot: Spot } | undefined {
  const shapes = [
    from.shape,
    from.shape === "path" ? "island" : "path",
  ] as const;
  const seeds = [
    from.seed,
    firstSeed,
    ...Array.from({ length: lastSeed }, (_, index) => index + 1),
  ];
  const isFirst = tile === first;
  const across = isFirst ? "right" : "left";
  const down = isFirst ? "bottom" : "top";
  const side = direction === "sideBySide" ? across : down;
  for (const seed of seeds) {
    for (const shape of shapes) {
      const layout = terrainGround(
        shape,
        seed,
        groundSize.columns,
        groundSize.rows
      );
      const spot = spotsOf(layout, tile).find((item) => {
        const here = joinAt(layout, item, side);
        return here !== undefined && isPair(here, { first, second });
      });
      if (spot !== undefined) {
        return { shape, seed, spot };
      }
    }
  }
  return undefined;
}

export function anotherSeed(current: number) {
  const next = 1 + Math.floor(Math.random() * (lastSeed - 1));
  return next >= current ? next + 1 : next;
}

/** A number the seed field takes, or nothing. */
export function readSeed(typed: string) {
  const seed = Number(typed);
  return /^\d{1,3}$/u.test(typed) && seed >= 1 ? seed : undefined;
}
