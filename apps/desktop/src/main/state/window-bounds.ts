import { screen } from "electron";
import type { BrowserWindow } from "electron";

import type { DesktopStateStore, WindowBounds } from "./desktop-state";

const defaultSize = { width: 1440, height: 900 };
/** Enough of the titlebar must stay reachable to drag the window back. */
const reachable = 120;

/** The last window size and place, no larger than the display it opens on. */
export function restoredBounds(saved: WindowBounds | undefined) {
  if (saved === undefined) {
    return defaultSize;
  }
  const { x, y, width, height } = saved;
  const display = screen
    .getAllDisplays()
    .find(
      ({ workArea }) =>
        x + width > workArea.x + reachable &&
        x < workArea.x + workArea.width - reachable &&
        y >= workArea.y - 1 &&
        y < workArea.y + workArea.height - reachable
    );
  const { workArea } = display ?? screen.getPrimaryDisplay();
  const size = {
    width: Math.min(width, workArea.width),
    height: Math.min(height, workArea.height),
  };
  if (display === undefined) {
    return size;
  }
  // A side that had to shrink now fills the display, so it starts at its edge.
  return {
    x: size.width < width ? workArea.x : x,
    y: size.height < height ? workArea.y : y,
    ...size,
  };
}

export function keepWindowBounds(
  window: BrowserWindow,
  state: DesktopStateStore
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    if (!window.isDestroyed() && !window.isMinimized()) {
      state.rememberWindow({
        ...window.getNormalBounds(),
        maximized: window.isMaximized(),
      });
    }
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(save, 400);
  };
  window.on("resize", later);
  window.on("move", later);
  window.on("close", save);
}
