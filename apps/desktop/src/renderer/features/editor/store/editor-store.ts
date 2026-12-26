import type {
  ApplyPixelGridInput,
  Candidate,
  HdFit,
} from "@gameartcraft/contracts";
import type { Store } from "@tanstack/react-store";

import type { GridSettings } from "../../image-viewer/store/grid-settings";

export type EditorTool =
  | "inspect"
  | "grid"
  | "scale"
  | "hd"
  | "cutout"
  | "alpha"
  | "palette"
  | "eraser"
  | "variant";

export type CompareMode = "before" | "after" | "split";
/** A number is device pixels per image pixel, so it survives a display change. */
export type StageZoom = "fit" | "actual" | number;
/** Offset of the image centre, as a share of the shown image. */
export interface StagePan {
  x: number;
  y: number;
}
const centered: StagePan = { x: 0, y: 0 };

/** A locally saved result made in this open editor. Later tools continue
 * from the newest one; the input Candidate or Revision is never changed. */
export interface EditorStep {
  tool: EditorTool;
  label: string;
  result: Candidate;
  /** Grid settings the step was saved with, so the remounted Grid tool
   * shows them as saved rather than as a new draft. */
  grid?: GridStart;
}

/** Grid settings an editor starts from, e.g. the grid reviewed in Jobs. */
export type GridStart = Pick<
  ApplyPixelGridInput,
  | "sampling"
  | "targetSize"
  | "manualGrid"
  | "fit"
  | "paletteId"
  | "guideRevisionId"
>;

export interface TargetDraft {
  sampling?: GridStart["sampling"];
  preset: "16" | "32" | "64" | "128" | "custom";
  width: string;
  height: string;
  fit: ApplyPixelGridInput["fit"];
  /** Saved palette locked in the same step; "" keeps colors. */
  paletteId: string;
  guideRevisionId: string;
}

export interface HdResizeDraft {
  profile: "source" | "2k" | "4k" | "custom";
  size: { width: string; height: string };
  fit: HdFit;
}

export interface ToolSettings {
  scale: { factor: number };
  alpha: string;
  palette: string;
  hd: HdResizeDraft;
  cutout: { tolerance?: string; color?: string; resultId: string };
  grid: TargetDraft;
}

/** Transient UI of one open editor: the Store does not own pixels, edit
 * history or results, which stay in the Rust core. */
export interface EditorState {
  tool: EditorTool;
  visited: readonly EditorTool[];
  compare: CompareMode;
  zoom: StageZoom;
  pan: StagePan;
  steps: readonly EditorStep[];
  /** Missing entries follow the current image's defaults. */
  settings: Partial<ToolSettings>;
  gridMeasurement?: {
    width: number;
    height: number;
    grid: Store<GridSettings>;
    resetBaseline?: GridSettings;
  };
  leaveRequested?: boolean;
  /** Resume only after the current tool has saved or discarded its draft. */
  nextTool?: EditorTool;
  /** Tools holding unsaved work; leaving the editor asks first. */
  drafts?: readonly EditorTool[];
  /** A Revision that a newer one replaced opens as a viewer. */
  readOnly: boolean;
  /** Background of the True size wells. */
  matte: "checker" | "dark" | "light" | "grass";
}

const preferredCompare: Record<EditorTool, CompareMode> = {
  inspect: "after",
  grid: "split",
  scale: "split",
  hd: "after",
  cutout: "split",
  alpha: "split",
  palette: "after",
  eraser: "after",
  variant: "after",
};

export function initialEditorState(
  tool: EditorTool = "inspect",
  readOnly = false
): EditorState {
  return {
    tool,
    readOnly,
    visited: [tool],
    compare: preferredCompare[tool],
    zoom: "fit",
    pan: centered,
    steps: [],
    settings: {},
    matte: "checker",
  };
}

export function adoptEditorStep(
  state: EditorState,
  inputResultId: string,
  baseResultId: string,
  step: EditorStep
): EditorState {
  const current = state.steps.at(-1)?.result.resultId ?? inputResultId;
  return current === baseResultId
    ? { ...state, steps: [...state.steps, step] }
    : state;
}

export function markDraft(
  state: EditorState,
  tool: EditorTool,
  dirty: boolean
): EditorState {
  const drafts = state.drafts ?? [];
  if (drafts.includes(tool) === dirty) {
    return state;
  }
  return {
    ...state,
    drafts: dirty ? [...drafts, tool] : drafts.filter((id) => id !== tool),
  };
}

export function selectTool(state: EditorState, tool: EditorTool): EditorState {
  if (state.tool !== tool && (state.drafts?.length ?? 0) > 0) {
    return { ...state, leaveRequested: true, nextTool: tool };
  }
  return state.tool === tool
    ? state
    : {
        ...state,
        tool,
        compare: preferredCompare[tool],
        zoom: "fit",
        pan: centered,
        visited: state.visited.includes(tool)
          ? state.visited
          : [...state.visited, tool],
      };
}

const steps = [0.125, 0.25, 0.5, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64];
/** Room kept around the image for the pane's role and probe labels. */
const stageMargin = 56;
const reductionMargin = 40;

/** The largest whole magnification that fits pixel art; images larger than
 * the pane are shown at the exact reduction. */
export function fitScale(
  pane: { width: number; height: number },
  image: { width: number; height: number },
  dpr: number,
  smooth = false
) {
  if (smooth) {
    const available = Math.min(
      (pane.width - reductionMargin * 2) / image.width,
      (pane.height - reductionMargin * 2) / image.height
    );
    return Number.isFinite(available) && available > 0 ? available : 1 / dpr;
  }
  const raw =
    dpr *
    Math.min(
      (pane.width - stageMargin * 2) / image.width,
      (pane.height - stageMargin * 2) / image.height
    );
  if (raw < 1) {
    // Reductions keep a narrower frame: no whole-pixel lattice to show.
    const reduced = Math.min(
      (pane.width - reductionMargin * 2) / image.width,
      (pane.height - reductionMargin * 2) / image.height
    );
    if (!Number.isFinite(reduced) || reduced <= 0) {
      return 1 / dpr;
    }
    return reduced * dpr >= 1 ? Math.floor(reduced * dpr) / dpr : reduced;
  }
  if (!Number.isFinite(raw)) {
    return 1 / dpr;
  }
  return (steps.findLast((step) => step >= 1 && step <= raw) ?? 1) / dpr;
}

export function stepZoom(css: number, direction: 1 | -1, dpr: number) {
  const scale = css * dpr;
  const next =
    direction === 1
      ? steps.find((step) => step > scale + 1e-6)
      : steps.toReversed().find((step) => step < scale - 1e-6);
  return next === undefined ? css : next / dpr;
}

export function zoomLabel(scale: number | "actual", dpr: number) {
  if (scale === "actual") {
    return "1×";
  }
  const physical = Number((scale * dpr).toFixed(6));
  return Number.isInteger(physical) && physical >= 1
    ? `${physical}×`
    : `${Math.max(1, Math.round(physical * 100))}%`;
}
