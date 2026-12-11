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
    expect(saveCleanupInputSchema.parse(fixture.applyInput)).toStrictEqual(
      fixture.applyInput
    );
    expect(importedSourceInputSchema.parse(fixture.listInput)).toStrictEqual(
      fixture.listInput
    );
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
