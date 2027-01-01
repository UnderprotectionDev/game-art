import {
  cancelJobInputSchema,
  jobErrorSchema,
  jobSchema,
  startJobDraftSchema,
  startJobInputSchema,
  clipPreviewInputSchema,
  clipPreviewSchema,
  clipReviewEditInputSchema,
  retrySlotInputSchema,
} from "@gameartcraft/contracts";
import { describe, expect, it } from "vitest";

import examples from "./fixtures/jobs.json";
import motion from "./fixtures/motion-generation.json";

describe("Generation Job contract", () => {
  it("represents a missing pose without substituting a PNG", () => {
    const frame = { png: "data:image/png;base64,AAAA", groundRow: 47 };
    const clip = {
      size: 64,
      poses: [frame, null, frame, frame],
      playbackCells: [0, 0, 1, 1, 2, 2, 3, 3],
      sheet: frame.png,
      referenceRevisionId: motion.request.referenceRevisionId,
      paletteId: null,
      keyframes: [false, false, false, false],
      problems: [false, false, false, false],
      appliedResults: [null, null, null, null],
      rejectedResults: [null, null, null, null],
      replacement: null,
    };
    expect(clipPreviewSchema.parse(clip).poses[1]).toBeNull();
    expect(
      clipPreviewSchema.safeParse({
        ...clip,
        poses: [frame, { png: [137, 80, 78, 71], groundRow: 47 }, frame, frame],
      }).success
    ).toBeFalsy();
  });

  it("carries one sheet request with a pinned approved reference", () => {
    expect(startJobInputSchema.parse(motion.request)).toStrictEqual(
      motion.request
    );
    expect(clipPreviewInputSchema.parse(motion.previewInput)).toStrictEqual(
      motion.previewInput
    );
    for (const invalid of [
      { candidateCount: 2 },
      { referenceRevisionId: undefined },
      { editRevisionId: motion.request.referenceRevisionId },
      { motion: "unknown" },
    ]) {
      expect(
        startJobInputSchema.safeParse({ ...motion.request, ...invalid }).success
      ).toBeFalsy();
    }
    for (const code of motion.errors) {
      expect(jobErrorSchema.parse(code)).toBe(code);
    }
  });

  it("carries an effect without another source image, style or palette", () => {
    const effect = {
      ...examples.input,
      settings: {
        artType: "pixelArt",
        targetSize: { width: 96, height: 96 },
        grid: "none",
        transparentBackground: true,
      },
      vfx: {
        effect: "aura",
        plays: "loop",
        frames: 8,
        parts: [{ resultId: motion.request.referenceRevisionId, role: "glow" }],
      },
    };
    expect(startJobInputSchema.parse(effect)).toStrictEqual(effect);
    for (const source of [
      { referenceRevisionId: motion.request.referenceRevisionId },
      { styleProfileId: motion.request.referenceRevisionId },
      { paletteId: motion.request.referenceRevisionId },
    ]) {
      expect(
        startJobInputSchema.safeParse({ ...effect, ...source }).success
      ).toBeFalsy();
    }
  });

  it("preserves durable IDs, artifact and independent terminal state", () => {
    expect(startJobInputSchema.parse(examples.input)).toStrictEqual(
      examples.input
    );
    expect(
      startJobInputSchema.safeParse({ ...examples.input, projectId: undefined })
        .success
    ).toBeFalsy();
    expect(cancelJobInputSchema.parse(examples.cancel)).toStrictEqual(
      examples.cancel
    );
    expect(jobSchema.parse(examples.job)).toStrictEqual(examples.job);
    for (const error of examples.errors) {
      expect(jobErrorSchema.parse(error)).toBe(error);
    }
  });

  it("binds a one-pose request and two approvals to saved result IDs", () => {
    const request = { ...motion.request, motion: motion.target };
    expect(startJobInputSchema.parse(request)).toStrictEqual(request);
    expect(
      startJobInputSchema.safeParse({
        ...request,
        motion: { replacement: { ...motion.target.replacement, pose: 4 } },
      }).success
    ).toBeFalsy();
    const input = { clip: motion.previewInput, action: motion.approve };
    expect(clipReviewEditInputSchema.parse(input)).toStrictEqual(input);
    const mark = { clip: motion.previewInput, action: motion.markProblem };
    expect(clipReviewEditInputSchema.parse(mark)).toStrictEqual(mark);
    expect(
      clipReviewEditInputSchema.safeParse({
        ...input,
        action: { ...input.action, identityApproved: false },
      }).success
    ).toBeFalsy();
  });

  it("accepts exactly one approved Revision identity, never a path", () => {
    expect(startJobInputSchema.parse(examples.referenceInput)).toStrictEqual(
      examples.referenceInput
    );
    expect(
      startJobInputSchema.safeParse({
        ...examples.referenceInput,
        referenceRevisionId: "/tmp/reference.png",
      }).success
    ).toBeFalsy();
    expect(
      startJobInputSchema.safeParse({
        ...examples.referenceInput,
        referencePath: "/tmp/reference.png",
      }).success
    ).toBeFalsy();
  });

  it("keeps the order and purpose of sent and kept pictures", () => {
    expect(startJobInputSchema.parse(examples.picturesInput)).toStrictEqual(
      examples.picturesInput
    );
  });

  it("carries one pinned AI edit source and rejects conflicting reference inputs", () => {
    expect(startJobInputSchema.parse(examples.editInput)).toStrictEqual(
      examples.editInput
    );
    expect(jobSchema.parse(examples.editJob)).toStrictEqual(examples.editJob);
    for (const invalid of examples.invalidEditInputs) {
      expect(startJobInputSchema.safeParse(invalid).success).toBeFalsy();
    }
  });

  it("validates the AI edit draft before transport identities are assigned", () => {
    const {
      projectId: _projectId,
      requestId: _requestId,
      ...draft
    } = examples.editInput;
    expect(startJobDraftSchema.parse(draft)).toStrictEqual(draft);
    expect(
      startJobDraftSchema.safeParse({ ...draft, candidateCount: 2 }).success
    ).toBeFalsy();
  });

  it("carries a single Style Profile or independent Palette choice and the immutable snapshot", () => {
    expect(startJobInputSchema.parse(examples.styleProfileInput)).toStrictEqual(
      examples.styleProfileInput
    );
    expect(
      startJobInputSchema.parse(examples.independentPaletteInput)
    ).toStrictEqual(examples.independentPaletteInput);
    expect(jobSchema.parse(examples.styledJob)).toStrictEqual(
      examples.styledJob
    );
    expect(
      startJobInputSchema.safeParse({
        ...examples.styleProfileInput,
        styleProfileId: ["multiple", "profiles"],
      }).success
    ).toBeFalsy();
  });

  it("targets a single current attempt by durable IDs", () => {
    expect(retrySlotInputSchema.parse(examples.retryInput)).toStrictEqual(
      examples.retryInput
    );
    expect(
      retrySlotInputSchema.safeParse({
        ...examples.retryInput,
        prompt: "changed",
      }).success
    ).toBeFalsy();
  });

  it("rejects each unsupported native generation control", () => {
    for (const [key, value] of Object.entries(
      examples.unsupportedNativeControls
    )) {
      expect(
        startJobInputSchema.safeParse({ ...examples.input, [key]: value })
          .success
      ).toBeFalsy();
    }
  });

  it("keeps local Target Size and grid distinct from Source dimensions and art type", () => {
    expect(
      startJobInputSchema.safeParse({
        ...examples.input,
        settings: examples.settingsExamples.validHd,
      }).success
    ).toBeTruthy();
    for (const settings of examples.settingsExamples.invalid) {
      expect(
        startJobInputSchema.safeParse({ ...examples.input, settings }).success
      ).toBeFalsy();
    }
  });

  it("rejects oversized pixel art requests while preserving existing jobs", () => {
    const request = {
      ...examples.input,
      settings: {
        ...examples.input.settings,
        targetSize: { width: 160, height: 128 },
      },
    };
    expect(startJobInputSchema.safeParse(request).success).toBeFalsy();
    expect(
      jobSchema.safeParse({ ...examples.job, request }).success
    ).toBeTruthy();
    expect(
      startJobInputSchema.safeParse({
        ...request,
        settings: {
          ...request.settings,
          targetSize: { width: 128, height: 128 },
        },
      }).success
    ).toBeTruthy();
  });

  it("represents absent settings on legacy jobs without inventing defaults", () => {
    expect(
      jobSchema.safeParse({
        ...examples.job,
        request: { ...examples.input, settings: null },
      }).success
    ).toBeTruthy();
  });

  it("rejects invalid candidate counts and extra input paths", () => {
    expect(
      startJobInputSchema.safeParse({ ...examples.input, candidateCount: 0 })
        .success
    ).toBeFalsy();
    expect(
      startJobInputSchema.safeParse({
        ...examples.input,
        artifactPath: "/tmp/not-allowed.png",
      }).success
    ).toBeFalsy();
  });
});
