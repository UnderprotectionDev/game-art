import { describe, expect, it } from "vitest";

import {
  contract,
  projectAssetsInputSchema,
  importedSourceInputSchema,
  importResultSchema,
  importedCandidatesResultSchema,
  importErrorSchema,
  confirmImportInputSchema,
  importInspectionSchema,
} from "../src";
import examples from "./fixtures/png-import.json";

describe("Single PNG import contracts", () => {
  it("validates shared project-scoped commands, candidate and errors", () => {
    expect(projectAssetsInputSchema.parse(examples.input)).toStrictEqual(
      examples.input
    );
    expect(importedSourceInputSchema.parse(examples.sourceInput)).toStrictEqual(
      examples.sourceInput
    );
    expect(importResultSchema.parse({ Ok: examples.candidate })).toStrictEqual({
      Ok: examples.candidate,
    });
    expect(
      importedCandidatesResultSchema.parse({ Ok: [examples.candidate] })
    ).toStrictEqual({ Ok: [examples.candidate] });
    for (const code of examples.errors) {
      expect(importErrorSchema.parse(code)).toBe(code);
      expect(importResultSchema.parse({ Err: code })).toStrictEqual({
        Err: code,
      });
    }
    for (const invalid of examples.invalidInputs) {
      expect(projectAssetsInputSchema.safeParse(invalid).success).toBeFalsy();
    }
  });

  it("accepts a real shared PNG preview and defines the missing artifact error", () => {
    const procedure = contract.assets.importedSourcePreview["~orpc"];
    const dataUrl = `data:image/png;base64,${Buffer.from(examples.preview.pngBytes).toString("base64")}`;
    expect(dataUrl).toBe(examples.preview.dataUrl);
    expect(procedure.outputSchema?.parse(dataUrl)).toBe(
      examples.preview.dataUrl
    );
    expect(procedure.outputSchema?.safeParse("not a PNG").success).toBeFalsy();
    const error = importErrorSchema.parse(examples.preview.error);
    expect(procedure.errorMap).toHaveProperty(error);
  });

  it("carries an optional sprite size and names an existing import", () => {
    const input = {
      ...examples.input,
      selectionId: "0b63c099-1541-43cf-b9f2-340c8d281b4c",
      artType: "pixelArt",
      targetSize: { width: 64, height: 48 },
    };
    expect(confirmImportInputSchema.parse(input)).toStrictEqual(input);
    for (const width of [0, 129, 1.5]) {
      expect(
        confirmImportInputSchema.safeParse({
          ...input,
          targetSize: { width, height: 64 },
        }).success
      ).toBeFalsy();
    }
    const inspection = {
      selectionId: input.selectionId,
      width: 2,
      height: 2,
      byteLength: 80,
      pixelArtEligible: true,
      sha256: examples.candidate.sha256,
      file: "/tmp/fern.png",
      preview: examples.preview.dataUrl,
      existing: { result: examples.candidate, fileName: "fern.png" },
    };
    expect(importInspectionSchema.parse(inspection)).toStrictEqual(inspection);
    const detected = { ...inspection, spriteSize: { width: 32, height: 16 } };
    expect(importInspectionSchema.parse(detected)).toStrictEqual(detected);
    for (const width of [0, 129, 1.5]) {
      expect(
        importInspectionSchema.safeParse({
          ...detected,
          spriteSize: { width, height: 16 },
        }).success
      ).toBeFalsy();
    }
  });

  it("reports size limits and empty artwork separately from invalid PNGs", () => {
    for (const route of [
      contract.assets.inspectImport,
      contract.assets.importPng,
    ]) {
      const { errorMap } = route["~orpc"];
      expect(errorMap.PNG_TOO_LARGE.message).toContain("128 MiB");
      expect(errorMap.PNG_NO_VISIBLE_PIXELS.message).toBe(
        "This PNG has no visible pixels."
      );
    }
  });

  it("requires the inspected selection identity rather than a renderer-supplied path or hash", () => {
    const selectionId = "0b63c099-1541-43cf-b9f2-340c8d281b4c";
    const input = { ...examples.input, selectionId };
    expect(confirmImportInputSchema.parse(input)).toStrictEqual(input);
    expect(
      confirmImportInputSchema.safeParse(examples.input).success
    ).toBeFalsy();
    expect(
      confirmImportInputSchema.safeParse({ ...input, path: "/tmp/other.png" })
        .success
    ).toBeFalsy();
    expect(
      importInspectionSchema.safeParse({
        selectionId,
        width: 2,
        height: 2,
        byteLength: examples.preview.pngBytes.length,
        pixelArtEligible: true,
        sha256: examples.candidate.sha256,
        file: "/tmp/fern.png",
        preview: examples.preview.dataUrl,
      }).success
    ).toBeTruthy();
  });
});
