import { describe, expect, it } from "vitest";

import {
  applyPixelGridInputSchema,
  savePixelGridInputSchema,
  gridPreviewMetadataResultSchema,
  gridPreviewResultSchema,
  pixelGridResultSchema,
  pixelGridInspectionResultSchema,
  pixelGridListResultSchema,
} from "../src";
import examples from "./fixtures/pixel-grid.json";

describe("local pixel grid contract", () => {
  it("requires the previewed palette snapshot when saving Grid", () => {
    expect(savePixelGridInputSchema.parse(examples.saveInput)).toStrictEqual(
      examples.saveInput
    );
    expect(
      savePixelGridInputSchema.safeParse({ grid: examples.input }).success
    ).toBeFalsy();
    expect(
      savePixelGridInputSchema.safeParse(examples.input).success
    ).toBeFalsy();
  });

  it("distinguishes an unsaved preview from its input Candidate and Source", () => {
    const metadata = examples.previewMetadata;
    expect(
      gridPreviewMetadataResultSchema.parse({ Ok: metadata })
    ).toStrictEqual({ Ok: metadata });
    const preview = {
      ...metadata,
      inputPng: "data:image/png;base64,source",
      targetPng: "data:image/png;base64,target",
    };
    expect(gridPreviewResultSchema.parse({ Ok: preview })).toStrictEqual({
      Ok: preview,
    });
    expect(
      gridPreviewResultSchema.safeParse({
        Ok: {
          ...preview,
          settings: {
            ...preview.settings,
            inputResultId: examples.result.candidate.resultId,
          },
        },
      }).success
    ).toBeFalsy();
    expect(
      gridPreviewResultSchema.safeParse({
        Ok: {
          ...preview,
          source: {
            ...preview.source,
            sourceId: examples.result.candidate.resultId,
          },
        },
      }).success
    ).toBeFalsy();
    for (const code of examples.errors) {
      expect(gridPreviewResultSchema.parse({ Err: code })).toStrictEqual({
        Err: code,
      });
    }
  });

  it("keeps background preparation input distinct from immutable Source", () => {
    const preview = {
      ...examples.previewMetadata,
      inputPng: "data:image/png;base64,input",
      targetPng: "data:image/png;base64,target",
    };
    const prepared = {
      ...preview,
      preparationInput: examples.result.candidate,
    };
    expect(gridPreviewResultSchema.parse({ Ok: prepared })).toStrictEqual({
      Ok: prepared,
    });
    expect(
      gridPreviewResultSchema.safeParse({
        Ok: {
          ...prepared,
          preparationInput: {
            ...prepared.preparationInput,
            sourceId: prepared.preparationInput.resultId,
          },
        },
      }).success
    ).toBeFalsy();
  });

  it("accepts the shared Rust request, inspection, result and errors", () => {
    expect(applyPixelGridInputSchema.parse(examples.input)).toStrictEqual(
      examples.input
    );
    expect(
      pixelGridInspectionResultSchema.parse({ Ok: examples.inspection })
    ).toStrictEqual({ Ok: examples.inspection });
    expect(
      pixelGridInspectionResultSchema.parse({ Ok: examples.revisionInspection })
    ).toStrictEqual({ Ok: examples.revisionInspection });
    expect(pixelGridResultSchema.parse({ Ok: examples.result })).toStrictEqual({
      Ok: examples.result,
    });
    expect(
      pixelGridListResultSchema.parse({ Ok: [examples.result] })
    ).toStrictEqual({
      Ok: [examples.result],
    });
  });

  it("roundtrips fractional pitch and phase through all grid contracts", () => {
    const input = { ...examples.input, manualGrid: examples.fractionalGrid };
    const inspection = {
      ...examples.inspection,
      detectedGrid: examples.fractionalGrid,
    };
    const result = {
      ...examples.result,
      settings: {
        ...examples.result.settings,
        manualGrid: examples.fractionalGrid,
        detectedGrid: examples.fractionalGrid,
      },
    };
    expect(applyPixelGridInputSchema.parse(input)).toStrictEqual(input);
    expect(
      pixelGridInspectionResultSchema.parse({ Ok: inspection })
    ).toStrictEqual({ Ok: inspection });
    expect(pixelGridResultSchema.parse({ Ok: result })).toStrictEqual({
      Ok: result,
    });
    expect(
      applyPixelGridInputSchema.safeParse({
        ...input,
        manualGrid: { ...examples.fractionalGrid, pitchX: 1.1 },
      }).success
    ).toBeFalsy();
  });

  it.each(examples.errors)("preserves error %s", (code) => {
    expect(pixelGridResultSchema.parse({ Err: code })).toStrictEqual({
      Err: code,
    });
  });

  it("carries optional colors and trim, and reports what was applied", () => {
    expect(
      applyPixelGridInputSchema.parse(examples.coloredInput)
    ).toStrictEqual(examples.coloredInput);
    for (const sampling of examples.samplingReports) {
      for (const colors of [16, 24, 32, 48, "all"]) {
        const metadata = {
          ...examples.previewMetadata,
          settings: {
            ...examples.previewMetadata.settings,
            colors,
            trim: true,
          },
          sampling,
        };
        expect(
          gridPreviewMetadataResultSchema.parse({ Ok: metadata })
        ).toStrictEqual({ Ok: metadata });
      }
    }
    for (const invalid of [{ colors: 20 }, { colors: "auto" }, { trim: 1 }]) {
      expect(
        applyPixelGridInputSchema.safeParse({ ...examples.input, ...invalid })
          .success
      ).toBeFalsy();
    }
  });

  it("rejects native sizing and invalid local grid parameters", () => {
    expect(
      applyPixelGridInputSchema.safeParse({
        ...examples.input,
        nativeSize: "32x32",
      }).success
    ).toBeFalsy();
    expect(
      applyPixelGridInputSchema.safeParse({
        ...examples.input,
        targetSize: { width: 129, height: 32 },
      }).success
    ).toBeFalsy();
    expect(
      applyPixelGridInputSchema.safeParse({
        ...examples.input,
        manualGrid: { pitchX: 4, pitchY: 4, phaseX: 4, phaseY: 0 },
      }).success
    ).toBeFalsy();
  });
});
