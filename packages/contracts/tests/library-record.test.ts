import { describe, expect, it } from "vitest";

import { contract, libraryRecordResultSchema } from "../src";
import examples from "./fixtures/library-record.json";

describe("Library Record contract", () => {
  it("round trips record inspection with separate approval, terminal and reference evidence", () => {
    const procedure = contract.library.record["~orpc"];
    expect(procedure.inputSchema?.parse(examples.input)).toStrictEqual(
      examples.input
    );
    for (const detail of [
      examples.detail,
      { ...examples.detail, editSource: examples.editSource },
      {
        ...examples.detail,
        pendingPreparation: {
          targetSize: { width: 64, height: 64 },
          hd: false,
        },
        steps: examples.detail.steps.map((step) => ({
          ...step,
          fileName: "fern.png",
        })),
      },
      { ...examples.detail, pendingPreparation: { hd: false } },
      {
        ...examples.detail,
        hasScaleInput: true,
        scaleInput: { base: examples.detail.steps[0].result },
      },
      {
        ...examples.detail,
        hasScaleInput: true,
        scaleInput: { base: examples.detail.steps[0].result, savedFactor: 3 },
      },
    ]) {
      expect(procedure.outputSchema?.parse(detail)).toStrictEqual(detail);
      expect(libraryRecordResultSchema.parse({ Ok: detail })).toStrictEqual({
        Ok: detail,
      });
    }
    for (const error of examples.errors) {
      expect(libraryRecordResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
    }
    expect(
      procedure.inputSchema?.safeParse({
        ...examples.input,
        recordPath: "/tmp/record",
      }).success
    ).toBeFalsy();
  });
});
