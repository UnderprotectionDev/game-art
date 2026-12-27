import type { ClipFrame, ClipTrack } from "@gameartcraft/contracts";

import type { ClipEditorState } from "./clip-editor-store";
import { clipTimeline, unitDuration } from "./clip-timeline";

export type LoopView = "point" | "whole";

/** A part of the shared time. 0 is a loop point of every clip. */
export interface LoopSpan {
  fromMs: number;
  toMs: number;
}

/** Four frames before the loop point and two after it, as Paper draws. */
const unitsBefore = 4;
const unitsAfter = 2;

const divisor = (a: number, b: number): number =>
  b === 0 ? a : divisor(b, a % b);

/** The duration most frames of all tracks share. */
export function sharedUnit(tracks: readonly ClipTrack[]) {
  return unitDuration(tracks.flatMap(({ frames }) => frames));
}

function pointSpan(tracks: readonly ClipTrack[]): LoopSpan {
  const unit = sharedUnit(tracks);
  return { fromMs: -unitsBefore * unit, toMs: unitsAfter * unit };
}

/** What playback repeats. Whole loops run until all clips meet at their loop
 * points again, so none of them is ever cut short. */
export function playedSpan(
  view: LoopView,
  tracks: readonly ClipTrack[]
): LoopSpan {
  if (view === "point") {
    return pointSpan(tracks);
  }
  const toMs = tracks.reduce(
    (all, { lengthMs }) => (all / divisor(all, lengthMs)) * lengthMs,
    1
  );
  return { fromMs: 0, toMs };
}

/** What the rows show, on one time scale. */
export function shownSpan(
  view: LoopView,
  tracks: readonly ClipTrack[]
): LoopSpan {
  return view === "point"
    ? pointSpan(tracks)
    : {
        fromMs: 0,
        toMs: Math.max(1, ...tracks.map(({ lengthMs }) => lengthMs)),
      };
}

/** The last frame of a clip that plays once stays; it never starts again. */
function endsAt({ plays, lengthMs }: ClipTrack, view: LoopView) {
  if (plays === "loop") {
    return Number.POSITIVE_INFINITY;
  }
  return view === "point" ? 0 : lengthMs;
}

export function loopFrameAt(
  track: ClipTrack,
  view: LoopView,
  ms: number
): ClipFrame | undefined {
  const timeline = clipTimeline(track.frames);
  const { lengthMs } = timeline;
  if (ms >= endsAt(track, view)) {
    return timeline.playing.at(-1);
  }
  return timeline.frameAt(((ms % lengthMs) + lengthMs) % lengthMs);
}

export interface LoopCell extends LoopSpan {
  key: string;
  frame: ClipFrame;
}

/** The frames of one track inside `span`, cut at its edges. */
export function loopCells(
  track: ClipTrack,
  view: LoopView,
  span: LoopSpan
): LoopCell[] {
  const { playing, startOf, lengthMs } = clipTimeline(track.frames);
  const end = Math.min(span.toMs, endsAt(track, view));
  const cells: LoopCell[] = [];
  const first =
    track.plays === "once" && view === "point"
      ? -1
      : Math.floor(span.fromMs / lengthMs);
  for (let start = first * lengthMs; start < end; start += lengthMs) {
    for (const frame of playing) {
      const at = start + startOf(frame.id);
      const fromMs = Math.max(at, span.fromMs);
      const toMs = Math.min(at + frame.durationMs, end);
      if (fromMs < toMs) {
        cells.push({ key: `${start}:${frame.id}`, frame, fromMs, toMs });
      }
    }
  }
  return cells;
}

/** The loop points of one track inside `span`. */
export function loopPoints(track: ClipTrack, view: LoopView, span: LoopSpan) {
  if (track.plays === "once" || track.loop === null) {
    return [];
  }
  const points: number[] = [];
  const { lengthMs } = track;
  const first = view === "whole" ? 1 : Math.ceil(span.fromMs / lengthMs);
  for (let ms = first * lengthMs; ms <= span.toMs; ms += lengthMs) {
    // Adding zero turns -0 into 0.
    points.push(ms + 0);
  }
  return points;
}

/** When any of the clips next shows another frame. */
export function nextChange(
  tracks: readonly ClipTrack[],
  view: LoopView,
  ms: number
) {
  const { fromMs, toMs } = playedSpan(view, tracks);
  const changes = tracks.flatMap((track) => {
    const { playing, startOf, lengthMs } = clipTimeline(track.frames);
    return playing
      .map(({ id }) => {
        const start = startOf(id);
        return start + (Math.floor((ms - start) / lengthMs) + 1) * lengthMs;
      })
      .filter((at) => at < endsAt(track, view));
  });
  const next = Math.min(...changes);
  return next < toMs ? next + 0 : fromMs;
}

/** A moment at which every clip shows its last frame. */
export function lastFrames(tracks: readonly ClipTrack[], view: LoopView) {
  const shortest = Math.min(
    ...tracks.map(
      ({ frames }) => clipTimeline(frames).playing.at(-1)?.durationMs ?? 1
    )
  );
  return view === "point"
    ? Math.max(-shortest, playedSpan(view, tracks).fromMs)
    : playedSpan(view, tracks).toMs - shortest;
}

export interface SharedCanvas {
  width: number;
  height: number;
  root: { x: number; y: number };
}

/** One canvas that holds every track with its root on the same spot. */
export function sharedCanvas(tracks: readonly ClipTrack[]): SharedCanvas {
  const x = Math.max(...tracks.map(({ root }) => root.x));
  const y = Math.max(...tracks.map(({ root }) => root.y));
  const right = tracks.map(({ canvas, root }) => canvas.width - root.x);
  const below = tracks.map(({ canvas, root }) => canvas.height - root.y);
  return {
    width: x + Math.max(...right),
    height: y + Math.max(...below),
    root: { x, y },
  };
}

/** `frame` of `track`, moved onto the shared canvas. */
export function placedFrame(
  frame: ClipFrame,
  track: ClipTrack,
  { root }: SharedCanvas
): ClipFrame {
  return {
    ...frame,
    position: {
      x: frame.position.x + root.x - track.root.x,
      y: frame.position.y + root.y - track.root.y,
    },
  };
}

/** Room for a stage's name above the picture and the edge below it. */
const labelRoom = 42;

/** Whole device pixels for one picture pixel, the same on every side. */
export function loopScale(
  { zoom, stage }: Pick<ClipEditorState, "zoom" | "stage">,
  canvas: { width: number; height: number },
  dpr: number
) {
  if (zoom === "actual") {
    return 1;
  }
  if (zoom !== "fit") {
    return zoom;
  }
  return Math.max(
    1,
    Math.floor(
      dpr *
        Math.min(
          stage.width / canvas.width,
          (stage.height - labelRoom) / canvas.height
        )
    )
  );
}
