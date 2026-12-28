import { Button } from "@gameartcraft/ui/components/button";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useSelector } from "@tanstack/react-store";
import type { RefObject } from "react";

import {
  acceptsShortcuts,
  ariaShortcut,
  editorShortcuts,
} from "../../../../shortcuts";
import { RedoIcon, UndoIcon } from "../../../editor/ui/workspace/tool-icons";
import type { ClipEditorStore } from "../../store/clip-editor-store";
import { choose, redoChoice, undoChoice } from "../../store/compare-store";
import type { CompareStore } from "../../store/compare-store";
import { ClipStatusBar } from "./clip-editor-shell";
import { zoomHotkeys } from "./clip-keys";
import type { Candidate } from "./compare-candidates";

/** Undo, redo and zoom keys. */
export function useCompareShortcuts(
  surface: RefObject<HTMLElement | null>,
  store: CompareStore,
  view: ClipEditorStore,
  scale: number
) {
  useHotkeys(
    [
      {
        hotkey: editorShortcuts.undo,
        callback: () => {
          store.setState(undoChoice);
        },
      },
      {
        hotkey: editorShortcuts.redo,
        callback: () => {
          store.setState(redoChoice);
        },
      },
      ...zoomHotkeys(scale, (zoom) => {
        view.setState((state) => ({ ...state, zoom }));
      }),
    ],
    {
      enabled: () => acceptsShortcuts(surface.current),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      conflictBehavior: "allow",
    }
  );
}

/** What the user chose. The app never chooses. */
export function ChoiceBar({
  store,
  chosen,
}: {
  store: CompareStore;
  chosen?: Candidate;
}) {
  const canUndo = useSelector(store, ({ past }) => past.length > 0);
  const canRedo = useSelector(store, ({ future }) => future.length > 0);
  return (
    <ClipStatusBar
      tone={chosen ? "choice" : "kept"}
      title={chosen ? `You chose ${chosen.name}` : "No candidate chosen yet"}
      detail="The measurements inform, you decide"
    >
      {chosen && (
        <Button
          variant="link"
          onClick={() => {
            store.setState((state) => choose(state, null));
          }}
        >
          Clear choice
        </Button>
      )}
      <span className="clip-history">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Undo choice"
          aria-keyshortcuts={ariaShortcut(editorShortcuts.undo)}
          disabled={!canUndo}
          focusableWhenDisabled
          onClick={() => {
            store.setState(undoChoice);
          }}
        >
          <UndoIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Redo choice"
          aria-keyshortcuts={ariaShortcut(editorShortcuts.redo)}
          disabled={!canRedo}
          focusableWhenDisabled
          onClick={() => {
            store.setState(redoChoice);
          }}
        >
          <RedoIcon />
        </Button>
      </span>
    </ClipStatusBar>
  );
}
