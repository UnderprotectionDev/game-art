export { workspaceShortcuts } from "@gameartcraft/contracts";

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
