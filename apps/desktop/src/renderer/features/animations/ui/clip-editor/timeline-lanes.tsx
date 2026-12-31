import { clipFrameLongestMs } from "@gameartcraft/contracts";
import type { ClipFrame } from "@gameartcraft/contracts";
import { dragThreshold } from "@ui-sdk/core";
import { EyeOff } from "lucide-react";
import type { KeyboardEvent, PointerEvent } from "react";

import { hasFeet } from "../../store/clip-align";
import { isApproved } from "../../store/clip-editor-store";
import {
  dropIndex,
  dropX,
  heldTimes,
  laneLayout,
  laneTime,
  laneX,
  unitDuration,
} from "../../store/clip-timeline";
import type { Lane, LaneCell } from "../../store/clip-timeline";
import {
  useClipEditor,
  useClipPlayback,
  useClipPosition,
  useClipState,
  useEditedFrames,
} from "./clip-editor-env";
import { NoticeMark } from "./clip-playback-bar";
import { FramePicture, useLanesMeasure } from "./clip-stage";
import { useGestureTeardown, useLaneGesture } from "./lane-gesture";

/** Room a held frame needs beside its picture for the words. */
const heldRoom = 170;

/** What the lower lane shows: the approved state the edit started from, or
 * the Revision before while nothing changed since the approval. */
function referenceTrack(
  document: ReturnType<typeof useClipEditor>["document"]
) {
  return (isApproved(document) ? document.previous : null) ?? document.base;
}

function useLane(): Lane {
  const { document } = useClipEditor();
  const frames = useEditedFrames();
  const available = useClipState((state) => state.lanes);
  const resize = useClipState((state) => state.resize);
  return laneLayout(
    frames,
    referenceTrack(document).frames,
    available,
    resize?.scale
  );
}

function CellBody({
  frame,
  width,
  baseMs,
  unitMs,
  marked = false,
}: {
  frame: ClipFrame;
  width: number;
  baseMs?: number;
  unitMs: number;
  /** Changed since the base, which the approval review points out. */
  marked?: boolean;
}) {
  const { document, pictures } = useClipEditor();
  const held = heldTimes(frame.durationMs, unitMs);
  const changed = baseMs !== undefined && baseMs !== frame.durationMs;
  return (
    <>
      <span className="clip-cell-picture">
        <FramePicture
          frame={frame}
          pictures={pictures}
          pictureSize={document.pictureSize}
        />
        {!frame.hidden && held !== undefined && width >= heldRoom && (
          <span className="clip-cell-held">
            <b>Held {held}×</b>
            <small data-changed={changed || undefined}>
              {changed ? `was ${baseMs}` : `${frame.durationMs} ms`}
            </small>
          </span>
        )}
      </span>
      <span className="clip-cell-label">
        {frame.hidden && <EyeOff aria-hidden="true" size={13} />}
        <b>F{frame.id}</b>
        {marked && !frame.hidden && (
          <i className="clip-cell-changed" title="Changed" />
        )}
        {hasFeet(document) &&
          !frame.hidden &&
          frame.feet !== frame.rootOffset && <NoticeMark />}
        {!frame.hidden && <span>{frame.durationMs}</span>}
      </span>
    </>
  );
}

/** Drags the right edge of the selected frame. The number field does the
 * same without a pointer. */
function EdgeHandle({ cell, scale }: { cell: LaneCell; scale: number }) {
  const { store, act } = useClipEditor();
  const follow = useLaneGesture();
  const { frame } = cell;
  const start = (event: PointerEvent<HTMLSpanElement>) => {
    event.stopPropagation();
    const from = event.clientX;
    follow(event, {
      cancelOnEscape: true,
      threshold: dragThreshold,
      onMove: ({ x }) => {
        const ms = frame.durationMs + (x - from) / scale;
        const durationMs = Math.min(
          clipFrameLongestMs,
          Math.max(10, Math.round(ms / 10) * 10)
        );
        store.setState((state) => ({
          ...state,
          resize: { frame: frame.id, durationMs, scale },
        }));
      },
      onEnd: (_event, canceled) => {
        const { resize } = store.get();
        if (
          canceled ||
          resize === undefined ||
          resize.durationMs === frame.durationMs
        ) {
          store.setState((state) => ({ ...state, resize: undefined }));
          return;
        }
        void (async () => {
          await act({
            type: "setDuration",
            frame: frame.id,
            durationMs: resize.durationMs,
          });
          store.setState((state) => ({ ...state, resize: undefined }));
        })();
      },
    });
  };
  return (
    <span
      className="clip-edge-handle"
      aria-hidden="true"
      onPointerDown={start}
    />
  );
}

function FrameCell({
  cell,
  lane,
  unitMs,
  review,
}: {
  cell: LaneCell;
  lane: Lane;
  unitMs: number;
  review: boolean;
}) {
  const { document, store, act } = useClipEditor();
  const follow = useLaneGesture();
  const { shown, playing, showFrame } = useClipPlayback();
  const move = useClipState((state) => state.move);
  const { frame, width } = cell;
  const current = shown?.id === frame.id;
  const lift = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || review) {
      return;
    }
    const from = event.clientX;
    const list = event.currentTarget.closest(".clip-lane");
    follow(event, {
      threshold: dragThreshold,
      cancelOnEscape: true,
      onStart: () => {
        showFrame(frame.id);
      },
      onMove: ({ x }) => {
        const left = list?.getBoundingClientRect().left ?? 0;
        store.setState((state) => ({
          ...state,
          move: {
            frame: frame.id,
            to: dropIndex(lane, frame.id, x - left),
            x: cell.x + x - from,
          },
        }));
      },
      onEnd: (_event, canceled) => {
        const target = store.get().move;
        const index = document.edit.frames.findIndex(
          ({ id }) => id === frame.id
        );
        void (async () => {
          if (!canceled && target !== undefined && target.to !== index) {
            await act({ type: "move", frame: frame.id, to: target.to });
          }
          store.setState((state) => ({ ...state, move: undefined }));
        })();
      },
    });
  };
  if (move?.frame === frame.id) {
    return (
      <div className="clip-cell" data-state="lifted" style={{ width }}>
        <span>F{frame.id} was here</span>
      </div>
    );
  }
  let state: "playing" | "selected" | undefined;
  if (current && move === undefined) {
    state = playing ? "playing" : "selected";
  }
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- The listbox moves its selection with the arrow keys.
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A select cannot hold frames people drag.
      role="option"
      className="clip-cell"
      aria-selected={current}
      aria-label={`F${frame.id}, ${frame.hidden ? "hidden" : `${frame.durationMs} ms`}`}
      tabIndex={current ? 0 : -1}
      data-frame={frame.id}
      data-state={state}
      data-hidden={frame.hidden || undefined}
      style={{ width }}
      onPointerDown={lift}
      onClick={() => {
        showFrame(frame.id);
      }}
    >
      <CellBody
        frame={frame}
        width={width}
        unitMs={unitMs}
        marked={
          review &&
          document.changes.some(
            (change) => "frame" in change && change.frame === frame.id
          )
        }
        baseMs={
          document.base.frames.find(({ id }) => id === frame.id)?.durationMs
        }
      />
      {state === "selected" && !frame.hidden && !review && (
        <EdgeHandle cell={cell} scale={lane.scale} />
      )}
    </div>
  );
}

function Ruler({ lane }: { lane: Lane }) {
  const { timeline, seek } = useClipPlayback();
  const follow = useLaneGesture();
  const ms = useClipPosition();
  const visible = lane.cells.filter(({ frame }) => !frame.hidden);
  const last = visible.at(-1);
  const scrub = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) {
      return;
    }
    const { left } = event.currentTarget.getBoundingClientRect();
    const show = (x: number) => {
      seek(Math.round(laneTime(lane, x - left)));
    };
    show(event.clientX);
    follow(event, {
      onMove: ({ x }) => {
        show(x);
      },
      onEnd: () => {
        /* Every move already stands. */
      },
    });
  };
  const step = (event: KeyboardEvent) => {
    const position = Math.round(ms);
    const goal = new Map([
      ["ArrowLeft", position - 10],
      ["ArrowRight", position + 10],
      ["Home", 0],
      ["End", timeline.lengthMs],
    ]).get(event.key);
    if (goal !== undefined && !event.altKey) {
      event.preventDefault();
      seek(Math.min(timeline.lengthMs, Math.max(0, goal)));
    }
  };
  return (
    <div
      className="clip-ruler"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The ruler maps px to time unevenly, which a range input cannot.
      role="slider"
      tabIndex={0}
      aria-label="Position in the clip"
      aria-valuemin={0}
      aria-valuemax={timeline.lengthMs}
      aria-valuenow={Math.round(ms)}
      aria-valuetext={`${Math.round(ms)} of ${timeline.lengthMs} ms`}
      onPointerDown={scrub}
      onKeyDown={step}
    >
      {visible
        .filter((cell) => cell !== last || cell.width >= 80)
        .map(({ frame, x, startMs }) => (
          <span key={frame.id} style={{ left: x === 0 ? 6 : x }}>
            {startMs}
          </span>
        ))}
      {last && (
        <span
          data-end
          style={{ left: last.x + last.width }}
        >{`${timeline.lengthMs} ms`}</span>
      )}
    </div>
  );
}

function Playhead({ lane }: { lane: Lane }) {
  const { shown, playing } = useClipPlayback();
  const ms = useClipPosition();
  // A hidden frame takes no time, so the line stops short before its cell.
  const skipped =
    !playing && shown?.hidden
      ? lane.cells.find(({ frame }) => frame.id === shown.id)
      : undefined;
  const x = skipped ? Math.max(0, skipped.x - 2) : Math.floor(laneX(lane, ms));
  return (
    <span
      className="clip-playhead"
      aria-hidden="true"
      data-short={skipped !== undefined || undefined}
      style={{ transform: `translateX(${x}px)` }}
    />
  );
}

function DropSlot({ lane }: { lane: Lane }) {
  const { document } = useClipEditor();
  const move = useClipState((state) => state.move);
  const cell = lane.cells.find(({ frame }) => frame.id === move?.frame);
  if (move === undefined || cell === undefined) {
    return null;
  }
  const slot = dropX(lane, move);
  const width = Math.min(102, cell.width);
  return (
    <>
      <span
        className="clip-drop-line"
        aria-hidden="true"
        style={{ left: slot - 2 }}
      />
      <div
        className="clip-cell clip-lifted"
        aria-hidden="true"
        style={{ width, left: move.x ?? slot + 16 }}
      >
        <CellBody
          frame={cell.frame}
          width={width}
          unitMs={unitDuration(document.base.frames)}
        />
      </div>
    </>
  );
}

/** Ruler, edited frames and the reference below them, on one time scale. */
export function TimelineLanes({
  review = false,
}: {
  /** Only shows the frames, marks the changed ones and the one on screen. */
  review?: boolean;
}) {
  const { document, names, store } = useClipEditor();
  const { showFrame, shown } = useClipPlayback();
  const lane = useLane();
  const approved = isApproved(document);
  const reference = referenceTrack(document);
  const referenceTone = document.base.revision ? "approved" : "review";
  const compared = !approved || document.previous !== null;
  const unitMs = unitDuration(document.base.frames);
  const walk = (event: KeyboardEvent<HTMLElement>) => {
    const steps = new Map([
      ["ArrowLeft", -1],
      ["ArrowRight", 1],
    ]);
    const step = steps.get(event.key);
    const { frames } = document.edit;
    if (step === undefined || event.altKey) {
      return;
    }
    event.preventDefault();
    const focused = Number(
      event.target instanceof HTMLElement
        ? event.target.dataset.frame
        : undefined
    );
    const next = frames[frames.findIndex(({ id }) => id === focused) + step];
    if (next !== undefined) {
      showFrame(next.id);
      event.currentTarget
        .querySelector<HTMLElement>(`[data-frame="${next.id}"]`)
        ?.focus();
    }
  };
  return (
    <div className="clip-lanes" ref={useGestureTeardown(store)}>
      <div className="clip-lane-names" aria-hidden="true">
        <span data-tone={approved ? "approved" : "edit"}>
          {approved ? names.base : "Edit"}
        </span>
        {compared && (
          <span data-tone={approved ? "kept" : referenceTone}>
            {approved ? names.previous : names.base}
          </span>
        )}
      </div>
      <div className="clip-lane-scroll">
        <div ref={useLanesMeasure(store)} />
        <div className="clip-lane" style={{ width: lane.width }}>
          <Ruler lane={lane} />
          {/* oxlint-disable-next-line jsx-a11y/interactive-supports-focus -- The selected frame holds the tab stop. */}
          <div
            className="clip-cells"
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A select cannot hold frames people drag.
            role="listbox"
            aria-label="Frames"
            aria-orientation="horizontal"
            onKeyDown={walk}
          >
            {lane.cells.map((cell) => (
              <FrameCell
                key={cell.frame.id}
                cell={cell}
                lane={lane}
                unitMs={unitMs}
                review={review}
              />
            ))}
          </div>
          {compared && (
            <fieldset
              className="clip-reference-lane"
              aria-label={`${approved ? names.previous : names.base} frames`}
            >
              {lane.base.map(({ frame, width }) => (
                <span
                  key={frame.id}
                  data-tone={document.base.revision ? undefined : "review"}
                  data-current={(review && frame.id === shown?.id) || undefined}
                  style={{ width }}
                >
                  F{frame.id} {frame.durationMs}
                </span>
              ))}
              <small>{reference.lengthMs} ms</small>
            </fieldset>
          )}
          <Playhead lane={lane} />
          <DropSlot lane={lane} />
        </div>
      </div>
    </div>
  );
}
