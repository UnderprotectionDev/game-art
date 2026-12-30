import { describe, expect, it } from "vitest";

import {
  drawNineSliceInputSchema,
  nativeNineSliceDrawingResultSchema,
  nineSliceMarginsInputSchema,
  nineSliceMarginsResultSchema,
  saveNineSliceInputSchema,
} from "../src";
import examples from "./fixtures/nine-slice.json";

describe("Nine-slice contract", () => {
  it("round trips the margins, a drawing and typed failures", () => {
    for (const [schema, example] of [
      [nineSliceMarginsInputSchema, examples.marginsInput],
      [saveNineSliceInputSchema, examples.saveInput],
      [drawNineSliceInputSchema, examples.drawInput],
      [nineSliceMarginsResultSchema, examples.marginsResult],
      [nativeNineSliceDrawingResultSchema, examples.drawingResult],
    ] as const) {
      expect(schema.parse(example)).toStrictEqual(example);
    }
    for (const Err of examples.errors) {
      expect(nineSliceMarginsResultSchema.parse({ Err })).toStrictEqual({
        Err,
      });
    }
  });

  it("rejects a repeated Revision and a negative margin", () => {
    const [id] = examples.saveInput.revisionIds;
    expect(
      nineSliceMarginsInputSchema.safeParse({
        ...examples.marginsInput,
        revisionIds: [id, id],
      }).success
    ).toBeFalsy();
    expect(
      saveNineSliceInputSchema.safeParse({
        ...examples.saveInput,
        settings: { ...examples.saveInput.settings, left: -1 },
      }).success
    ).toBeFalsy();
  });
});
