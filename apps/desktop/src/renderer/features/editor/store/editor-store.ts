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
 * from the current one; the input Candidate or Revision is never changed. */
export interface EditorStep {
  tool: EditorTool;
  label: string;
  result: Candidate;
  /** Grid settings the step was saved with, so the remounted Grid tool
   * shows them as saved rather than as a new draft. */
  grid?: GridStart;
  /** Areas a cutout left in the background color because they are enclosed. */
  enclosedKept?: number;
}

/** Grid settings an editor starts from, e.g. the grid reviewed in Jobs. */
export type GridStart = Pick<
  ApplyPixelGridInput,
  | "sampling"
  | "colors"
  | "trim"
  | "targetSize"
  | "manualGrid"
  | "fit"
  | "paletteId"
  | "guideRevisionId"
>;

export interface TargetDraft {
  sampling?: GridStart["sampling"];
  /** Absent lets the core choose. */
  colors?: GridStart["colors"];
  trim?: GridStart["trim"];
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
  /** Saved steps up to the one on screen, oldest first. */
  steps: readonly EditorStep[];
  /** Steps Undo went back over, the next Redo last. They stay saved. */
  undone: readonly EditorStep[];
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
  /** Tools with changed settings that no saved step has. They survive a tool
   * switch, so only leaving the editor asks. */
  unapplied?: readonly EditorTool[];
  /** Tools whose changed settings Keep went ahead without. The settings stay,
   * but leaving no longer asks about them. */
  skipped?: readonly EditorTool[];
  /** The result the user chose to keep, until its approval panel opens. */
  keep?: string;
  /** A replaced Revision opens as a viewer; its color variants still work. */
  readOnly: boolean;
  /** Background behind the canvas images and the True size wells. */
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
    undone: [],
    settings: {},
    matte: "checker",
  };
}

/** Settings a tool's saved step already holds; the tool then starts from it. */
const savedWithStep = new Set<EditorTool>(["grid", "scale", "alpha"]);

export function adoptEditorStep(
  state: EditorState,
  inputResultId: string,
  baseResultId: string,
  step: EditorStep
): EditorState {
  const current = state.steps.at(-1)?.result.resultId ?? inputResultId;
  if (current !== baseResultId) {
    return state;
  }
  const saved = savedWithStep.has(step.tool);
  return {
    ...state,
    steps: [...state.steps, step],
    undone: [],
    settings: saved
      ? { ...state.settings, [step.tool]: undefined }
      : state.settings,
    gridMeasurement: step.tool === "grid" ? undefined : state.gridMeasurement,
    unapplied: state.unapplied?.filter((tool) => tool !== step.tool),
  };
}

/** Remembers what the newest cutout left behind, after its preview is gone. */
export function noteEnclosedKept(
  state: EditorState,
  enclosedKept: number
): EditorState {
  const last = state.steps.at(-1);
  if (last?.tool !== "cutout") {
    return state;
  }
  const label = `Cutout · ${enclosedKept} enclosed ${enclosedKept === 1 ? "area" : "areas"} kept`;
  return {
    ...state,
    steps: [...state.steps.slice(0, -1), { ...last, label, enclosedKept }],
  };
}

/** Every step of this session, oldest first, undone ones included. */
export function editorHistory(state: Pick<EditorState, "steps" | "undone">) {
  return [...state.steps, ...state.undone.toReversed()];
}

/** Shows the result after `count` steps; 0 is the opened input. */
export function goToStep(state: EditorState, count: number): EditorState {
  const history = editorHistory(state);
  const next = Math.max(0, Math.min(history.length, count));
  if (next === state.steps.length || (state.drafts?.length ?? 0) > 0) {
    return state;
  }
  return {
    ...state,
    keep: undefined,
    steps: history.slice(0, next),
    undone: history.slice(next).toReversed(),
    // An unchanged measurement belongs to the step being left.
    gridMeasurement:
      state.unapplied?.includes("grid") === true
        ? state.gridMeasurement
        : undefined,
  };
}

/** Shows an earlier saved result: its own step of this session, else a new
 * step for a result from before this session. */
export function showResult(
  state: EditorState,
  input: Candidate,
  { result, tool, label }: EditorStep
): EditorState {
  if (result.resultId === input.resultId) {
    return goToStep(state, 0);
  }
  const index = editorHistory(state).findLastIndex(
    (step) => step.result.resultId === result.resultId
  );
  return index === -1
    ? adoptEditorStep(
        state,
        input.resultId,
        state.steps.at(-1)?.result.resultId ?? input.resultId,
        { tool, label, result }
      )
    : goToStep(state, index + 1);
}

const noTools: readonly EditorTool[] = [];

function withMember(
  current: readonly EditorTool[],
  tool: EditorTool,
  member: boolean
) {
  if (current.includes(tool) === member) {
    return current;
  }
  return member ? [...current, tool] : current.filter((id) => id !== tool);
}

export function markUnapplied(
  state: EditorState,
  tool: EditorTool,
  changed: boolean
): EditorState {
  const current = state.unapplied ?? noTools;
  const unapplied = withMember(current, tool, changed);
  return unapplied === current ? state : { ...state, unapplied };
}

/** Changed settings the user has not decided about yet. */
export function openSettings(state: EditorState) {
  const { unapplied = noTools, skipped = noTools } = state;
  return skipped.length === 0
    ? unapplied
    : unapplied.filter((tool) => !skipped.includes(tool));
}

/** Leaving would lose strokes, mappings or changed settings. */
export function hasUnsavedWork(state: EditorState) {
  return (state.drafts?.length ?? 0) + openSettings(state).length > 0;
}

export function markDraft(
  state: EditorState,
  tool: EditorTool,
  dirty: boolean
): EditorState {
  const current = state.drafts ?? noTools;
  const drafts = withMember(current, tool, dirty);
  return drafts === current ? state : { ...state, drafts };
}

/** Grid and Scale preview another size, so a zoom level means another view. */
const resizes = (tool: EditorTool) => tool === "grid" || tool === "scale";

export function selectTool(state: EditorState, tool: EditorTool): EditorState {
  if (state.tool !== tool && (state.drafts?.length ?? 0) > 0) {
    return { ...state, leaveRequested: true, nextTool: tool };
  }
  return state.tool === tool
    ? state
    : {
        ...state,
        tool,
        keep: undefined,
        // Its preview is on screen again, so its settings count again.
        skipped: state.skipped?.filter((id) => id !== tool),
        compare: preferredCompare[tool],
        ...(resizes(state.tool) || resizes(tool)
          ? { zoom: "fit" as const, pan: centered }
          : undefined),
        visited: state.visited.includes(tool)
          ? state.visited
          : [...state.visited, tool],
      };
}

/** Shows only the saved result and opens its approval, so the canvas and the
 * panel are the same image. */
export function keepResult(state: EditorState, resultId: string): EditorState {
  const next = selectTool(state, "inspect");
  return next.tool === "inspect"
    ? {
        ...next,
        compare: "after",
        keep: resultId,
        skipped: [...(next.skipped ?? noTools), state.tool],
      }
    : next;
}

export const targetPresets = ["16", "32", "64", "128"] as const;
/** Longest sprite edge Grid can prepare. */
export const maxTargetEdge = 128;

export function targetDraft(
  size: { width: number; height: number },
  rest: Partial<Omit<TargetDraft, "preset" | "width" | "height">> = {}
): TargetDraft {
  const width = String(size.width);
  const height = String(size.height);
  return {
    fit: "pad",
    paletteId: "",
    guideRevisionId: "",
    ...rest,
    preset:
      targetPresets.find((edge) => edge === width && edge === height) ??
      "custom",
    width,
    height,
  };
}

/** Opens Grid on the size an approval needs. */
export function prepareInGrid(
  state: EditorState,
  target: { width: number; height: number } | undefined
): EditorState {
  const next = selectTool({ ...state, readOnly: false }, "grid");
  return next.tool !== "grid" ||
    target === undefined ||
    Math.max(target.width, target.height) > maxTargetEdge
    ? next
    : { ...next, settings: { ...next.settings, grid: targetDraft(target) } };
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
