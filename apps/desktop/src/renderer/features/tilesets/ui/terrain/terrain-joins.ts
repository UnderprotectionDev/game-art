import type { TerrainDetail } from "../tileset-data";
import type { TileLayout } from "../tileset-models";
import {
  corner,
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

const tileCount = 32;
const everyTile = Array.from({ length: tileCount }, (_, index) => index + 1);
/** A tile without its second centre: 0 to 15. */
export const shapeOf = (tile: number) => (tile - 1) % secondForm;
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

const edgesOf = ({ direction, first, second }: TerrainJoin) =>
  direction === "sideBySide"
    ? ([
        { tile: first, side: "right" },
        { tile: second, side: "left" },
      ] as const)
    : ([
        { tile: first, side: "bottom" },
        { tile: second, side: "top" },
      ] as const);

const byNeighbour = (tile: number) => (a: TerrainJoin, b: TerrainJoin) => {
  const other = ({ first, second }: TerrainJoin) =>
    first === tile ? second : first;
  return shapeOf(other(a)) - shapeOf(other(b)) || other(a) - other(b);
};

/** The fewest tile sides that explain every broken join: one bad side breaks
 * the join with each of its neighbours. */
export function brokenEdges(joins: TerrainDetail["joins"]): BrokenEdge[] {
  let left: TerrainJoin[] = (["sideBySide", "stacked"] as const).flatMap(
    (direction) =>
      joins[direction].breaks.map((item) => ({ ...item, direction }))
  );
  const found: BrokenEdge[] = [];
  while (left.length > 0) {
    const groups = new Map<string, BrokenEdge & { joins: TerrainJoin[] }>();
    for (const join of left) {
      for (const { tile, side } of edgesOf(join)) {
        const key = `${tile}-${side}`;
        const group = groups.get(key) ?? { tile, side, joins: [] };
        group.joins.push(join);
        groups.set(key, group);
      }
    }
    let [most] = groups.values();
    for (const group of groups.values()) {
      if (most === undefined || group.joins.length > most.joins.length) {
        most = group;
      }
    }
    if (most === undefined) {
      break;
    }
    const { joins: covered, tile } = most;
    found.push({ ...most, joins: covered.toSorted(byNeighbour(tile)) });
    left = left.filter((join) => !covered.includes(join));
  }
  return found.toSorted((a, b) => a.tile - b.tile);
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

/** Where a tile stands on a ground, from left to right. */
export function spotsOf(layout: TileLayout, tile: number): Spot[] {
  return layout
    .flatMap((cells, row) =>
      cells.flatMap((cell, column) => (cell === tile ? [{ column, row }] : []))
    )
    .toSorted(leftToRight);
}

/** Every broken join on a ground, from left to right. */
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

/** Another number than the current one. */
export function anotherSeed(current: number) {
  const next = 1 + Math.floor(Math.random() * (lastSeed - 1));
  return next >= current ? next + 1 : next;
}

/** A number the seed field takes, or nothing. */
export function readSeed(typed: string) {
  const seed = Number(typed);
  return /^\d{1,3}$/u.test(typed) && seed >= 1 ? seed : undefined;
}
