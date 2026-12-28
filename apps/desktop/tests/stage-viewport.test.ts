import { describe, expect, it } from "vitest";

import { boundedPan } from "../src/renderer/features/editor/ui/workspace/stage-viewport";
import { createWheelSteps } from "../src/renderer/features/image-viewer/canvas/wheel-steps";

describe("wheel zoom", () => {
  it("moves one step per mouse notch", () => {
    const step = createWheelSteps();
    expect(step({ deltaY: -100, ctrlKey: false, timeStamp: 10 })).toBe(1);
    expect(step({ deltaY: 100, ctrlKey: false, timeStamp: 20 })).toBe(-1);
  });

  it("adds up small trackpad deltas and forgets them after a pause or a turn", () => {
    const step = createWheelSteps();
    const scroll = (deltaY: number, timeStamp: number) =>
      step({ deltaY, ctrlKey: false, timeStamp });
    expect([scroll(-15, 0), scroll(-15, 10), scroll(-15, 20)]).toStrictEqual([
      0, 0, 1,
    ]);
    expect([scroll(-30, 30), scroll(-30, 400)]).toStrictEqual([0, 0]);
    expect(scroll(30, 410)).toBe(0);
  });

  it("answers a pinch sooner than a scroll", () => {
    const step = createWheelSteps();
    expect(step({ deltaY: -9, ctrlKey: true, timeStamp: 0 })).toBe(1);
  });
});

describe("pan bounds", () => {
  const image = { width: 100, height: 100 };
  const pane = { width: 400, height: 400 };

  it("holds an image that fits at the centre", () => {
    expect(boundedPan({ x: 0.4, y: -0.4 }, image, 2, pane)).toStrictEqual({
      x: 0,
      y: -0,
    });
  });

  it("lets a larger image move until its edge clears the pane by 40 px", () => {
    expect(boundedPan({ x: 5, y: -5 }, image, 8, pane)).toStrictEqual({
      x: 0.3,
      y: -0.3,
    });
  });
});
