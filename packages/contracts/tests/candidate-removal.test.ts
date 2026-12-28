import { describe, expect, it } from "vitest";

import {
  contract,
  discardErrorSchema,
  discardErrors,
  discardResultSchema,
  restoreResultSchema,
} from "../src";
import examples from "./fixtures/candidate-removal.json";

describe("Candidate removal contract", () => {
  const discard = contract.assets.discardCandidates["~orpc"];
  const restore = contract.assets.restoreDiscarded["~orpc"];

  it("round trips a removal and its undo", () => {
    expect(discard.inputSchema?.parse(examples.discardInput)).toStrictEqual(
      examples.discardInput
    );
    expect(discard.outputSchema?.parse(examples.discarded)).toStrictEqual(
      examples.discarded
    );
    expect(restore.inputSchema?.parse(examples.restoreInput)).toStrictEqual(
      examples.restoreInput
    );
    expect(restore.outputSchema?.parse(examples.restored)).toStrictEqual(
      examples.restored
    );
  });

  it("gives every refusal a typed reason", () => {
    expect(discardErrorSchema.options).toStrictEqual(examples.errors);
    expect(Object.keys(discardErrors)).toStrictEqual(examples.errors);
    for (const error of examples.errors) {
      expect(discardResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
      expect(restoreResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
    }
  });

  it("accepts saved result IDs only", () => {
    for (const resultIds of [[], ["../../outside"]]) {
      expect(
        discard.inputSchema?.safeParse({ ...examples.discardInput, resultIds })
          .success
      ).toBeFalsy();
    }
    expect(
      discard.inputSchema?.safeParse({
        ...examples.discardInput,
        path: "/tmp/other",
      }).success
    ).toBeFalsy();
  });
});
