import type { ClipTrack } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useSelector } from "@tanstack/react-store";
import type { CSSProperties, ReactNode } from "react";

import { heldTimes } from "../../store/clip-timeline";
import { loopTransport } from "../../store/loop-clock-store";
import type { LoopClockStore } from "../../store/loop-clock-store";
import {
  loopCells,
  loopPoints,
  sharedUnit,
  shownSpan,
} from "../../store/loop-tracks";
import { measuredText } from "../../store/loop-words";
import { InspectorChoices } from "./clip-inspector";
import { FramePicture } from "./clip-stage";
import { LoopOutline } from "./loop-outline";
import type { LoopSide } from "./loop-stage";

function placeOf(ms: number) {
  if (ms === 0) {
    return "at";
  }
  return ms < 0 ? "before" : "after";
}

function signed(ms: number) {
  if (ms === 0) {
    return "0";
  }
  return ms < 0 ? `−${-ms}` : `+${ms}`;
}

function LoopPosition({
  clock,
  tracks,
  where,
}: {
  clock: LoopClockStore;
  tracks: readonly ClipTrack[];
  where: string;
}) {
  const view = useSelector(clock, (state) => state.view);
  const ms = useSelector(clock, (state) => Math.floor(state.ms));
  const point =
    tracks.length > 0 && tracks.every(({ plays }) => plays === "once")
      ? "the end"
      : "the loop point";
  return (
    <>
      <output className="clip-position" aria-live="off" aria-label="Position">
        {view === "whole" ? ms : signed(ms)} ms
      </output>
      <span className="clip-playback-note">
        {view === "whole" ? "from a shared start" : `${placeOf(ms)} ${point}`}
        {where === "" ? "" : `, ${where}`}
      </span>
    </>
  );
}

const views = [
  { value: "whole", label: "Whole loop" },
  { value: "point", label: "Loop point" },
] as const;

/** One transport for every clip on screen. */
export function LoopTransport({
  clock,
  tracks,
  where,
}: {
  clock: LoopClockStore;
  tracks: readonly ClipTrack[];
  /** "on both sides", "in all three". */
  where: string;
}) {
  const playing = useSelector(clock, (state) => state.playing);
  const view = useSelector(clock, (state) => state.view);
  const transport = loopTransport(clock, tracks);
  return (
    <fieldset className="clip-playback" aria-label="Playback controls">
      <Button
        variant="secondary"
        size="icon-sm"
        aria-label="First frame"
        onClick={() => {
          transport.first();
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 5v14L8 12zM5 5v14" />
        </svg>
      </Button>
      <Button
        variant="secondary"
        size="icon-sm"
        className="clip-play"
        aria-label={playing ? "Pause" : "Play"}
        aria-keyshortcuts="Space"
        onClick={() => {
          transport.toggle();
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
          <path
            data-filled
            d={playing ? "M6 4h4v16H6zM14 4h4v16h-4z" : "M7 4v16l13-8z"}
          />
        </svg>
      </Button>
      <Button
        variant="secondary"
        size="icon-sm"
        aria-label="Last frame"
        onClick={() => {
          transport.last();
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 5v14l11-7zM19 5v14" />
        </svg>
      </Button>
      <LoopPosition {...{ clock, tracks, where }} />
      <div className="clip-playback-end loop-view">
        <InspectorChoices
          label="Part to play"
          value={view}
          options={views}
          onPick={(next) => {
            transport.show(next);
          }}
        />
      </div>
    </fieldset>
  );
}

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;

/** The frames around the loop point, as wide as they last. */
function LoopFrames({
  side: { track, pictures, name },
  tracks,
  clock,
}: {
  side: LoopSide;
  tracks: readonly ClipTrack[];
  clock: LoopClockStore;
}) {
  const view = useSelector(clock, (state) => state.view);
  const span = shownSpan(view, tracks);
  const whole = span.toMs - span.fromMs;
  const unit = sharedUnit(tracks);
  const at = (ms: number) => percent(ms - span.fromMs, whole);
  return (
    <div className="loop-frames">
      <ol aria-label={`${name} frames`}>
        {loopCells(track, view, span).map(({ key, frame, fromMs, toMs }) => {
          const held = heldTimes(frame.durationMs, unit);
          return (
            <li
              key={key}
              style={
                {
                  left: at(fromMs),
                  width: percent(toMs - fromMs, whole),
                } satisfies CSSProperties
              }
              title={`F${frame.id} · ${frame.durationMs} ms`}
            >
              <FramePicture
                frame={frame}
                pictures={pictures}
                pictureSize={track.canvas.width}
                box={94}
              />
              {frame.durationMs !== unit && (
                <span className="loop-held">
                  {held !== undefined && <b>Held {held}×</b>}
                  <span>{frame.durationMs} ms</span>
                </span>
              )}
              <small>F{frame.id}</small>
            </li>
          );
        })}
      </ol>
      {loopPoints(track, view, span).map((ms) => (
        <span
          key={ms}
          className="loop-line"
          style={{ left: at(ms) }}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

/** One track: its frames, what was measured, and the two outlines. */
export function LoopRow({
  side,
  tracks,
  clock,
  label,
  outline,
  children,
}: {
  side: LoopSide;
  tracks: readonly ClipTrack[];
  clock: LoopClockStore;
  /** The short name in front of the row. */
  label: string;
  /** Stands in for the plain outlines. */
  outline?: ReactNode;
  children?: ReactNode;
}) {
  const { title, detail } = measuredText(side.track);
  return (
    <fieldset className="loop-row" aria-label={side.name}>
      <p className="loop-row-name" data-tone={side.tone}>
        <b>{label}</b>
        <span>{side.track.lengthMs} ms</span>
      </p>
      <LoopFrames {...{ side, tracks, clock }} />
      <p className="loop-measured">
        <small>Measured</small>
        <b>{title}</b>
        <span>{detail}</span>
      </p>
      {outline ?? (
        <span className="loop-thumb">
          <LoopOutline side={side} size={90} />
        </span>
      )}
      {children}
    </fieldset>
  );
}
