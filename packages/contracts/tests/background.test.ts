import { describe, expect, it } from "vitest";

import {
  applyBackgroundInputSchema,
  alphaThresholdInputSchema,
  backgroundImagePreviewMetadataResultSchema,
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

  it("carries the prior cutoff for an approved Revision", () => {
    expect(
      backgroundInspectionResultSchema.parse({ Ok: fixture.revisionInspection })
    ).toStrictEqual({ Ok: fixture.revisionInspection });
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
