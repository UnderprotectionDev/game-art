import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { contract, exportDimensionsResultSchema } from "../src";
import examples from "./fixtures/export-inspection.json";

describe("Export PNG inspection", () => {
  it("accepts only project-scoped selection and decoded dimensions", () => {
    const procedure = contract.exports.inspectPng["~orpc"];
    expect(procedure.inputSchema?.parse(examples.input)).toStrictEqual(
      examples.input
    );
    for (const input of examples.invalidInputs) {
      expect(procedure.inputSchema?.safeParse(input).success).toBeFalsy();
    }
    for (const dimensions of examples.dimensions) {
      expect(
        exportDimensionsResultSchema.parse({ Ok: dimensions })
      ).toStrictEqual({
        Ok: dimensions,
      });
      const bytes = readFileSync(
        resolve(
          import.meta.dirname,
          "../../../crates/core/tests/fixtures/export-inspection",
          `${dimensions.width}.png`
        )
      );
      const output = {
        ...dimensions,
        preview: `data:image/png;base64,${bytes.toString("base64")}`,
      };
      expect(procedure.outputSchema?.parse(output)).toStrictEqual(output);
    }
    for (const error of examples.errors) {
      expect(exportDimensionsResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
      expect(procedure.errorMap).toHaveProperty(error);
    }
    expect(
      procedure.outputSchema?.safeParse({
        width: 32,
        height: 32,
        preview: "not png",
      }).success
    ).toBeFalsy();
  });
});
