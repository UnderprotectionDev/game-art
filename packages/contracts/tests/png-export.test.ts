import { describe, expect, it } from "vitest";

import { exportInspectionErrorSchema } from "../src/exports/inspect-png";
import {
  exportHistoryResultSchema,
  exportReceiptInputSchema,
  listExportsInputSchema,
  writePngContract,
  writePngRequestSchema,
  writePngInputSchema,
  writePngResultSchema,
} from "../src/exports/write-png";
import fixture from "./fixtures/png-export.json";

describe("PNG export contract", () => {
  it("uses an approved Revision and a separate native selection, with no renderer path", () => {
    expect(writePngInputSchema.parse(fixture.input)).toStrictEqual(
      fixture.input
    );
    const request = { ...fixture.input, selectionId: fixture.selectionId };
    expect(writePngRequestSchema.parse(request)).toStrictEqual(request);
    expect(writePngRequestSchema.safeParse(fixture.input).success).toBeFalsy();
    expect(
      writePngRequestSchema.safeParse({ ...request, path: fixture.result.path })
        .success
    ).toBeFalsy();
  });

  it("carries actual dimensions, saved Revision identity and validation", () => {
    expect(writePngResultSchema.parse({ Ok: fixture.result })).toStrictEqual({
      Ok: fixture.result,
    });
    for (const error of fixture.errors) {
      expect(writePngContract.writePng["~orpc"].errorMap).toHaveProperty(error);
      expect(writePngResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
    }
  });

  it("loads historical receipts and opens only the saved export identity", () => {
    expect(listExportsInputSchema.parse(fixture.historyInput)).toStrictEqual(
      fixture.historyInput
    );
    expect(exportReceiptInputSchema.parse(fixture.receiptInput)).toStrictEqual(
      fixture.receiptInput
    );
    expect(
      exportReceiptInputSchema.safeParse({
        ...fixture.receiptInput,
        path: fixture.result.path,
      }).success
    ).toBeFalsy();
    expect(
      exportReceiptInputSchema.safeParse({
        ...fixture.input,
        selectionId: fixture.selectionId,
      }).success
    ).toBeFalsy();
    const history = {
      entries: [
        {
          receipt: fixture.result,
          replacedByExportId: fixture.replacedByExportId,
          orderUnknown: fixture.orderUnknown,
        },
      ],
      issues: fixture.historyIssues,
    };
    expect(exportHistoryResultSchema.parse({ Ok: history })).toStrictEqual({
      Ok: history,
    });
    for (const code of fixture.historyErrors) {
      expect(exportHistoryResultSchema.parse({ Err: code })).toStrictEqual({
        Err: code,
      });
      expect(writePngContract.list["~orpc"].errorMap).toHaveProperty(code);
    }
  });

  it("rejects a bare history array and extra fields inside its issues", () => {
    const history = { entries: [], issues: fixture.historyIssues };
    expect(
      exportHistoryResultSchema.safeParse({ Ok: history.entries }).success
    ).toBeFalsy();
    expect(
      exportHistoryResultSchema.safeParse({
        Ok: {
          ...history,
          issues: [{ ...history.issues[0], unexpected: true }],
        },
      }).success
    ).toBeFalsy();
  });

  it("reports decoded dimensions and whether the current file matches the receipt", () => {
    const procedure = writePngContract.openWrittenPng["~orpc"];
    const output = {
      ...fixture.reopened,
      preview: "data:image/png;base64,cG5n",
    };
    expect(procedure.outputSchema?.parse(output)).toStrictEqual(output);
    for (const error of fixture.reopenErrors) {
      expect(exportInspectionErrorSchema.parse(error)).toBe(error);
      expect(procedure.errorMap).toHaveProperty(error);
    }
  });
});
