import { describe, expect, it } from "vitest";

import {
  approveDirectionClipInputSchema,
  characterClipsResultSchema,
  characterViewsInputSchema,
  clipDirectionErrorSchema,
  clipMatchInputSchema,
  directionClipRejectionResultSchema,
  nativeClipMatchResultSchema,
  rejectDirectionClipInputSchema,
  saveClipMatchInputSchema,
  savedClipMatchResultSchema,
  startJobInputSchema,
} from "../src";
import examples from "./fixtures/character-clips.json";

describe("Character clips contract", () => {
  it("round trips every input and result", () => {
    for (const input of examples.startInputs) {
      expect(startJobInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const input of examples.clipsInputs) {
      expect(characterViewsInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const input of examples.approveInputs) {
      expect(approveDirectionClipInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const input of examples.rejectInputs) {
      expect(rejectDirectionClipInputSchema.parse(input)).toStrictEqual(input);
      const saved = { Ok: input.rejection };
      expect(directionClipRejectionResultSchema.parse(saved)).toStrictEqual(
        saved
      );
    }
    for (const Ok of examples.clips) {
      expect(characterClipsResultSchema.parse({ Ok })).toStrictEqual({ Ok });
    }
    for (const input of examples.matchInputs) {
      expect(clipMatchInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const Ok of examples.matches) {
      expect(nativeClipMatchResultSchema.parse({ Ok })).toStrictEqual({ Ok });
    }
    for (const input of examples.saveMatchInputs) {
      expect(saveClipMatchInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const Ok of examples.savedMatches) {
      expect(savedClipMatchResultSchema.parse({ Ok })).toStrictEqual({ Ok });
    }
    expect(clipDirectionErrorSchema.options).toStrictEqual(examples.errors);
  });

  it("approves only with a yes to every question", () => {
    const [approval] = examples.approveInputs;
    const answers = { ...approval?.answers, camera: false };
    expect(
      approveDirectionClipInputSchema.safeParse({ ...approval, answers })
        .success
    ).toBeFalsy();
  });
});
