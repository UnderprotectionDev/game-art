import { describe, expect, it } from "vitest";

import { estimateSquareGrid } from "../src/renderer/features/image-viewer/store/grid-settings";

describe(estimateSquareGrid, () => {
  it("uses the longer source and target sides", () => {
    expect(
      estimateSquareGrid(
        { width: 1312, height: 1199 },
        { width: 64, height: 64 }
      )
    ).toStrictEqual({ pitchX: 20.5, pitchY: 20.5, phaseX: 0, phaseY: 0 });
  });
});
