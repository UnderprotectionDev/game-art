import { useHotkeys } from "@tanstack/react-hotkeys";
import { useEffect } from "react";

import {
  acceptsShortcuts,
  editorShortcuts,
  toolShortcuts,
} from "../../../../shortcuts";
import { zoomHotkeys } from "../../../animations/ui/clip-editor/clip-keys";
import type { StageZoom } from "../../../editor/store/editor-store";
import type { HistoryActions } from "../../../editor/ui/workspace/step-history";
import { turnPage } from "../../store/editor";
import { useEffectEditor } from "./effect-editor-env";

const tools = ["inspect", "alpha", "variant"] as const;

/** Shortcuts every page of the effect editor shares. */
export function usePageHotkeys(
  scale: number,
  { undo, redo }: HistoryActions,
  setZoom: (zoom: StageZoom) => void
) {
  const { store, surface } = useEffectEditor();
  useHotkeys(
    [
      ...zoomHotkeys(scale, setZoom),
      ...tools.map((tool) => ({
        hotkey: toolShortcuts[tool],
        callback: () => {
          store.setState((state) => turnPage(state, { tool }));
        },
      })),
      ...[
        { hotkey: editorShortcuts.undo, action: undo },
        { hotkey: editorShortcuts.redo, action: redo },
      ].map(({ hotkey, action }) => ({
        hotkey,
        callback: () => {
          if (!action.disabled) {
            action.handleClick();
          }
        },
      })),
    ],
    {
      enabled: () => acceptsShortcuts(surface.current),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      conflictBehavior: "allow",
    }
  );
  useEffect(() => {
    const hold = (held: boolean) => {
      if (store.get().held !== held) {
        store.setState((state) => ({ ...state, held }));
      }
    };
    const isBefore = ({ key }: KeyboardEvent) =>
      key.toUpperCase() === editorShortcuts.before;
    const down = (event: KeyboardEvent) => {
      if (
        isBefore(event) &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        acceptsShortcuts(surface.current)
      ) {
        hold(true);
      }
    };
    const up = (event: KeyboardEvent) => {
      if (isBefore(event)) {
        hold(false);
      }
    };
    const release = () => {
      hold(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }, [store, surface]);
}
