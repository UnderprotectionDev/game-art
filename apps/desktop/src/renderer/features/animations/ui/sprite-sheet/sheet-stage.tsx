import type { SpriteSheet } from "@gameartcraft/contracts";
import { useSelector } from "@tanstack/react-store";
import type { ReactNode } from "react";

import {
  scaledSize,
  usePixelRatio,
} from "../../../image-viewer/ui/preview-scale";
import { share } from "../../canvas/clip-painter";
import {
  paintCell,
  paintCellOutline,
  paintStack,
} from "../../canvas/sheet-painter";
import { groundOutside } from "../../store/sheet-cells";
import { TransportButtons } from "../clip-editor/clip-playback-bar";
import { useStageMeasure } from "../clip-editor/clip-stage";
import { PivotMark } from "../clip-editor/pivot-mark";
import { useClipClock } from "../clip-editor/use-clip-clock";
import { sheetTransport, useCurrentCell, useSheet } from "./sheet-env";

/** An effect is drawn from no character, so no line for feet is shown. */
const sheetHasFeet = ({ referenceRevisionId }: SpriteSheet) =>
  referenceRevisionId !== undefined;

/** One cell's box with the line the feet stand on and the pivot. */
function CellBox({
  scale,
  ground,
  children,
}: {
  scale: number;
  ground?: string;
  children: ReactNode;
}) {
  const { sheet } = useSheet();
  const { canvas, root } = sheet.track;
  return (
    <div
      className="clip-canvas sheet-cell"
      data-matte={ground}
      style={scaledSize(canvas, scale, usePixelRatio())}
    >
      {children}
      {groundOutside(sheet.track) === undefined && (
        <>
          {sheetHasFeet(sheet) && (
            <span
              className="sheet-ground-line"
              style={{ top: share(root.y, canvas.height) }}
            />
          )}
          <span
            className="sheet-pivot"
            style={{
              left: share(root.x, canvas.width),
              top: share(root.y, canvas.height),
            }}
          >
            <PivotMark size={28} />
          </span>
        </>
      )}
    </div>
  );
}

function CellHeading() {
  const { sheet, timeline } = useSheet();
  const index = useCurrentCell();
  const { width } = sheet.track.canvas;
  const frame = timeline.playing[index];
  return (
    <header>
      <h2>
        Cell {index} · F{frame?.id}
      </h2>
      <span>
        x {index * width}–{(index + 1) * width - 1} · stays {frame?.durationMs}{" "}
        ms
      </span>
    </header>
  );
}

function CellPicture() {
  const { sheet, grid, painted, timeline } = useSheet();
  const index = useCurrentCell();
  const { width, height } = sheet.track.canvas;
  return (
    <canvas
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- One cell of the PNG is drawn on this canvas.
      role="img"
      aria-label={`Cell ${index}, F${timeline.playing[index]?.id}, from the PNG`}
      width={width}
      height={height}
      ref={painted((canvas, image) => {
        paintCell(canvas, image, grid, index);
      })}
    />
  );
}

/** On its own, so a running clock renders nothing else. */
function SheetPosition() {
  const { clock, timeline } = useSheet();
  const ms = useSelector(clock, (state) => state.ms);
  return (
    <output className="clip-position" aria-live="off" aria-label="Position">
      {Math.round(ms)} / {timeline.lengthMs} ms
    </output>
  );
}

function SheetTransport() {
  const { sheet, clock, timeline } = useSheet();
  const playing = useSelector(clock, (state) => state.playing);
  const { step, toggle } = sheetTransport(clock, timeline);
  useClipClock(clock, {
    lengthMs: timeline.lengthMs,
    loops: sheet.track.plays === "loop",
  });
  return (
    <fieldset className="clip-playback" aria-label="Playback controls">
      <TransportButtons
        playing={playing}
        back={{
          label: "Previous cell",
          run: () => {
            step(-1);
          },
        }}
        toggle={toggle}
        forward={{
          label: "Next cell",
          run: () => {
            step(1);
          },
        }}
      />
      <SheetPosition />
      <span className="clip-playback-end">Plays from the PNG</span>
    </fieldset>
  );
}

/** Whole canvas pixels for one picture pixel, and outlines one CSS pixel
 * thick. */
function useOutlineSize(scale: number) {
  const { sheet } = useSheet();
  const { width, height } = sheet.track.canvas;
  const line = Math.max(1, Math.round(usePixelRatio()));
  const zoom = Math.max(1, Math.round(scale));
  return { width: width * zoom, height: height * zoom, zoom, line };
}

function StackShapes({ scale }: { scale: number }) {
  const { grid, painted } = useSheet();
  const { zoom, line, ...size } = useOutlineSize(scale);
  return (
    <canvas
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The outlines are drawn on this canvas.
      role="img"
      aria-label="Outlines of every cell on the same pivot"
      {...size}
      ref={painted((canvas, image) => {
        paintStack(canvas, image, grid, { zoom, line });
      })}
    />
  );
}

function CurrentOutline({ scale }: { scale: number }) {
  const { grid, painted } = useSheet();
  const index = useCurrentCell();
  const { zoom, line, ...size } = useOutlineSize(scale);
  return (
    <canvas
      aria-hidden="true"
      {...size}
      ref={painted((canvas, image) => {
        paintCellOutline(canvas, image, grid, { index, zoom, line: line * 2 });
      })}
    />
  );
}

function StackLegend() {
  const { sheet, grid } = useSheet();
  const index = useCurrentCell();
  const outside = groundOutside(sheet.track);
  return (
    <p className="sheet-legend">
      <span data-line="current">cell {index}</span>
      {grid.count > 1 && <span data-line="other">other {grid.count - 1}</span>}
      {sheetHasFeet(sheet) && (
        <span data-line="ground">
          {outside === undefined ? "ground line" : `ground line, ${outside}`}
        </span>
      )}
    </p>
  );
}

/** One cell at a time, each for its own duration. */
export function PlayingCell({ scale }: { scale: number }) {
  const { store } = useSheet();
  const ground = useSelector(store, (state) => state.ground);
  return (
    <section aria-label="Playing cell">
      <CellHeading />
      <div className="sheet-well" ref={useStageMeasure(store)}>
        <CellBox scale={scale} ground={ground}>
          <CellPicture />
        </CellBox>
      </div>
      <SheetTransport />
    </section>
  );
}

/** The playing cell beside all cells on one pivot, both at one scale. */
export function SheetStage({ scale }: { scale: number }) {
  const { sheet, grid } = useSheet();
  const { root } = sheet.track;
  return (
    <div className="sheet-stage">
      <PlayingCell scale={scale} />
      <section aria-label="Pivot check">
        <header>
          <h2>
            {grid.count === 1
              ? "The only cell"
              : `All ${grid.count} cells, stacked`}
          </h2>
          <span>
            pivot {root.x}, {root.y}
            {grid.count > 1 && " in each"}
          </span>
        </header>
        <div className="sheet-well">
          <CellBox scale={scale}>
            <StackShapes scale={scale} />
            <CurrentOutline scale={scale} />
          </CellBox>
        </div>
        <StackLegend />
      </section>
    </div>
  );
}
