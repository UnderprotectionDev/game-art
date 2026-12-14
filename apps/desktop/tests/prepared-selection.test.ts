import {
  applyPixelGridInputSchema,
  gridPreviewResultSchema,
} from "@gameartcraft/contracts";
import type { GridPreview } from "@gameartcraft/contracts";
import { describe, expect, it } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/pixel-grid.json";
import { matchesCandidate } from "../src/renderer/features/candidates/ui/prepared-selection";

function fixture() {
  const parsed = gridPreviewResultSchema.parse({
    Ok: {
      ...examples.previewMetadata,
      inputPng: "data:image/png;base64,source",
      targetPng: "data:image/png;base64,target",
    },
  });
  if (!("Ok" in parsed)) {
    throw new Error("Invalid preview fixture");
  }
  const preview: GridPreview = parsed.Ok;
  return {
    preview,
    candidate: preview.inputCandidate,
    request: applyPixelGridInputSchema.parse(examples.input),
  };
}

describe("Prepared selection", () => {
  it("accepts a preview produced for this exact Candidate and request", () => {
    const { preview, candidate, request } = fixture();
    expect(matchesCandidate(preview, candidate, request)).toBeTruthy();
  });

  it.each([
    [
      "another Candidate",
      { resultId: "88888888-8888-4888-8888-888888888888" },
      {},
    ],
    ["a changed Source", { sha256: "0".repeat(64) }, {}],
    ["another fit", {}, { fit: "crop" as const }],
    [
      "another grid",
      {},
      { manualGrid: { pitchX: 4, pitchY: 4, phaseX: 0, phaseY: 0 } },
    ],
    ["another target", {}, { targetSize: { width: 64, height: 64 } }],
  ])(
    "rejects a stale response for %s",
    (_name, candidatePatch, requestPatch) => {
      const { preview, candidate, request } = fixture();
      expect(
        matchesCandidate(
          preview,
          { ...candidate, ...candidatePatch },
          { ...request, ...requestPatch }
        )
      ).toBeFalsy();
    }
  );
});
