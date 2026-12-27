import { clipDocumentResultSchema } from "@gameartcraft/contracts";
import type { ClipFrame } from "@gameartcraft/contracts";
import { describe, expect, it } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/clip-editing.json";
import {
  advanceClock,
  initialClock,
} from "../src/renderer/features/animations/store/clip-clock-store";
import {
  clipTimeline,
  dropIndex,
  laneLayout,
  laneX,
  laneTime,
  movedOrder,
} from "../src/renderer/features/animations/store/clip-timeline";

const parsed = clipDocumentResultSchema.parse({ Ok: examples.document });
if (!("Ok" in parsed)) {
  throw new Error("The clip fixture holds a document");
}
const document = parsed.Ok;
const { base, edit } = document;

function frames(change: (frame: ClipFrame) => Partial<ClipFrame>) {
  return base.frames.map((frame) => ({ ...frame, ...change(frame) }));
}

describe("Clip timeline", () => {
  it("skips hidden frames and keeps their place in time", () => {
    const timeline = clipTimeline(edit.frames);
    expect(timeline.lengthMs).toBe(720);
    expect(timeline.playing.map(({ id }) => id)).toStrictEqual([
      1, 2, 3, 4, 6, 7, 8,
    ]);
    expect(timeline.startOf(5)).toBe(400);
    expect(timeline.frameAt(500)?.id).toBe(6);
    expect(timeline.frameAt(720)?.id).toBe(8);
  });

  it("wraps the neighbours of the first frame over the loop", () => {
    const timeline = clipTimeline(edit.frames);
    expect(timeline.neighbours(1, true)).toMatchObject({
      before: { id: 8 },
      after: { id: 2 },
    });
    expect(timeline.neighbours(1, false).before).toBeUndefined();
    expect(timeline.neighbours(4, true).after?.id).toBe(6);
  });

  it("draws both tracks on one scale beside the hidden cells", () => {
    const lane = laneLayout(edit.frames, base.frames, 972);
    expect(lane.cells.map(({ x }) => x)).toStrictEqual([
      0, 204, 306, 408, 510, 558, 762, 864,
    ]);
    expect(lane.base.at(-1)).toMatchObject({ x: 714, width: 102 });
    expect(laneX(lane, 500)).toBe(685.5);
    expect(laneTime(lane, 685.5)).toBe(500);
    // Inside a hidden cell the time stands still.
    expect(laneTime(lane, 530)).toBe(400);
  });

  it("keeps very short frames wide enough to pick", () => {
    const lane = laneLayout(
      frames(({ id }) => ({ durationMs: id === 1 ? 60_000 : 1 })),
      base.frames,
      972
    );
    expect(Math.min(...lane.cells.map(({ width }) => width))).toBe(40);
    expect(lane.width).toBeGreaterThan(972);
  });

  it("drops a frame at the nearest edge", () => {
    const lane = laneLayout(edit.frames, base.frames, 972);
    expect(dropIndex(lane, 7, 434)).toBe(3);
    expect(dropIndex(lane, 7, 800)).toBe(6);
    expect(dropIndex(lane, 1, 966)).toBe(7);
    expect(
      movedOrder(edit.frames, { frame: 7, to: 3 }).map(({ id }) => id)
    ).toStrictEqual([1, 2, 3, 7, 4, 5, 6, 8]);
  });
});

describe("Clip clock", () => {
  const playing = { ...initialClock, playing: true };

  it("starts again at the end only while the clip repeats", () => {
    const clip = { lengthMs: 720, loops: true };
    expect(advanceClock({ ...playing, ms: 700 }, 40, clip)).toMatchObject({
      ms: 20,
      playing: true,
    });
    expect(
      advanceClock({ ...playing, ms: 700 }, 40, { ...clip, loops: false })
    ).toMatchObject({ ms: 720, playing: false });
  });

  it("plays slower and replays only the chosen range over the loop point", () => {
    const clip = { lengthMs: 720, loops: false };
    expect(advanceClock({ ...playing, speed: 0.25 }, 40, clip).ms).toBe(10);
    const seam = { ...playing, range: { fromMs: 560, toMs: 880 } };
    expect(advanceClock({ ...seam, ms: 870 }, 20, clip)).toMatchObject({
      ms: 570,
      playing: true,
    });
    expect(advanceClock({ ...seam, ms: 0 }, 10, clip).ms).toBe(730);
  });
});
