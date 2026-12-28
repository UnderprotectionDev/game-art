import type { Candidate } from "@gameartcraft/contracts";
import { describe, expect, it } from "vitest";

import grid from "../../../packages/contracts/tests/fixtures/pixel-grid.json";
import { samePixels } from "../src/renderer/features/editor/canvas/pixel-stats";
import {
  adoptEditorStep,
  editorHistory,
  goToStep,
  hasUnsavedWork,
  initialEditorState,
  keepResult,
  markDraft,
  markUnapplied,
  prepareInGrid,
  selectTool,
} from "../src/renderer/features/editor/store/editor-store";
import type {
  EditorState,
  EditorStep,
  EditorTool,
} from "../src/renderer/features/editor/store/editor-store";

const { candidate } = grid.result;

function step(resultId: string, tool: EditorTool = "eraser"): EditorStep {
  const result: Candidate = { ...candidate, resultId };
  return { tool, label: resultId, result };
}

function apply(state: EditorState, next: EditorStep) {
  const base = state.steps.at(-1)?.result.resultId ?? "input";
  return adoptEditorStep(state, "input", base, next);
}

const labels = (steps: readonly EditorStep[]) =>
  steps.map(({ label }) => label);

const threeSteps = apply(
  apply(apply(initialEditorState(), step("a", "grid")), step("b", "scale")),
  step("c")
);

function image(...data: number[]) {
  return {
    width: data.length / 4,
    height: 1,
    data: new Uint8ClampedArray(data),
  };
}

describe("editor step history", () => {
  it("steps back to the opened image and forward again", () => {
    let state = threeSteps;
    for (const left of [["a", "b"], ["a"], []]) {
      state = goToStep(state, state.steps.length - 1);
      expect(labels(state.steps)).toStrictEqual(left);
      expect(labels(editorHistory(state))).toStrictEqual(["a", "b", "c"]);
    }
    expect(goToStep(state, -1)).toBe(state);
    for (const reached of [["a"], ["a", "b"], ["a", "b", "c"]]) {
      state = goToStep(state, state.steps.length + 1);
      expect(labels(state.steps)).toStrictEqual(reached);
    }
    expect(state.undone).toStrictEqual([]);
  });

  it("jumps to any step and drops Redo after a new save", () => {
    const back = goToStep(threeSteps, 1);
    expect(labels(back.steps)).toStrictEqual(["a"]);
    const saved = apply(back, step("d"));
    expect(labels(editorHistory(saved))).toStrictEqual(["a", "d"]);
    expect(saved.undone).toStrictEqual([]);
  });

  it("stays on the current step while a draft is open", () => {
    const drafting = markDraft(threeSteps, "eraser", true);
    expect(goToStep(drafting, 0)).toBe(drafting);
    expect(
      goToStep(markDraft(drafting, "eraser", false), 0).steps
    ).toStrictEqual([]);
  });

  it("asks before leaving only while settings are changed and not applied", () => {
    const changed = markUnapplied(threeSteps, "scale", true);
    expect(hasUnsavedWork(changed)).toBeTruthy();
    expect(markUnapplied(changed, "scale", true)).toBe(changed);
    expect(hasUnsavedWork(apply(changed, step("d", "scale")))).toBeFalsy();
    // Saving another tool leaves the change waiting.
    expect(hasUnsavedWork(apply(changed, step("d")))).toBeTruthy();
    expect(hasUnsavedWork(markUnapplied(changed, "scale", false))).toBeFalsy();
  });

  it("stops asking about settings the user kept the image without", () => {
    const changed = markUnapplied(
      { ...threeSteps, tool: "scale" },
      "scale",
      true
    );
    const kept = keepResult(changed, "c");
    expect(kept.keep).toBe("c");
    expect(hasUnsavedWork(kept)).toBeFalsy();
    // Another tool's change still counts, and so does a second look at Scale.
    expect(hasUnsavedWork(markUnapplied(kept, "grid", true))).toBeTruthy();
    expect(hasUnsavedWork(selectTool(kept, "scale"))).toBeTruthy();
  });

  it("compares images by what is visible", () => {
    const kept = image(9, 8, 7, 255, 255, 255, 255, 0);
    expect(samePixels(kept, image(9, 8, 7, 255, 0, 0, 0, 0))).toBeTruthy();
    expect(samePixels(kept, image(9, 8, 6, 255, 0, 0, 0, 0))).toBeFalsy();
    expect(samePixels(kept, image(9, 8, 7, 255, 0, 0, 0, 1))).toBeFalsy();
    expect(samePixels(kept, image(9, 8, 7, 255))).toBeFalsy();
  });

  it("opens Grid on the size an approval needs", () => {
    const ready = prepareInGrid(initialEditorState("inspect", true), {
      width: 64,
      height: 64,
    });
    expect(ready).toMatchObject({
      tool: "grid",
      readOnly: false,
      settings: { grid: { preset: "64", width: "64", height: "64" } },
    });
    // A scaled target is larger than Grid can prepare.
    expect(
      prepareInGrid(initialEditorState(), { width: 192, height: 192 }).settings
        .grid
    ).toBeUndefined();
  });
});
