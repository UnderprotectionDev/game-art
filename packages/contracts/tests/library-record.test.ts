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
