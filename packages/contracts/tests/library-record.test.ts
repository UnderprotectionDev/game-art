import { describe, expect, it } from "vitest";

import { contract, libraryRecordResultSchema } from "../src";
import examples from "./fixtures/library-record.json";

describe("Library Record contract", () => {
  it("round trips record inspection with separate approval, terminal and reference evidence", () => {
    const procedure = contract.library.record["~orpc"];
    expect(procedure.inputSchema?.parse(examples.input)).toStrictEqual(
      examples.input
    );
    expect(procedure.outputSchema?.parse(examples.detail)).toStrictEqual(
      examples.detail
    );
    expect(
      libraryRecordResultSchema.parse({ Ok: examples.detail })
    ).toStrictEqual({
      Ok: examples.detail,
    });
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
