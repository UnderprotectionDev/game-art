import { Switch } from "@gameartcraft/ui/components/switch";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";

import { GroundView, TileView } from "../components/tile-art";
import type { StyleVars } from "../components/tile-art";
import { layoutSize, placesOf } from "../tile-layout";
import type { TileAtlas, TileLayout } from "../tileset-models";
import { isSpot } from "./terrain-joins";
import type { BrokenEdge, Side, Spot, TerrainJoin } from "./terrain-joins";

/** The ground starts inside its first tile, as it goes on past the stage. */
const cutOff = 50 / 64;

/** Moves the ground so that a place is on screen, and keeps the middle in
 * place when the zoom changes. */
function useGroundScroll(cell: number, start: number, spot: Spot | undefined) {
  const scroller = useRef<HTMLElement>(null);
  const drawn = useRef<number>(undefined);
  const column = spot?.column;
  const row = spot?.row;
  useEffect(() => {
    const stage = scroller.current;
    const place = () => {
      if (stage === null) {
        return;
      }
      const { clientWidth: width, clientHeight: height } = stage;
      const before = drawn.current;
      drawn.current = cell;
      if (before === undefined) {
        stage.scrollLeft = cell * start;
      } else if (before !== cell) {
        const grown = cell / before;
        stage.scrollLeft = (stage.scrollLeft + width / 2) * grown - width / 2;
        stage.scrollTop = (stage.scrollTop + height / 2) * grown - height / 2;
      }
      if (column === undefined || row === undefined) {
        return;
      }
      const left = column * cell;
      const top = row * cell;
      if (left < stage.scrollLeft || left + cell > stage.scrollLeft + width) {
        stage.scrollLeft = left + (cell - width) / 2;
      }
      if (top < stage.scrollTop || top + cell > stage.scrollTop + height) {
        stage.scrollTop = top + (cell - height) / 2;
      }
    };
    let hidden: ResizeObserver | undefined;
    if (stage?.clientWidth === 0 && typeof ResizeObserver !== "undefined") {
      // An atlas can finish behind another tab, where nothing can scroll yet.
      hidden = new ResizeObserver(() => {
        if (stage.clientWidth > 0) {
          hidden?.disconnect();
          place();
        }
      });
      hidden.observe(stage);
    } else {
      place();
    }
    return () => {
      hidden?.disconnect();
    };
  }, [cell, start, column, row]);
  return scroller;
}

const spotStyle = ({ column, row }: Spot): StyleVars => ({
  "--column": column,
  "--row": row,
});

export interface StageLabelText {
  title: string;
  text: string;
  tone?: "warning";
}

/** Says what the stage shows, over its upper left corner. */
export function StageLabel({ title, text, tone }: StageLabelText) {
  return (
    <p className="terrain-label" data-tone={tone}>
      <strong>{title}</strong>
      <span>{text}</span>
    </p>
  );
}

/** The scrolling stage around a ground of any kind. */
export function GroundStage({
  layout,
  cell,
  spot,
  label,
  name = "Sample ground",
  start = cutOff,
  children,
}: {
  layout: TileLayout;
  cell: number;
  spot?: Spot;
  label?: StageLabelText;
  /** What a screen reader calls the ground. */
  name?: string;
  /** The column at the left edge at first. */
  start?: number;
  children: ReactNode;
}) {
  const scroller = useGroundScroll(cell, start, spot);
  const { columns, rows } = layoutSize(layout);
  const style: StyleVars = {
    "--cell": `${cell}px`,
    "--columns": columns,
    "--rows": rows,
  };
  return (
    <>
      <section
        ref={scroller}
        className="terrain-scroll"
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- The arrow keys move a ground that is larger than the stage.
        tabIndex={0}
        aria-label={name}
      >
        <div className="terrain-ground" style={style}>
          {children}
        </div>
      </section>
      {label && <StageLabel {...label} />}
    </>
  );
}

export interface GroundMark extends Spot {
  /** The side that breaks. */
  side?: Side;
  tone?: "success";
}

/** A sample ground with its marked places. Pointing at a tile selects it; the
 * dock and the arrows do the same for the keyboard. */
export function TerrainGround({
  atlas,
  layout,
  cell,
  marks,
  spot,
  label,
  name,
  start,
  onSelect,
}: {
  atlas: TileAtlas;
  layout: TileLayout;
  cell: number;
  marks: readonly GroundMark[];
  spot?: Spot;
  label?: StageLabelText;
  /** What a screen reader calls the ground. */
  name?: string;
  /** The column at the left edge at first. */
  start?: number;
  onSelect: (tile: number, spot: Spot) => void;
}) {
  return (
    <GroundStage
      layout={layout}
      cell={cell}
      spot={spot}
      label={label}
      name={name}
      start={start}
    >
      <GroundView atlas={atlas} layout={layout} />
      {placesOf(layout).map(({ tile, column, row }) => (
        <button
          key={`${column}-${row}`}
          type="button"
          tabIndex={-1}
          className="terrain-spot"
          style={spotStyle({ column, row })}
          aria-label={`Tile ${tile}, column ${column + 1}, row ${row + 1}`}
          title={`Tile ${tile}`}
          onClick={() => {
            onSelect(tile, { column, row });
          }}
        />
      ))}
      {marks.map((mark) => (
        <span
          key={`${mark.column}-${mark.row}-${mark.side ?? ""}`}
          aria-hidden="true"
          className="terrain-mark"
          data-side={mark.side}
          data-tone={mark.tone}
          data-current={isSpot(mark, spot)}
          style={spotStyle(mark)}
        />
      ))}
    </GroundStage>
  );
}

const everyTile = Array.from({ length: 32 }, (_, index) => index + 1);
const dockTile = 32;

/** Every tile of the atlas; the second row holds the second centres. */
export function TerrainDock({
  atlas,
  edges,
  tile,
  note,
  onlyBroken,
  onSelect,
}: {
  atlas: TileAtlas;
  edges: readonly BrokenEdge[];
  tile?: number;
  note: string;
  /** Leaves out the tiles that meet their neighbours. */
  onlyBroken: boolean;
  onSelect: (tile: number) => void;
}) {
  const sidesOf = (item: number) =>
    edges.filter((edge) => edge.tile === item).map(({ side }) => side);
  const shown = onlyBroken
    ? everyTile.filter((item) => sidesOf(item).length > 0)
    : everyTile;
  return (
    <>
      <div className="terrain-dock-title">
        <strong>Tiles</strong>
        <span title={note}>{note}</span>
      </div>
      <ToggleGroup
        aria-label="Tiles in the atlas"
        className="terrain-tiles"
        value={tile === undefined ? [] : [String(tile)]}
        onValueChange={([next]) => {
          const picked = next === undefined ? tile : Number(next);
          if (picked !== undefined) {
            onSelect(picked);
          }
        }}
      >
        {shown.map((item) => {
          const sides = sidesOf(item);
          return (
            <ToggleGroupItem
              key={item}
              value={String(item)}
              title={`Tile ${item}`}
              aria-label={`Tile ${item}${sides.length === 0 ? "" : `, breaks on the ${sides.join(" and ")}`}`}
            >
              <TileView atlas={atlas} tile={item} size={dockTile} />
              {sides.map((side) => (
                <i key={side} data-side={side} />
              ))}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    </>
  );
}

export function OnlyBroken({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <label className="terrain-only-broken" htmlFor={id}>
      <Switch
        id={id}
        className="tilesets-outline-switch"
        checked={value}
        onCheckedChange={onChange}
      />
      Only broken
    </label>
  );
}

/** Where two tiles meet, close enough to count the pixels. */
export function JoinCloseUp({
  atlas,
  join,
}: {
  atlas: TileAtlas;
  join: TerrainJoin;
}) {
  const broken = join.pixels > 0;
  const size = broken ? 384 : 304;
  return (
    <div
      className="terrain-closeup"
      data-direction={join.direction}
      data-broken={broken}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Two crops of one sheet, not an image file.
      role="img"
      aria-label={`Tiles ${join.first} and ${join.second} close up`}
    >
      <div>
        <TileView atlas={atlas} tile={join.first} size={size} />
        <TileView atlas={atlas} tile={join.second} size={size} />
      </div>
    </div>
  );
}
