import { describe, expect, it } from "vitest";

import {
  exportHistoryResultSchema,
  exportReceiptInputSchema,
  listExportsInputSchema,
  writePngContract,
  writtenPngInputSchema,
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
    expect(writtenPngInputSchema.parse(request)).toStrictEqual(request);
    expect(writtenPngInputSchema.safeParse(fixture.input).success).toBeFalsy();
    expect(
      writtenPngInputSchema.safeParse({ ...request, path: fixture.result.path })
        .success
    ).toBeFalsy();
  });

  it("carries actual dimensions, saved Revision identity and validation", () => {
    expect(writePngResultSchema.parse({ Ok: fixture.result })).toStrictEqual({
      Ok: fixture.result,
    });
    for (const error of fixture.errors) {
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
    const history = [
      {
        receipt: fixture.result,
        replacedByExportId: fixture.replacedByExportId,
      },
    ];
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
});
