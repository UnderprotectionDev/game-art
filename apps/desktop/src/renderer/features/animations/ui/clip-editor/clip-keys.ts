import { editorShortcuts } from "../../../../shortcuts";
import type { StageZoom } from "../../../editor/store/editor-store";
import { zoomStep } from "./clip-editor-shell";

/** The zoom keys of every clip surface. */
export function zoomHotkeys(scale: number, onZoom: (zoom: StageZoom) => void) {
  const zoom = (next: StageZoom) => () => {
    onZoom(next);
  };
  const zoomBy = (direction: 1 | -1) =>
    zoom(zoomStep(scale, direction, window.devicePixelRatio || 1));
  return [
    { hotkey: editorShortcuts.zoomIn, callback: zoomBy(1) },
    { hotkey: editorShortcuts.zoomInShifted, callback: zoomBy(1) },
    { hotkey: editorShortcuts.zoomOut, callback: zoomBy(-1) },
    { hotkey: editorShortcuts.fit, callback: zoom("fit") },
    { hotkey: editorShortcuts.actual, callback: zoom("actual") },
  ];
}

/** A focused control keeps its own Space. */
export function keepsSpace({ target }: KeyboardEvent) {
  return (
    target instanceof Element &&
    target.closest(
      'button, a, input, textarea, select, [role="radio"], [role="switch"]'
    ) !== null
  );
}
