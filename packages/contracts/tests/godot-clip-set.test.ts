import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  godotClipErrors,
  godotClipSetDeliveryResultSchema,
  godotClipSetDeliverySchema,
  godotClipSetInputSchema,
  godotClipSetResultSchema,
  godotClipSetViewSchema,
  startGodotClipSetInputSchema,
} from "../src/index";
import fixture from "./fixtures/godot-clip-set.json";

function expectAll(schema: z.ZodType, examples: readonly unknown[]) {
  expect(examples).not.toHaveLength(0);
  for (const example of examples) {
    expect(schema.parse(example)).toStrictEqual(example);
  }
}

describe("Godot clip set contract", () => {
  it("reads the examples shared with Rust", () => {
    expect(fixture.views[0]?.directions).toHaveLength(8);
    expectAll(godotClipSetInputSchema, fixture.inputs);
    expectAll(startGodotClipSetInputSchema, fixture.startInputs);
    expectAll(godotClipSetViewSchema, fixture.views);
    expectAll(godotClipSetDeliverySchema, fixture.deliveries);
    const errors = Object.keys(godotClipErrors).map((Err) => ({ Err }));
    expectAll(godotClipSetResultSchema, errors);
    expectAll(godotClipSetDeliveryResultSchema, errors);
  });

  it("does not start without a direction", () => {
    const [input] = fixture.startInputs;
    expect(
      startGodotClipSetInputSchema.safeParse({ ...input, facings: [] }).success
    ).toBeFalsy();
  });
});
