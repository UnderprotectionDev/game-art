import type { ClipFrame } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Toggle } from "@gameartcraft/ui/components/toggle";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useEffect, useEffectEvent } from "react";
import type { RefObject } from "react";

import { acceptsShortcuts, clipShortcuts } from "../../../../shortcuts";
import { dims } from "../../../editor/ui/workspace/editor-env";
import { share } from "../../canvas/clip-painter";
import type { ClipLayer } from "../../canvas/clip-painter";
import { hasFeet } from "../../store/clip-align";
import { movedOrder } from "../../store/clip-timeline";
import type { FrameMove } from "../../store/clip-timeline";
import {
  useClipEditor,
  useClipPlayback,
  useClipState,
  useStageScale,
} from "./clip-editor-env";
import { ClipEditorLayout } from "./clip-editor-shell";
import { ClipPlaybackBar, NoticeMark, PlaybackHint } from "./clip-playback-bar";
import { ClipCanvas, ClipStage, StageNote } from "./clip-stage";
import type { DurationForm } from "./duration-form";
import { TimelineInspector } from "./timeline-inspector";
import { TimelineLanes } from "./timeline-lanes";
import { TrueSizeCard } from "./true-size";

import "./timeline-mode.css";

function between(frames: readonly ClipFrame[], id: number) {
  const index = frames.findIndex((frame) => frame.id === id);
  return { before: frames[index - 1], after: frames[index + 1] };
}

function MoveNotes({ move }: { move: FrameMove }) {
  const { frames } = useClipEditor().document.edit;
  const was = between(frames, move.frame);
  const now = between(movedOrder(frames, move), move.frame);
  return (
    <>
      <StageNote
        side="before"
        tone="move"
        title={
          now.before === undefined ? "plays first" : `after F${now.before.id}`
        }
        detail={
          was.before === undefined ? "was first" : `was after F${was.before.id}`
        }
      />
      <StageNote
        side="after"
        tone="move"
        title={
          now.after === undefined ? "plays last" : `before F${now.after.id}`
        }
        detail={
          was.after === undefined ? "was last" : `was before F${was.after.id}`
        }
      />
    </>
  );
}

function EdgeNote({
  edge: { side, at, from, to },
}: {
  edge: NonNullable<ClipFrame["edge"]>;
}) {
  const { width, height } = useClipEditor().document.edit.canvas;
  const upright = side === "left" || side === "right";
  return (
    <div
      className="clip-edge-mark"
      data-side={side}
      style={
        upright
          ? {
              left: share(at, width),
              top: share(from, height),
              height: share(to - from, height),
            }
          : {
              left: share(from, width),
              top: share(at, height),
              width: share(to - from, width),
            }
      }
    >
      <p>
        <b>Drawing reaches the cell edge</b>
        <span>Part of it may be cut off here.</span>
      </p>
    </div>
  );
}

function OnionToggle({ resting }: { resting: "playing" | "off" | undefined }) {
  const { store } = useClipEditor();
  const onion = useClipState((state) => state.onion);
  const shown = onion && resting === undefined;
  let label = "Onion skin off";
  if (shown) {
    label = "Onion skin";
  } else if (onion && resting === "playing") {
    label = "Onion skin rests while playing";
  }
  return (
    <Toggle
      className="clip-onion"
      pressed={onion}
      aria-label="Onion skin"
      aria-disabled={resting === undefined ? undefined : true}
      onPressedChange={(next) => {
        if (resting === undefined) {
          store.setState((state) => ({ ...state, onion: next }));
        }
      }}
    >
      {label}
      {shown && (
        <>
          <span data-ghost="before">1 before</span>
          <span data-ghost="after">1 after</span>
        </>
      )}
    </Toggle>
  );
}

const ghostDetail = (ghost: ClipFrame, wraps: boolean) =>
  wraps ? "the loop wraps here" : `${ghost.durationMs} ms`;

function GhostNotes({
  frame,
  before,
  after,
}: {
  frame: ClipFrame;
  before?: ClipFrame;
  after?: ClipFrame;
}) {
  const { timeline } = useClipPlayback();
  const place = timeline.placeOf(frame.id);
  return (
    <>
      {before && (
        <StageNote
          side="before"
          tone="onion"
          title={`F${before.id} before`}
          detail={ghostDetail(before, place === 1)}
        />
      )}
      {after && (
        <StageNote
          side="after"
          tone="onion"
          title={`F${after.id} after`}
          detail={ghostDetail(after, place === timeline.playing.length)}
        />
      )}
    </>
  );
}

function TimelineStage() {
  const { document, pictures, store } = useClipEditor();
  const { timeline, shown, playing } = useClipPlayback();
  const move = useClipState((state) => state.move);
  const onion = useClipState((state) => state.onion);
  const { canvas, plays, frames } = document.edit;
  const scale = useStageScale();
  const frame = (move && frames.find(({ id }) => id === move.frame)) ?? shown;
  if (frame === undefined) {
    return null;
  }
  let resting: "playing" | "off" | undefined;
  if (playing) {
    resting = "playing";
  } else if (move !== undefined || frame.hidden) {
    resting = "off";
  }
  const { before, after } =
    onion && resting === undefined
      ? timeline.neighbours(frame.id, plays === "loop")
      : {};
  const layers: ClipLayer[] = [
    ...(before ? [{ frame: before, ghost: "before" as const }] : []),
    ...(after ? [{ frame: after, ghost: "after" as const }] : []),
    { frame },
  ];
  return (
    <ClipStage
      store={store}
      title={`F${frame.id}`}
      detail={`${frame.hidden ? "hidden" : `${frame.durationMs} ms`} · ${dims(canvas)} · ${scale}×`}
      tools={<OnionToggle resting={resting} />}
    >
      <ClipCanvas
        layers={layers}
        canvas={canvas}
        pictureSize={document.pictureSize}
        pictures={pictures}
        scale={scale}
        label={`F${frame.id}${frame.hidden ? ", hidden" : ""}`}
      >
        {move !== undefined && <MoveNotes move={move} />}
        <GhostNotes frame={frame} before={before} after={after} />
        {frame.edge !== null && !playing && move === undefined && !after && (
          <EdgeNote edge={frame.edge} />
        )}
      </ClipCanvas>
    </ClipStage>
  );
}

/** Points at the first frame that stands off its height; Align fixes it. */
function HeightHint() {
  const { document, store } = useClipEditor();
  const frame = document.edit.frames.find(
    ({ hidden, feet, rootOffset }) => !hidden && feet !== rootOffset
  );
  if (frame === undefined || !hasFeet(document)) {
    return null;
  }
  const { id, feet } = frame;
  const place =
    feet === 0
      ? "on the ground"
      : `${Math.abs(feet)} px ${feet > 0 ? "above" : "below"} the ground`;
  return (
    <PlaybackHint>
      <NoticeMark />
      <span>
        F{id} is {place}
      </span>
      <Button
        variant="ghost"
        onClick={() => {
          store.setState((state) => ({
            ...state,
            mode: "align",
            selected: id,
          }));
        }}
      >
        Open in Align →
      </Button>
    </PlaybackHint>
  );
}

/** Frames keep their numbers, so this is the pose the generated clip opened
 * with, wherever it plays now. */
const openingFrame = 1;

/** Plays the first frame, or the one the generated clip opened with, once more
 * at the end. */
function RepeatAtEnd() {
  const { document, act, store } = useClipEditor();
  const { selected, playing, timeline } = useClipPlayback();
  const [first] = timeline.playing;
  if (
    playing ||
    first === undefined ||
    selected === undefined ||
    selected.hidden ||
    (selected.id !== first.id && selected.id !== openingFrame) ||
    timeline.playing.length < 2
  ) {
    return null;
  }
  return (
    <Button
      variant="ghost"
      className="clip-repeat-end"
      aria-label={`Play F${selected.id} again at the end`}
      title={`Play F${selected.id} again at the end`}
      onClick={() => {
        void (async () => {
          const known = new Set(document.edit.frames.map(({ id }) => id));
          const next = await act({ type: "repeat", frame: selected.id });
          const added = next?.edit.frames.find(({ id }) => !known.has(id));
          if (added) {
            store.setState((state) => ({ ...state, selected: added.id }));
          }
        })();
      }}
    >
      + F{selected.id} at end
    </Button>
  );
}

function TimelineTransport() {
  const { document } = useClipEditor();
  const { timeline, shown, selected, playing } = useClipPlayback();
  const move = useClipState((state) => state.move);
  const { frames } = document.edit;
  const count = timeline.playing.length;
  let note = `${count} of ${frames.length} frames play`;
  if (move !== undefined) {
    const { before } = between(movedOrder(frames, move), move.frame);
    const goal = before === undefined ? "first" : `after F${before.id}`;
    note = `Let go to put F${move.frame} ${goal}`;
  } else if (playing) {
    note =
      shown === undefined
        ? note
        : `F${shown.id} · plays ${timeline.placeOf(shown.id)} of ${count}`;
  } else if (selected?.hidden === true) {
    note = `playback skips F${selected.id}`;
  }
  return (
    <ClipPlaybackBar note={note} live={!playing}>
      {move === undefined ? (
        <>
          <RepeatAtEnd />
          <HeightHint />
        </>
      ) : (
        <PlaybackHint>
          <span>Without a mouse</span>
          <b>Alt ← → moves F{move.frame} · Esc cancels</b>
        </PlaybackHint>
      )}
    </ClipPlaybackBar>
  );
}

/** Alt with an arrow lifts the frame; letting go of Alt puts it down. */
function useKeyboardMove(surface: RefObject<HTMLElement | null>) {
  const { document, store, act } = useClipEditor();
  const { selected, playing, showFrame } = useClipPlayback();
  const { frames } = document.edit;
  const lifted = useClipState(
    ({ move }) => move !== undefined && move.x === undefined
  );
  const cancel = useEffectEvent(() => {
    store.setState((state) => ({ ...state, move: undefined }));
  });
  const commit = useEffectEvent(async () => {
    const { move } = store.get();
    if (
      move !== undefined &&
      frames.findIndex(({ id }) => id === move.frame) !== move.to
    ) {
      await act({ type: "move", frame: move.frame, to: move.to });
    }
    store.setState((state) => ({ ...state, move: undefined }));
  });
  useEffect(() => {
    const listeners = new AbortController();
    const { signal } = listeners;
    const release = (event: KeyboardEvent) => {
      if (event.key === "Alt") {
        event.preventDefault();
        void commit();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
    };
    const blur = () => {
      cancel();
    };
    if (lifted) {
      window.addEventListener("keyup", release, { signal });
      window.addEventListener("keydown", escape, { capture: true, signal });
      window.addEventListener("blur", blur, { signal });
    }
    return () => {
      listeners.abort();
    };
  }, [lifted]);
  const step = (direction: 1 | -1) => {
    const { move } = store.get();
    const frame = move?.frame ?? selected?.id;
    if (frame === undefined || move?.x !== undefined) {
      return;
    }
    if (playing) {
      showFrame(frame);
    }
    const from = move?.to ?? frames.findIndex(({ id }) => id === frame);
    const to = Math.min(frames.length - 1, Math.max(0, from + direction));
    if (move !== undefined || to !== from) {
      store.setState((state) => ({ ...state, move: { frame, to } }));
    }
  };
  useHotkeys(
    [
      {
        hotkey: clipShortcuts.earlier,
        callback: () => {
          step(-1);
        },
      },
      {
        hotkey: clipShortcuts.later,
        callback: () => {
          step(1);
        },
      },
    ],
    {
      enabled: () => acceptsShortcuts(surface.current),
      ignoreInputs: true,
      conflictBehavior: "allow",
    }
  );
}

export function TimelineMode({
  surface,
  duration,
}: {
  surface: RefObject<HTMLElement | null>;
  duration: DurationForm;
}) {
  useKeyboardMove(surface);
  return (
    <ClipEditorLayout
      stage={<TimelineStage />}
      panel={
        <section className="clip-panel" aria-label="Timeline">
          <TimelineTransport />
          <TimelineLanes />
        </section>
      }
      inspector={
        <>
          <TimelineInspector duration={duration} />
          <TrueSizeCard />
        </>
      }
    />
  );
}
