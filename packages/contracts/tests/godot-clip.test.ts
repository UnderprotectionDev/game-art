import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  contract,
  godotClipDeliveryResultSchema,
  godotClipDeliverySchema,
  godotClipErrors,
  godotClipInputSchema,
  godotClipResultSchema,
  godotClipViewSchema,
  godotDeliveryInputSchema,
  godotTargetInspectionSchema,
  inspectGodotTargetInputSchema,
  recordGodotCheckInputSchema,
  saveGodotTargetInputSchema,
  startGodotClipInputSchema,
} from "../src/index";
import fixture from "./fixtures/godot-clip.json";

function expectAll(schema: z.ZodType, examples: readonly unknown[]) {
  for (const example of examples) {
    expect(schema.parse(example)).toStrictEqual(example);
  }
}

describe("Godot clip delivery contract", () => {
  it("reads the examples shared with Rust", () => {
    expectAll(godotTargetInspectionSchema, fixture.inspections);
    expectAll(inspectGodotTargetInputSchema, fixture.inspectInputs);
    expectAll(saveGodotTargetInputSchema, fixture.saveInputs);
    expectAll(godotClipViewSchema, fixture.views);
    expectAll(godotClipDeliverySchema, fixture.deliveries);
    expectAll(godotClipInputSchema, [fixture.input]);
    expectAll(startGodotClipInputSchema, fixture.startInputs);
    expectAll(godotDeliveryInputSchema, [fixture.deliveryInput]);
    expectAll(recordGodotCheckInputSchema, [fixture.checkInput]);
    expect(fixture.errors.toSorted()).toStrictEqual(
      Object.keys(godotClipErrors).toSorted()
    );
    for (const error of fixture.errors) {
      expectAll(godotClipResultSchema, [{ Err: error }]);
      expectAll(godotClipDeliveryResultSchema, [{ Err: error }]);
    }
  });

  it("reads scenes whose extension is in capitals", () => {
    const [view] = fixture.views;
    const scenes = { names: ["Main.TSCN"], complete: true };
    const parse = (names: string[]) =>
      godotClipViewSchema.safeParse({ ...view, scenes: { ...scenes, names } });
    expect(parse(scenes.names).success).toBeTruthy();
    expect(parse(["Main.tres"]).success).toBeFalsy();
  });

  it("does not accept a path from the renderer", () => {
    for (const procedure of [
      contract.exports.inspectGodotTarget,
      contract.exports.saveGodotTarget,
    ]) {
      const input = procedure["~orpc"].inputSchema;
      const picked = { projectId: fixture.input.projectId, folder: "picked" };
      expect(input?.safeParse(picked).success).toBeTruthy();
      expect(
        input?.safeParse({ ...picked, root: "/games/knight" }).success
      ).toBeFalsy();
    }
  });
});
