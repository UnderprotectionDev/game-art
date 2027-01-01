import type { ClipFrame } from "@gameartcraft/contracts";

/** The frame a person is moving and the clip index it would land on. */
export interface FrameMove {
  frame: number;
  to: number;
}

/** What plays when. Hidden frames keep their place but take no time. */
export function clipTimeline<
  Frame extends Pick<ClipFrame, "id" | "hidden" | "durationMs">,
>(frames: readonly Frame[]) {
  const playing = frames.filter(({ hidden }) => !hidden);
  const starts = new Map<number, number>();
  let lengthMs = 0;
  for (const { id, hidden, durationMs } of frames) {
    starts.set(id, lengthMs);
    lengthMs += hidden ? 0 : durationMs;
  }
  const startOf = (id: number) => starts.get(id) ?? 0;
  return {
    frames,
    playing,
    lengthMs,
    startOf,
    frameAt: (ms: number) =>
      playing.findLast(({ id }) => startOf(id) <= ms) ?? playing[0],
    /** 1-based place among the frames that play, 0 while hidden. */
    placeOf: (id: number) => playing.findIndex((frame) => frame.id === id) + 1,
    neighbours: (id: number, wraps: boolean) => {
      const index = playing.findIndex((frame) => frame.id === id);
      if (index === -1 || playing.length < 2) {
        return {};
      }
      return {
        before: playing[index - 1] ?? (wraps ? playing.at(-1) : undefined),
        after: playing[index + 1] ?? (wraps ? playing[0] : undefined),
      };
    },
  };
}

export type ClipTimeline = ReturnType<typeof clipTimeline<ClipFrame>>;

/** How long each frame of a newly generated clip stays. */
export const generatedFrameMs = 80;

/** The duration most frames share; "2×" and "held" count from it. */
export function unitDuration(frames: readonly ClipFrame[]) {
  const counts = new Map<number, number>();
  for (const { durationMs, hidden } of frames) {
    if (!hidden) {
      counts.set(durationMs, (counts.get(durationMs) ?? 0) + 1);
    }
  }
  const [first] = [...counts].toSorted(([a, x], [b, y]) => y - x || a - b);
  return first?.[0] ?? generatedFrameMs;
}

/** How many whole units a frame is held for, when it is held at all. */
export function heldTimes(durationMs: number, unitMs: number) {
  const times = durationMs / unitMs;
  return Number.isInteger(times) && times > 1 ? times : undefined;
}

export function movedOrder(
  frames: readonly ClipFrame[],
  { frame, to }: FrameMove
) {
  const moving = frames.find(({ id }) => id === frame);
  return moving === undefined
    ? [...frames]
    : frames.filter(({ id }) => id !== frame).toSpliced(to, 0, moving);
}

export interface LaneCell {
  frame: ClipFrame;
  x: number;
  width: number;
  startMs: number;
  endMs: number;
}

export interface Lane {
  /** px for one ms. */
  scale: number;
  cells: LaneCell[];
  base: LaneCell[];
  width: number;
}

const hiddenWidth = 48;
const narrowest = 40;
/** Room kept after the lanes for their last label. */
const laneEnd = 6;
const baseEnd = 60;

function laneCells(
  frames: readonly ClipFrame[],
  scale: number,
  hiddenCell: number
) {
  let x = 0;
  let startMs = 0;
  return frames.map((frame) => {
    const ms = frame.hidden ? 0 : frame.durationMs;
    const width = frame.hidden ? hiddenCell : Math.max(narrowest, ms * scale);
    const cell = { frame, x, width, startMs, endMs: startMs + ms };
    x += width;
    startMs += ms;
    return cell;
  });
}

function endOf(cells: readonly LaneCell[]) {
  const last = cells.at(-1);
  return last === undefined ? 0 : last.x + last.width;
}

/** Places both tracks on one time scale that fills `available`. A drag keeps
 * the scale it started with, so the edge stays under the pointer. */
export function laneLayout(
  frames: readonly ClipFrame[],
  baseFrames: readonly ClipFrame[],
  available: number,
  fixedScale?: number
): Lane {
  const hidden = frames.filter((frame) => frame.hidden).length;
  const baseVisible = baseFrames.filter((frame) => !frame.hidden);
  const { lengthMs } = clipTimeline(frames);
  const baseMs = clipTimeline(baseFrames).lengthMs;
  const scale =
    fixedScale ??
    Math.max(
      0.01,
      Math.min(
        (available - laneEnd - hidden * hiddenWidth) / Math.max(1, lengthMs),
        (available - baseEnd) / Math.max(1, baseMs)
      )
    );
  const cells = laneCells(frames, scale, hiddenWidth);
  const base = laneCells(baseVisible, scale, 0);
  return {
    scale,
    cells,
    base,
    width: Math.max(endOf(cells) + laneEnd, endOf(base) + baseEnd),
  };
}

export function laneX({ cells }: Lane, ms: number) {
  const cell =
    cells.find(({ endMs, startMs }) => startMs <= ms && ms < endMs) ??
    cells.findLast(({ frame }) => !frame.hidden);
  if (cell === undefined) {
    return 0;
  }
  const share = (ms - cell.startMs) / (cell.endMs - cell.startMs);
  return cell.x + Math.min(1, share) * cell.width;
}

export function laneTime({ cells }: Lane, x: number) {
  const cell = cells.findLast((candidate) => candidate.x <= x) ?? cells[0];
  if (cell === undefined) {
    return 0;
  }
  const share = Math.min(1, Math.max(0, (x - cell.x) / cell.width));
  return cell.startMs + share * (cell.endMs - cell.startMs);
}

/** The clip index `frame` gets when it is let go at `x`. */
export function dropIndex({ cells }: Lane, frame: number, x: number) {
  const edges = [...cells.map((cell) => cell.x), endOf(cells)];
  const distance = (edge: number) => Math.abs(edge - x);
  const nearest = Math.min(...edges.map(distance));
  const edge = edges.findIndex((candidate) => distance(candidate) === nearest);
  const from = cells.findIndex((cell) => cell.frame.id === frame);
  return edge > from ? edge - 1 : edge;
}

/** Where the drop line stands for a move. */
export function dropX({ cells }: Lane, { frame, to }: FrameMove) {
  const others = cells.filter((cell) => cell.frame.id !== frame);
  const before = others[to];
  return before === undefined ? endOf(cells) : before.x;
}
