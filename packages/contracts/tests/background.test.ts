import { describe, expect, it } from "vitest";

import {
  applyBackgroundInputSchema,
  alphaThresholdInputSchema,
  backgroundCutoutPreviewMetadataResultSchema,
  backgroundCutoutPreviewResultSchema,
  backgroundImagePreviewMetadataResultSchema,
  backgroundImagePreviewResultSchema,
  backgroundResultSchema,
  backgroundInspectionResultSchema,
  backgroundListResultSchema,
} from "../src";
import fixture from "./fixtures/background.json";

describe("local background contract", () => {
  it("accepts shared Rust input, decoded alpha evidence, result and errors", () => {
    expect(applyBackgroundInputSchema.parse(fixture.input)).toStrictEqual(
      fixture.input
    );
    expect(backgroundResultSchema.parse({ Ok: fixture.result })).toStrictEqual({
      Ok: fixture.result,
    });
    expect(
      backgroundInspectionResultSchema.parse({ Ok: fixture.inspection })
    ).toStrictEqual({
      Ok: fixture.inspection,
    });
    expect(
      backgroundListResultSchema.parse({ Ok: [fixture.result] })
    ).toStrictEqual({
      Ok: [fixture.result],
    });
    for (const error of fixture.errors) {
      expect(backgroundResultSchema.parse({ Err: error })).toStrictEqual({
        Err: error,
      });
    }
  });

  it("shares cutoff input, preview dimensions and persisted threshold lineage", () => {
    expect(
      alphaThresholdInputSchema.parse(fixture.thresholdInput)
    ).toStrictEqual(fixture.thresholdInput);
    expect(
      backgroundImagePreviewMetadataResultSchema.parse({
        Ok: fixture.thresholdMetadata,
      })
    ).toStrictEqual({ Ok: fixture.thresholdMetadata });
    expect(
      backgroundResultSchema.parse({ Ok: fixture.thresholdResult })
    ).toStrictEqual({
      Ok: fixture.thresholdResult,
    });
    expect(
      alphaThresholdInputSchema.safeParse({
        ...fixture.thresholdInput,
        threshold: 256,
      }).success
    ).toBeFalsy();
    expect(
      alphaThresholdInputSchema.safeParse({
        ...fixture.thresholdInput,
        preservedPath: "other.png",
      }).success
    ).toBeFalsy();
  });

  it.each([
    ["separate pieces", fixture.methodWithPieceRemoval],
    ["enclosed areas", fixture.methodWithEnclosedRemoval],
  ])("saves consent to remove %s with the chroma key settings", (_, method) => {
    const input = { ...fixture.input, method };
    const result = {
      ...fixture.result,
      settings: { ...fixture.result.settings, method },
    };
    expect(applyBackgroundInputSchema.parse(input)).toStrictEqual(input);
    expect(backgroundResultSchema.parse({ Ok: result })).toStrictEqual({
      Ok: result,
    });
  });

  it("carries piece metadata and a mask only on the cutout preview", () => {
    const metadata = { Ok: fixture.cutoutMetadata };
    expect(
      backgroundCutoutPreviewMetadataResultSchema.parse(metadata)
    ).toStrictEqual(metadata);
    expect(
      backgroundImagePreviewMetadataResultSchema.safeParse(metadata).success
    ).toBeFalsy();
    const preview = { Ok: fixture.cutoutPreview };
    expect(backgroundCutoutPreviewResultSchema.parse(preview)).toStrictEqual(
      preview
    );
    expect(
      backgroundImagePreviewResultSchema.safeParse(preview).success
    ).toBeFalsy();
  });

  it("requires a positive piece count and carries the Rust mask PNG", () => {
    const { png, count } = fixture.cutoutPreview.separatePieces;
    expect(count).toBe(fixture.cutoutMetadata.separatePiecesCount);
    expect([...Buffer.from(png.split(",")[1] ?? "", "base64")]).toStrictEqual(
      fixture.pieceMaskBytes
    );
    expect(
      backgroundCutoutPreviewResultSchema.safeParse({
        Ok: { ...fixture.cutoutPreview, separatePieces: { png, count: 0 } },
      }).success
    ).toBeFalsy();
  });

  it("carries the prior cutoff for an approved Revision", () => {
    expect(
      backgroundInspectionResultSchema.parse({ Ok: fixture.revisionInspection })
    ).toStrictEqual({ Ok: fixture.revisionInspection });
  });

  it("carries the suggested color distance", () => {
    expect(
      backgroundInspectionResultSchema.parse({ Ok: fixture.softEdgeInspection })
    ).toStrictEqual({ Ok: fixture.softEdgeInspection });
    expect(
      backgroundInspectionResultSchema.parse({ Ok: fixture.leftoverInspection })
    ).toStrictEqual({ Ok: fixture.leftoverInspection });
  });

  it("carries the processing limit only when an image exceeds it", () => {
    expect(
      backgroundInspectionResultSchema.parse({
        Ok: fixture.overLimitInspection,
      })
    ).toStrictEqual({ Ok: fixture.overLimitInspection });
  });

  it("rejects invalid RGB or unsupported method", () => {
    expect(
      applyBackgroundInputSchema.safeParse({
        ...fixture.input,
        method: { chromaKey: { color: [30, 210, 256], tolerance: 0 } },
      }).success
    ).toBeFalsy();
    expect(
      applyBackgroundInputSchema.safeParse({ ...fixture.input, method: "ai" })
        .success
    ).toBeFalsy();
  });
});
