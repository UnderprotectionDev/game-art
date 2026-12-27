import { useHotkeys } from "@tanstack/react-hotkeys";
import type { Store } from "@tanstack/react-store";

import { acceptsShortcuts, clipShortcuts } from "../../../../shortcuts";
import type { StageZoom } from "../../../editor/store/editor-store";
import type { ClipClock } from "../../store/clip-clock-store";
import type { clipTimeline } from "../../store/clip-timeline";
import { keepsSpace, zoomHotkeys } from "../clip-editor/clip-keys";
import { sheetTransport } from "./sheet-env";

/** Zoom keys, and Space and the arrows while cells are on the stage. */
export function useSheetShortcuts(
  surface: Store<HTMLElement | null>,
  {
    clock,
    scale,
    onZoom,
    timeline,
  }: {
    clock: Store<ClipClock>;
    scale: number;
    onZoom: (zoom: StageZoom) => void;
    /** Missing while nothing is there to play. */
    timeline?: ReturnType<typeof clipTimeline>;
  }
) {
  const step = (by: 1 | -1) => (event: KeyboardEvent) => {
    if (timeline === undefined) {
      return;
    }
    event.preventDefault();
    const index = sheetTransport(clock, timeline).step(by);
    if (
      event.target instanceof Element &&
      event.target.closest("[data-cell]")
    ) {
      surface
        .get()
        ?.querySelector<HTMLElement>(`[data-cell="${index}"]`)
        ?.focus({ preventScroll: true });
    }
  };
  useHotkeys(
    [
      ...zoomHotkeys(scale, onZoom),
      {
        hotkey: clipShortcuts.previousCell,
        callback: step(-1),
        options: { preventDefault: false },
      },
      {
        hotkey: clipShortcuts.nextCell,
        callback: step(1),
        options: { preventDefault: false },
      },
      {
        hotkey: clipShortcuts.play,
        callback: (event) => {
          // The cell that is already shown has no use for its own Space.
          const shown =
            event.target instanceof Element &&
            event.target.closest('[data-cell][aria-current="true"]') !== null;
          if (timeline === undefined || (keepsSpace(event) && !shown)) {
            return;
          }
          event.preventDefault();
          sheetTransport(clock, timeline).toggle();
        },
        options: { preventDefault: false, ignoreInputs: false },
      },
    ],
    {
      enabled: () => acceptsShortcuts(surface.get()),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      conflictBehavior: "allow",
    }
  );
}
