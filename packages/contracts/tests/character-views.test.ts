import { describe, expect, it } from "vitest";

import {
  approveViewInputSchema,
  characterViewsInputSchema,
  characterViewsResultSchema,
  rejectViewInputSchema,
  startJobInputSchema,
  viewApprovalResultSchema,
  viewErrorSchema,
  viewPreviewInputSchema,
  viewPreviewMetadataResultSchema,
  viewRejectionResultSchema,
} from "../src";
import examples from "./fixtures/character-views.json";

const [request] = examples.startInputs;
const [approval] = examples.approveInputs;

function starts(change: object) {
  return startJobInputSchema.safeParse({ ...request, ...change }).success;
}

function plans(equipment: object[]) {
  const plan = { ...request?.view.plan, equipment };
  return starts({ view: { ...request?.view, plan } });
}

describe("Character views contract", () => {
  it("round trips every input and result", () => {
    for (const input of examples.startInputs) {
      expect(startJobInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const input of examples.viewsInputs) {
      expect(characterViewsInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const input of examples.previewInputs) {
      expect(viewPreviewInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const input of examples.approveInputs) {
      expect(approveViewInputSchema.parse(input)).toStrictEqual(input);
    }
    for (const input of examples.rejectInputs) {
      expect(rejectViewInputSchema.parse(input)).toStrictEqual(input);
      const saved = { Ok: input.rejection };
      expect(viewRejectionResultSchema.parse(saved)).toStrictEqual(saved);
    }
    for (const Ok of examples.views) {
      expect(characterViewsResultSchema.parse({ Ok })).toStrictEqual({ Ok });
    }
    for (const Ok of examples.previews) {
      expect(viewPreviewMetadataResultSchema.parse({ Ok })).toStrictEqual({
        Ok,
      });
    }
    for (const Ok of examples.approvals) {
      expect(viewApprovalResultSchema.parse({ Ok })).toStrictEqual({ Ok });
    }
    expect(viewErrorSchema.options).toStrictEqual(examples.errors);
  });

  it("asks for one picture of one approved character", () => {
    expect(starts({})).toBeTruthy();
    expect(starts({ candidateCount: 2 })).toBeFalsy();
    expect(starts({ referenceRevisionId: undefined })).toBeFalsy();
    expect(starts({ paletteLock: true })).toBeFalsy();
  });

  it("needs one square picture with a transparent background", () => {
    const settings = { ...request?.settings, transparentBackground: false };
    expect(starts({ settings })).toBeFalsy();
    const targetSize = { width: 48, height: 32 };
    expect(
      starts({ settings: { ...request?.settings, targetSize } })
    ).toBeFalsy();
  });

  it("bounds the equipment of a plan", () => {
    const item = { item: "Sword", held: "hand", side: "right" };
    expect(plans([item, item, item, item])).toBeTruthy();
    expect(plans([item, item, item, item, item])).toBeFalsy();
    expect(plans([{ ...item, item: "x".repeat(25) }])).toBeFalsy();
    expect(plans([{ ...item, item: "Sw\nord" }])).toBeFalsy();
  });

  it("approves only with a yes to every question", () => {
    const answers = { ...approval?.answers, equipment: [true, false] };
    expect(
      approveViewInputSchema.safeParse({ ...approval, answers }).success
    ).toBeFalsy();
  });
});
