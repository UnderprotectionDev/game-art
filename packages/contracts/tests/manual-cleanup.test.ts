import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  cleanupInputSchema,
  saveCleanupInputSchema,
  cleanupPreviewMetadataResultSchema,
  cleanupPreviewResultSchema,
  cleanupResultSchema,
  cleanupListResultSchema,
  importedSourceInputSchema,
  contract,
} from "../src";
import fixture from "./fixtures/manual-cleanup.json";

describe("Manual cleanup contract", () => {
  it("shares preview, undo, save and list inputs with Rust", () => {
    expect(cleanupInputSchema.parse(fixture.input)).toStrictEqual(
      fixture.input
    );
    expect(cleanupInputSchema.parse(fixture.brushInput)).toStrictEqual(
      fixture.brushInput
    );
    expect(saveCleanupInputSchema.parse(fixture.applyInput)).toStrictEqual(
      fixture.applyInput
    );
    expect(importedSourceInputSchema.parse(fixture.listInput)).toStrictEqual(
      fixture.listInput
    );
  });

  it("shares clipped brush bounds and rejects inverted rectangles", () => {
    expect(cleanupInputSchema.parse(fixture.clippedBrushInput)).toStrictEqual(
      fixture.clippedBrushInput
    );
    expect(
      cleanupInputSchema.safeParse({
        ...fixture.clippedBrushInput,
        strokes: [
          {
            ...fixture.clippedBrushInput.strokes[0],
            clip: { left: 5, top: 1, right: 2, bottom: 4 },
          },
        ],
      }).success
    ).toBeFalsy();
  });

  it("rejects sizes outside the image-pixel brush bounds", () => {
    expect(
      cleanupInputSchema.safeParse({
        ...fixture.brushInput,
        strokes: [{ size: 0, paths: [[{ x: 0, y: 0 }]] }],
      }).success
    ).toBeFalsy();
    expect(
      cleanupInputSchema.safeParse({
        ...fixture.brushInput,
        strokes: [{ size: 257, paths: [[{ x: 0, y: 0 }]] }],
      }).success
    ).toBeFalsy();
  });

  it("shares preview, candidate, list and bytes", () => {
    expect(
      cleanupPreviewMetadataResultSchema.parse({ Ok: fixture.metadata })
    ).toStrictEqual({
      Ok: fixture.metadata,
    });
    expect(
      cleanupPreviewResultSchema.parse({ Ok: fixture.preview })
    ).toStrictEqual({
      Ok: fixture.preview,
    });
    expect(cleanupResultSchema.parse({ Ok: fixture.candidate })).toStrictEqual({
      Ok: fixture.candidate,
    });
    expect(
      cleanupListResultSchema.parse({ Ok: [fixture.candidate] })
    ).toStrictEqual({
      Ok: [fixture.candidate],
    });
    const bytes = Buffer.from(fixture.pngBytes);
    expect(fixture.preview.png).toBe(
      `data:image/png;base64,${bytes.toString("base64")}`
    );
  });

  it("shares the reviewed PNG hash and typed errors", () => {
    const bytes = Buffer.from(fixture.pngBytes);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(
      fixture.applyInput.expectedSha256
    );
    for (const code of fixture.errors) {
      const error = { Err: code };
      for (const schema of [
        cleanupPreviewMetadataResultSchema,
        cleanupPreviewResultSchema,
        cleanupResultSchema,
        cleanupListResultSchema,
      ]) {
        expect(schema.parse(error)).toStrictEqual(error);
      }
      for (const command of [
        contract.editing.previewCleanup,
        contract.editing.undoCleanup,
        contract.editing.applyCleanup,
        contract.editing.listCleanupResults,
      ]) {
        expect(command["~orpc"].errorMap).toHaveProperty(code);
      }
    }
  });
});
