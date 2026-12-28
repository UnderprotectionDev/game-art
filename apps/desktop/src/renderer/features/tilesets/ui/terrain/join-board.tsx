import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useMemo, useState } from "react";

import { TileView } from "../components/tile-art";
import type { StyleVars } from "../components/tile-art";
import type { TerrainDetail } from "../tileset-data";
import type { TileAtlas } from "../tileset-models";
import { counted } from "../tileset-text";
import { allJoins, isJoin } from "./terrain-joins";
import type { BrokenEdge, TerrainJoin } from "./terrain-joins";

/** Pairs that show each kind of edge once, for the first look. */
const examples = {
  sideBySide: [
    [6, 11],
    [28, 7],
    [11, 6],
    [20, 4],
    [8, 12],
    [28, 8],
    [10, 7],
    [31, 13],
    [3, 2],
    [18, 3],
    [14, 11],
    [22, 12],
    [5, 14],
    [21, 10],
    [12, 3],
    [22, 15],
  ],
  stacked: [
    [11, 12],
    [10, 7],
    [9, 2],
    [13, 3],
    [4, 14],
    [6, 5],
    [15, 9],
    [14, 8],
    [11, 10],
    [8, 15],
    [2, 5],
    [3, 9],
    [4, 15],
    [2, 7],
  ],
} as const;

const keyOf = ({ direction, first, second }: TerrainJoin) =>
  `${direction}-${first}-${second}`;

/** How wide a tile is here next to its width on the ground. */
const boardScale = 0.875;

function JoinGroup({
  label,
  joins,
  atlas,
  cell,
  selected,
  onSelect,
}: {
  label: string;
  joins: readonly TerrainJoin[];
  atlas: TileAtlas;
  cell: number;
  selected?: TerrainJoin;
  onSelect: (join: TerrainJoin) => void;
}) {
  const current = selected && joins.find((join) => isJoin(join, selected));
  return (
    <ToggleGroup
      aria-label={label}
      className="terrain-joins"
      value={current === undefined ? [] : [keyOf(current)]}
      onValueChange={([next]) => {
        const picked = joins.find((join) => keyOf(join) === next);
        if (picked !== undefined) {
          onSelect(picked);
        }
      }}
    >
      {joins.map((join) => (
        <ToggleGroupItem
          key={keyOf(join)}
          value={keyOf(join)}
          data-direction={join.direction}
          data-broken={join.pixels > 0}
          title={`Tiles ${join.first} and ${join.second}`}
          aria-label={`Tiles ${join.first} and ${join.second}${join.pixels > 0 ? ", broken" : ""}`}
        >
          <TileView atlas={atlas} tile={join.first} size={cell} />
          <TileView atlas={atlas} tile={join.second} size={cell} />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function brokenText(edges: readonly BrokenEdge[]) {
  const count = edges.reduce((sum, { joins }) => sum + joins.length, 0);
  const [edge] = edges;
  return edges.length === 1 && edge !== undefined
    ? `${counted(count, "join")}, ${count === 1 ? "" : "all "}on the ${edge.side} edge of tile ${edge.tile}`
    : `${counted(count, "join")} on ${counted(edges.length, "tile edge")}`;
}

/** Every pair of tiles that may meet: the broken ones first, then examples of
 * the rest, or all of them. */
export function JoinBoard({
  atlas,
  joins,
  edges,
  cell,
  selected,
  onSelect,
}: {
  atlas: TileAtlas;
  joins: TerrainDetail["joins"];
  edges: readonly BrokenEdge[];
  /** A tile's width on the ground at this zoom. */
  cell: number;
  selected?: TerrainJoin;
  onSelect: (join: TerrainJoin) => void;
}) {
  const [open, setOpen] = useState({ sideBySide: false, stacked: false });
  const every = useMemo(
    () => ({
      sideBySide: allJoins(joins, "sideBySide"),
      stacked: allJoins(joins, "stacked"),
    }),
    [joins]
  );
  const width = Math.round(cell * boardScale);
  const group = { atlas, cell: width, selected, onSelect };
  const style: StyleVars = { "--join-cell": `${width}px` };
  const section = (direction: TerrainJoin["direction"], title: string) => {
    const { total, breaks } = joins[direction];
    const whole = every[direction].filter(({ pixels }) => pixels === 0);
    const some = examples[direction].flatMap(
      ([first, second]) =>
        whole.find((join) => join.first === first && join.second === second) ??
        []
    );
    const shown = open[direction] ? whole : some;
    const label = open[direction] ? "Show fewer" : `Show all ${whole.length}`;
    return (
      <section>
        <header>
          <h3>{title}</h3>
          <p>
            {total - breaks.length} of {total} match · {shown.length} shown
          </p>
          <button
            type="button"
            aria-expanded={open[direction]}
            aria-label={`${label} ${title.toLowerCase()}`}
            onClick={() => {
              setOpen({ ...open, [direction]: !open[direction] });
            }}
          >
            {label}
          </button>
        </header>
        <JoinGroup {...group} label={title} joins={shown} />
      </section>
    );
  };
  return (
    <div className="terrain-board" style={style}>
      {edges.length > 0 && (
        <section data-broken>
          <header>
            <h3>Broken</h3>
            <p>{brokenText(edges)}</p>
          </header>
          <JoinGroup
            {...group}
            label="Broken joins"
            joins={edges.flatMap((edge) => edge.joins)}
          />
        </section>
      )}
      {section("sideBySide", "Side by side")}
      {section("stacked", "Stacked")}
    </div>
  );
}
