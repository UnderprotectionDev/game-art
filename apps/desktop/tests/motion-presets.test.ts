import { describe, expect, it } from "vitest";

import motionNames from "../../../packages/contracts/tests/fixtures/motion-names.json";
import { motionPresets } from "../src/renderer/features/animations/ui/motion-presets";

describe("motion presets", () => {
  it("have the names the core searches them by", () => {
    expect(
      motionPresets.map(({ label, prompt }) => ({ label, prompt }))
    ).toStrictEqual(motionNames);
  });
});
