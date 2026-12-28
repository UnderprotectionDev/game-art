import { describe, expect, it } from "vitest";

import {
  approveClipInputSchema,
  clipDocumentResultSchema,
  clipListResultSchema,
  editClipInputSchema,
  nativeOpenedClipResultSchema,
  nativeSpriteSheetResultSchema,
  openClipInputSchema,
  spriteSheetInputSchema,
} from "../src";
import clips from "./fixtures/clip-editing.json";

function edit(action: object) {
  return editClipInputSchema.safeParse({ ...clips.openInput, action }).success;
}

describe("Clip editing contract", () => {
  it("round trips every input and result", () => {
    expect(openClipInputSchema.parse(clips.openInput)).toStrictEqual(
      clips.openInput
    );
    for (const action of clips.actions) {
      const input = { ...clips.openInput, action };
      expect(editClipInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const input of clips.approveInputs) {
      expect(approveClipInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const document of [
      clips.document,
      clips.unsavedDocument,
      { ...clips.document, changes: clips.changes },
    ]) {
      const saved = { Ok: document };
      expect(clipDocumentResultSchema.parse(saved)).toStrictEqual(saved);
    }
    const opened = {
      Ok: { document: clips.document, pictures: clips.pictures },
    };
    expect(nativeOpenedClipResultSchema.parse(opened)).toStrictEqual(opened);
    const list = { Ok: clips.list };
    expect(clipListResultSchema.parse(list)).toStrictEqual(list);
    for (const input of clips.spriteSheetInputs) {
      expect(spriteSheetInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const Ok of clips.spriteSheets) {
      expect(nativeSpriteSheetResultSchema.parse({ Ok })).toStrictEqual({ Ok });
    }
    for (const Err of clips.errors) {
      expect(clipDocumentResultSchema.parse({ Err })).toStrictEqual({ Err });
    }
  });

  it("packs only an approved Revision", () => {
    const [sheet] = clips.spriteSheets;
    const Ok = { ...sheet, track: { ...sheet?.track, revision: null } };
    expect(nativeSpriteSheetResultSchema.safeParse({ Ok }).success).toBeFalsy();
  });

  it("rejects a frame that plays for no time and unknown fields", () => {
    expect(edit({ type: "setDuration", frame: 1, durationMs: 0 })).toBeFalsy();
    expect(edit({ type: "undo", steps: 2 })).toBeFalsy();
    expect(
      approveClipInputSchema.safeParse({
        ...clips.approveInputs[1],
        as: { kind: "asset", name: "   " },
      }).success
    ).toBeFalsy();
  });
});
