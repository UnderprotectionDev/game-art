import { describe, expect, it } from "vitest";

import {
  approveClipInputSchema,
  clipDocumentResultSchema,
  openClipInputSchema,
  startJobInputSchema,
} from "../src";
import reskin from "./fixtures/animation-reskin.json";
import clips from "./fixtures/clip-editing.json";

describe("Animation reskin contract", () => {
  it("round trips an approved playback frame and the explicit choice of what to send", () => {
    const { request } = reskin;
    const { clip } = request.motion;
    for (const send of ["both", "character", "motion"]) {
      const input = {
        ...request,
        motion: { clip: { ...clip, reskin: { ...clip.reskin, send } } },
      };
      expect(startJobInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const selection of [
      { frame: clip.reskin.frame },
      { ...clip.reskin, frame: { ...clip.reskin.frame, frame: 0 } },
    ]) {
      expect(
        startJobInputSchema.safeParse({
          ...request,
          motion: { clip: { ...clip, reskin: selection } },
        }).success
      ).toBeFalsy();
    }
  });

  it("carries both review answers and the approval error", () => {
    const input = { ...clips.approveInputs[1], reskinReview: reskin.review };
    expect(approveClipInputSchema.parse(input)).toStrictEqual(input);
    const error = { Err: reskin.approvalError };
    expect(clipDocumentResultSchema.parse(error)).toStrictEqual(error);
  });

  it("opens an earlier approved clip revision for comparison", () => {
    expect(openClipInputSchema.parse(reskin.pinnedClip)).toStrictEqual(
      reskin.pinnedClip
    );
    expect(
      openClipInputSchema.safeParse({
        ...clips.openInput,
        revisionId: reskin.pinnedClip.revisionId,
      }).success
    ).toBeFalsy();
  });
});
