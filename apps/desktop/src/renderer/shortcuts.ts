import { formatForAria } from "@tanstack/react-hotkeys";
import type { Hotkey } from "@tanstack/react-hotkeys";

export { workspaceShortcuts } from "@gameartcraft/contracts";

/** The value of `aria-keyshortcuts`. `useFormatForAria` subscribes each caller
 * to every registration and re-runs all `enabled` checks on each change, which
 * stalls the editor for hundreds of milliseconds. */
export function ariaShortcut(hotkey: Hotkey) {
  // oxlint-disable-next-line typescript/no-deprecated -- See above.
  return formatForAria(hotkey);
}

export const editorShortcuts = {
  undo: "Mod+Z",
  redo: "Mod+Shift+Z",
  zoomIn: "=",
  zoomInShifted: "+",
  zoomOut: "-",
  fit: "0",
  actual: "1",
  before: "B",
  split: "\\",
  back: "Escape",
} as const;

export const clipShortcuts = {
  play: "Space",
  earlier: "Alt+ArrowLeft",
  later: "Alt+ArrowRight",
  previousCell: "ArrowLeft",
  nextCell: "ArrowRight",
} as const;

export const toolShortcuts = {
  inspect: "V",
  grid: "G",
  scale: "S",
  hd: "S",
  cutout: "C",
  alpha: "A",
  palette: "P",
  eraser: "E",
  variant: "R",
  nineSlice: "N",
} as const;

export const referenceShortcuts = {
  generate: "Mod+Enter",
  yes: "Y",
  no: "N",
} as const;

const openLayer =
  '[data-open]:is([role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"])';

/** An open dialog or menu owns the keyboard, and hidden workspaces keep their
 * state without listening. */
export function acceptsShortcuts(surface: Element | null) {
  return (
    surface !== null &&
    surface.closest("[hidden], [inert]") === null &&
    document.querySelector(openLayer) === null
  );
}
