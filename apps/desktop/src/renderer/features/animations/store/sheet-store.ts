import type { ClipTrack } from "@gameartcraft/contracts";
import type { Store } from "@tanstack/react-store";

import type { StageZoom } from "../../editor/store/editor-store";
import { initialClock } from "./clip-clock-store";
import type { ClipClock } from "./clip-clock-store";
import type { ClipMatte } from "./clip-editor-store";

export type SheetRevision = NonNullable<ClipTrack["revision"]>;

/** Transient UI of one open sprite sheet. */
export interface SheetState {
  /** "actual" shows the whole PNG at true size. */
  zoom: StageZoom;
  /** The stage's zoom, kept while the PNG shows at true size. */
  stageZoom: Exclude<StageZoom, "actual">;
  /** Measured room for one cell, which "fit" follows. */
  stage: { width: number; height: number };
  ground: ClipMatte;
  /** Another Revision than the active one. */
  picked?: SheetRevision;
  /** Its Godot delivery is open in place of the sheet. */
  godot: boolean;
}

export const initialSheet: SheetState = {
  zoom: "fit",
  stageZoom: "fit",
  stage: { width: 0, height: 0 },
  ground: "checker",
  godot: false,
};

/** Switches the zoom. At true size nothing plays. */
export function zoomSheet(
  store: Store<SheetState>,
  clock: Store<ClipClock>,
  zoom: StageZoom
) {
  store.setState((state) => ({
    ...state,
    zoom,
    stageZoom: zoom === "actual" ? state.stageZoom : zoom,
  }));
  if (zoom === "actual") {
    clock.setState((state) => ({ ...state, playing: false }));
  }
}

export function pickRevision(
  store: Store<SheetState>,
  clock: Store<ClipClock>,
  picked: SheetRevision
) {
  store.setState((state) => ({ ...state, picked }));
  clock.setState(() => initialClock);
}
