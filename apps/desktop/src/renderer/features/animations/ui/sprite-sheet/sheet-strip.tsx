import type { ClipFrame } from "@gameartcraft/contracts";
import { useSelector } from "@tanstack/react-store";
import { useEffect, useId, useRef } from "react";

import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import {
  frameRanges,
  hiddenNote,
  sheetCells,
  stripScale,
  stripSize,
} from "../../store/sheet-cells";
import { sheetTransport, useCurrentCell, useSheet } from "./sheet-env";

/** One cell: its number and frame, its window on the PNG, its time. */
function StripCell({
  frame,
  index,
  current,
  longestMs,
  onPick,
}: {
  frame: ClipFrame;
  index: number;
  current: boolean;
  longestMs: number;
  onPick: () => void;
}) {
  const id = useId();
  return (
    <button
      type="button"
      className="sheet-strip-cell"
      data-cell={index}
      aria-label={`Cell ${index}, F${frame.id}`}
      aria-describedby={id}
      aria-current={current ? "true" : undefined}
      onClick={onPick}
    >
      <span>
        <b>{index}</b> F{frame.id}
      </span>
      <span className="sheet-strip-window" />
      <span className="sheet-strip-time">
        <i style={{ width: `${(frame.durationMs / longestMs) * 100}%` }} />
        <span id={id}>{frame.durationMs} ms</span>
      </span>
    </button>
  );
}

/** Keeps the playing cell in sight without moving the page. */
function useFollow(index: number) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const cell = strip.current?.querySelector<HTMLElement>(
      `[data-cell="${index}"]`
    );
    if (!strip.current || !cell) {
      return;
    }
    const { scrollLeft, clientWidth } = strip.current;
    const end = cell.offsetLeft + cell.offsetWidth;
    if (cell.offsetLeft < scrollLeft) {
      strip.current.scrollLeft = cell.offsetLeft;
    } else if (end > scrollLeft + clientWidth) {
      strip.current.scrollLeft = end - clientWidth;
    }
  }, [index]);
  return strip;
}

/** The PNG as it is in the file, with what each cell holds. */
export function SheetStrip({ revision }: { revision: string }) {
  const { sheet, store, clock, timeline } = useSheet();
  const ground = useSelector(store, (state) => state.ground);
  const index = useCurrentCell();
  const strip = useFollow(index);
  const { show } = sheetTransport(clock, timeline);
  const dpr = usePixelRatio();
  const { canvas, frames } = sheet.track;
  const { cells, gaps } = sheetCells(frames);
  const scale = stripScale(canvas, dpr);
  const width = (canvas.width * scale) / dpr;
  const height = (canvas.height * scale) / dpr;
  const longestMs = Math.max(...cells.map(({ durationMs }) => durationMs));
  const note = hiddenNote(frames, revision);
  return (
    <section className="sheet-strip" aria-label="The PNG">
      <div className="sheet-strip-file">
        <header>
          <h2>The PNG</h2>
          <span>
            {stripSize(scale)} · {sheet.width} × {sheet.height} px
          </span>
        </header>
        <div className="sheet-strip-scroll" ref={strip}>
          <div
            className="sheet-strip-cells"
            style={{
              width: width * cells.length,
              gridTemplateColumns: `repeat(${cells.length}, ${width}px)`,
              gridTemplateRows: `20px ${height}px auto`,
            }}
          >
            <img
              alt=""
              draggable={false}
              data-matte={ground}
              src={sheet.picture}
              style={{ height }}
            />
            {cells.map((frame, cell) => (
              <StripCell
                key={frame.id}
                {...{ frame, longestMs }}
                index={cell}
                current={cell === index}
                onPick={() => {
                  show(cell);
                }}
              />
            ))}
            {gaps.map(({ at, frames: hidden }) => (
              <span
                key={at}
                className="sheet-strip-gap"
                title={`${frameRanges(hidden).join(", ")} hidden, no cell`}
                data-side={
                  (at === 0 && "start") ||
                  (at === cells.length && "end") ||
                  undefined
                }
                style={{ left: at * width }}
              >
                <s>{frameRanges(hidden).join(", ")}</s>
                <span className="sr-only"> hidden, no cell</span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="sheet-notes">
        <div>
          <h3>{note.title}</h3>
          <p>{note.text}</p>
        </div>
        <div>
          <h3>Time is not in the PNG</h3>
          <p>
            The bars come from {revision} and travel with the Godot delivery.
          </p>
        </div>
      </div>
    </section>
  );
}
