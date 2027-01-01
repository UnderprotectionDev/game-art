import type { PlatformDetail } from "./tileset-data";
import { buildTiles } from "./tileset-models";
import type { SetCheck, TileAtlas, TileLayout } from "./tileset-models";
import { openWall, platformSets } from "./tileset-tiles";

const flatTop = 3;
const solidGround = 10;
const quarterNames = ["top left", "top right", "bottom left", "bottom right"];

const names = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** "Top half from tile 16, bottom half from tile 1". */
function originText(sources: readonly number[]) {
  const [topLeft, topRight, bottomLeft, bottomRight] = sources;
  let parts = sources.map(
    (tile, index) => `${quarterNames[index]} from tile ${tile}`
  );
  if (new Set(sources).size === 1) {
    parts = [`copied from tile ${topLeft}`];
  } else if (topLeft === topRight && bottomLeft === bottomRight) {
    parts = [
      `top half from tile ${topLeft}`,
      `bottom half from tile ${bottomLeft}`,
    ];
  } else if (topLeft === bottomLeft && topRight === bottomRight) {
    parts = [
      `left half from tile ${topLeft}`,
      `right half from tile ${topRight}`,
    ];
  }
  const text = parts.join(", ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

function missingReason(
  tile: number,
  sources: readonly number[] | null,
  description: string
) {
  const wall = openWall(tile);
  const use =
    wall === undefined
      ? `${description}.`
      : `Walls open on the ${wall} need it.`;
  if (sources === null) {
    return `${use} No other tile holds the parts it needs, so this device can't put it together.`;
  }
  const from = [...new Set(sources)].toSorted((a, b) => a - b);
  if (from.length === 1) {
    return `${use} Tile ${from[0]} holds all of it, so this device can put it together.`;
  }
  const share = from.length === 2 ? "half" : "a part";
  return `${use} Tiles ${names.format(from.map(String))} each hold ${share} of it, so this device can put it together.`;
}

const strip = { columns: 6, rows: 7 };

/** A plain piece of ground, where a repeated tile is easy to see. */
function repetition(
  tops: readonly number[],
  solids: readonly number[]
): TileLayout {
  return Array.from({ length: strip.rows }, (_, row) =>
    Array.from({ length: strip.columns }, (_cell, column) => {
      if (row === 0) {
        return null;
      }
      const tiles = row === 1 ? tops : solids;
      // Looks random, but stays the same on every draw.
      const pick = column * 3 + (row * (row + 1)) / 2;
      return tiles[pick % tiles.length] ?? null;
    })
  );
}

const numbersFrom = (first: number, count: number) =>
  Array.from({ length: count }, (_, index) => first + index);

export function setCheck(detail: PlatformDetail, atlas: TileAtlas): SetCheck {
  const { set, extras, filled } = detail;
  const { missing, blockedSides, joins } = detail.check;
  if (missing.length > 0 || joins === null) {
    return {
      state: "missing",
      blockedSides,
      missing: missing.map(({ tile, sources }) => ({
        tile,
        fillable: sources !== null,
        reason: missingReason(
          tile,
          sources,
          platformSets[set].tiles[tile - 1]?.description ?? ""
        ),
      })),
    };
  }
  const { total } = joins;
  if (joins.breaks.length > 0 || blockedSides.length > 0) {
    return {
      state: "breaks",
      joins: total,
      blockedSides,
      brokenJoins: joins.breaks.length,
      breaks: joins.breaks.flatMap(({ join, cells }) =>
        (cells ?? [[join.first, join.second] as const]).map(
          ([tile, neighbour]) => ({
            tile,
            neighbour,
            side: join.direction === "sideBySide" ? "right" : "below",
          })
        )
      ),
    };
  }
  if (extras.flatTop + extras.solid > 0) {
    const tops = [flatTop, ...numbersFrom(set + 1, extras.flatTop)];
    const solids = [
      solidGround,
      ...numbersFrom(set + extras.flatTop + 1, extras.solid),
    ];
    return {
      state: "extended",
      joins: total,
      top: extras.flatTop,
      solid: extras.solid,
      atlas,
      before: { atlas, layout: repetition([flatTop], [solidGround]) },
      after: { atlas, layout: repetition(tops, solids) },
      strips: [
        { label: "Top", tiles: tops },
        { label: "Solid ground", tiles: solids },
      ],
    };
  }
  if (filled.length === 0) {
    return { state: "complete", joins: total };
  }
  const made = filled.map(({ tile, sources }) => ({
    tile,
    origin: originText(sources),
  }));
  const thin = made.filter(({ tile }) => tile > buildTiles.hills);
  return {
    state: "filled",
    joins: total,
    tiles: made.filter(({ tile }) => tile <= buildTiles.hills),
    ...(thin.length > 0 && { thin }),
  };
}

/** The tile that stands for the set, a present one if possible. */
export function coverTile({ check }: PlatformDetail) {
  const gone = new Set(check.missing.map(({ tile }) => tile));
  return gone.has(flatTop)
    ? (numbersFrom(1, 47).find((tile) => !gone.has(tile)) ?? flatTop)
    : flatTop;
}
