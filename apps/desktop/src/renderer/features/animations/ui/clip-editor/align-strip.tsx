import type { ClipFrame } from "@gameartcraft/contracts";
import { EyeOff } from "lucide-react";
import type { KeyboardEvent } from "react";

import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import {
  cellHeight,
  hasFeet,
  heightNote,
  heightWords,
  standing,
} from "../../store/clip-align";
import { useClipEditor, useClipPlayback } from "./clip-editor-env";
import { ClipPlaybackBar } from "./clip-playback-bar";
import { ClipCanvas } from "./clip-stage";
import { PivotMark } from "./pivot-mark";

/** Where every cell draws the ground line, and room for the picture. */
const line = 92;
const room = 96;

function AlignCell({ frame }: { frame: ClipFrame }) {
  const { document, pictures } = useClipEditor();
  const { shown, playing, showFrame } = useClipPlayback();
  const { canvas, root } = document.edit;
  const dpr = usePixelRatio();
  const scale = Math.max(
    1,
    Math.floor((room * dpr) / Math.max(canvas.width, canvas.height))
  );
  const current = shown?.id === frame.id;
  const { id, hidden } = frame;
  const feet = hasFeet(document);
  const height = feet ? `, ${heightWords(frame)}` : "";
  let state: "playing" | "selected" | undefined;
  if (current) {
    state = playing ? "playing" : "selected";
  }
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- The listbox moves its selection with the arrow keys.
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A select cannot hold pictures.
      role="option"
      className="clip-align-cell"
      aria-selected={current}
      aria-label={`F${id}${hidden ? ", hidden, not checked" : height}`}
      tabIndex={current ? 0 : -1}
      data-frame={id}
      data-state={state}
      data-hidden={hidden || undefined}
      onClick={() => {
        showFrame(id);
      }}
    >
      <span className="clip-align-art">
        <span
          style={{
            top: line - (root.y * scale) / dpr,
            left: `calc(50% - ${(root.x * scale) / dpr}px)`,
          }}
        >
          <ClipCanvas
            layers={[{ frame }]}
            canvas={canvas}
            pictures={pictures}
            scale={scale}
            label={`F${id}`}
          />
        </span>
        {!hidden && (
          <>
            {feet && <i style={{ top: line }} />}
            <PivotMark size={13} />
          </>
        )}
      </span>
      {hidden && <EyeOff aria-hidden="true" size={16} />}
      <span className="clip-align-label">
        <b>F{id}</b>
        {feet && !hidden && (
          <span data-off={standing(frame) !== "line" || undefined}>
            {cellHeight(frame)}
          </span>
        )}
      </span>
    </div>
  );
}

/** Every frame on one ground line, with the distance of its feet. An effect
 * shows only its pivots. */
export function AlignStrip() {
  const { document } = useClipEditor();
  const { showFrame } = useClipPlayback();
  const { frames } = document.edit;
  const feet = hasFeet(document);
  const walk = (event: KeyboardEvent<HTMLElement>) => {
    const { target, currentTarget } = event;
    const focused = frames.findIndex(
      ({ id }) =>
        target instanceof HTMLElement && String(id) === target.dataset.frame
    );
    const goal = new Map([
      ["ArrowLeft", focused - 1],
      ["ArrowRight", focused + 1],
      ["Home", 0],
      ["End", frames.length - 1],
    ]).get(event.key);
    if (goal === undefined || event.altKey) {
      return;
    }
    event.preventDefault();
    const next = frames[goal];
    if (next !== undefined) {
      showFrame(next.id);
      currentTarget
        .querySelector<HTMLElement>(`[data-frame="${next.id}"]`)
        ?.focus();
    }
  };
  return (
    <section
      className="clip-panel clip-align-panel"
      aria-label={feet ? "Feet of every frame" : "Pivot of every frame"}
    >
      <ClipPlaybackBar note={feet ? heightNote(frames) : ""} repeat={false}>
        {feet && (
          <span className="clip-align-unit">
            Distance from feet to line, in px
          </span>
        )}
      </ClipPlaybackBar>
      {/* oxlint-disable-next-line jsx-a11y/interactive-supports-focus -- The selected frame holds the tab stop. */}
      <div
        className="clip-align-cells"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A select cannot hold pictures.
        role="listbox"
        aria-label="Frames"
        aria-orientation="horizontal"
        onKeyDown={walk}
      >
        {frames.map((frame) => (
          <AlignCell key={frame.id} frame={frame} />
        ))}
      </div>
      {frames.some(({ hidden }) => hidden) && (
        <p>
          Hidden frames keep their pivot, but they aren’t checked or placed in
          the sheet.
        </p>
      )}
    </section>
  );
}
