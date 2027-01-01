import type { ClipDocument, ClipFrame } from "@gameartcraft/contracts";
import type { Store } from "@tanstack/react-store";

import type { StageZoom } from "../../editor/store/editor-store";
import type { FrameMove } from "./clip-timeline";

export type ClipMode = "timeline" | "loop" | "align";
export type ClipMatte = "checker" | "dark" | "light" | "grass";

/** Transient UI of one open clip. The document, its changes and its history
 * stay in the Rust core. */
export interface ClipEditorState {
  mode: ClipMode;
  /** The frame the inspector shows; the first one until someone picks. */
  selected?: number;
  onion: boolean;
  /** Neighbours under the frame in Align, which starts without them. */
  alignOnion: boolean;
  zoom: StageZoom;
  /** Measured size of the stage, which "fit" follows. */
  stage: { width: number; height: number };
  /** Measured width of the timeline lanes. */
  lanes: number;
  /** Background of the True size well. */
  matte: ClipMatte;
  /** A frame on its way to another place. `x` is the lifted card's left edge
   * while a pointer carries it. */
  move?: FrameMove & { x?: number };
  /** A duration being dragged, on the scale the drag started with. */
  resize?: { frame: number; durationMs: number; scale: number };
  /** Stops following the pointer that drags on the timeline lanes. */
  stopGesture?: () => void;
  /** The approval panel is open. */
  approving: boolean;
  /** The sheet was closed, so Make sheet takes the focus back. */
  sheetClosed: boolean;
  /** Set after an approval; the delivery button takes the focus. */
  justApproved: boolean;
  /** Runs once the user decided what happens to an unsaved change. */
  leave?: () => void;
}
export type ClipEditorStore = Store<ClipEditorState>;

export const initialClipEditor: ClipEditorState = {
  mode: "timeline",
  onion: true,
  alignOnion: false,
  zoom: "fit",
  stage: { width: 0, height: 0 },
  lanes: 972,
  matte: "checker",
  approving: false,
  sheetClosed: false,
  justApproved: false,
};

/** The selected frame, or the first one once it is gone. */
export function selectedFrame(
  { edit }: Pick<ClipDocument, "edit">,
  selected: number | undefined
): ClipFrame | undefined {
  return edit.frames.find(({ id }) => id === selected) ?? edit.frames[0];
}

/** Approved and untouched since. */
export function isApproved({ base, changes, unsaved }: ClipDocument) {
  return base.revision !== null && changes.length === 0 && unsaved === null;
}

/** Room beside the picture, and above and below it for the stage's labels. */
const editorRoom = { width: 24, height: 68 };

/** Whole device pixels for one picture pixel. */
export function stageScale(
  { zoom, stage }: Pick<ClipEditorState, "zoom" | "stage">,
  canvas: { width: number; height: number },
  dpr: number,
  room = editorRoom
) {
  if (zoom === "actual") {
    return 1;
  }
  if (zoom !== "fit") {
    return zoom;
  }
  const fit = Math.floor(
    dpr *
      Math.min(
        (stage.width - room.width) / canvas.width,
        (stage.height - room.height) / canvas.height
      )
  );
  return Math.max(1, fit);
}
