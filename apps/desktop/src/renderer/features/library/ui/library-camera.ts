import { useLayoutEffect, useRef, useState } from "react";

import { fitScale, stepZoom } from "../../editor/store/editor-store";
import { observeDevicePixelRatio } from "../../image-viewer/canvas/grid-canvas";

interface Point {
  x: number;
  y: number;
}
const center = { x: 0, y: 0 };
type Zoom = number | "fit" | "actual";

function bounded(offset: number, rendered: number, viewport: number) {
  const limit = Math.max(0, (rendered - viewport) / 2 + 40);
  return Math.max(-limit, Math.min(limit, offset));
}

export function useLibraryPixelRatio() {
  const [dpr, setDpr] = useState(window.devicePixelRatio || 1);
  useLayoutEffect(() => observeDevicePixelRatio(setDpr), []);
  return dpr;
}

/** Keep the pixel under the cursor fixed as the display scale changes. */
export function useLibraryCamera(image: { width: number; height: number }) {
  const [pane, setPane] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const drag = useRef<Point | null>(null);
  const dpr = useLibraryPixelRatio();
  const [view, setView] = useState<{ zoom: Zoom; offset: Point }>({
    zoom: "fit",
    offset: center,
  });

  useLayoutEffect(() => {
    if (!pane || typeof ResizeObserver === "undefined") {
      return () => {
        /* No viewport to detach. */
      };
    }
    const observer = new ResizeObserver(() => {
      if (pane.clientWidth && pane.clientHeight) {
        setSize({ width: pane.clientWidth, height: pane.clientHeight });
      }
    });
    observer.observe(pane);
    return () => {
      observer.disconnect();
    };
  }, [pane]);
  const fit = size.width > 80 && size.height > 80 ? fitScale(size, image) : 1;
  const { zoom } = view;
  const manual = zoom === "actual" ? 1 / dpr : zoom;
  const scale = manual === "fit" ? fit : manual;
  const x = bounded(view.offset.x, image.width * scale, size.width);
  const y = bounded(view.offset.y, image.height * scale, size.height);
  useLayoutEffect(() => {
    if (!pane) {
      return () => {
        /* No viewport to detach. */
      };
    }

    function pan(dx: number, dy: number) {
      setView((previous) => ({
        ...previous,
        offset: {
          x: bounded(dx, image.width * scale, size.width),
          y: bounded(dy, image.height * scale, size.height),
        },
      }));
    }
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (!event.deltaY) {
        return;
      }
      const rect = pane.getBoundingClientRect();
      const px = event.clientX - rect.left - rect.width / 2;
      const py = event.clientY - rect.top - rect.height / 2;
      const next = stepZoom(scale, event.deltaY > 0 ? -1 : 1);
      if (next !== scale) {
        setView({
          zoom: next,
          offset: {
            x: px + ((x - px) * next) / scale,
            y: py + ((y - py) * next) / scale,
          },
        });
      }
    };
    const start = (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary) {
        return;
      }
      pane.setPointerCapture(event.pointerId);
      pane.focus({ preventScroll: true });
      drag.current = { x: event.clientX - x, y: event.clientY - y };
    };
    const move = (event: PointerEvent) => {
      if (drag.current && pane.hasPointerCapture(event.pointerId)) {
        pan(event.clientX - drag.current.x, event.clientY - drag.current.y);
      }
    };
    const keys = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }
      switch (event.key) {
        case "ArrowLeft": {
          pan(x + 48, y);
          break;
        }
        case "ArrowRight": {
          pan(x - 48, y);
          break;
        }
        case "ArrowUp": {
          pan(x, y + 48);
          break;
        }
        case "ArrowDown": {
          pan(x, y - 48);
          break;
        }
        case "0": {
          setView({ zoom: "fit", offset: center });
          break;
        }
        case "1": {
          setView({ zoom: "actual", offset: center });
          break;
        }
        case "+":
        case "=":
        case "-": {
          setView({
            zoom: stepZoom(scale, event.key === "-" ? -1 : 1),
            offset: center,
          });
          break;
        }
        default: {
          return;
        }
      }
      event.preventDefault();
    };
    pane.addEventListener("wheel", wheel, { passive: false });
    pane.addEventListener("pointerdown", start);
    pane.addEventListener("pointermove", move);
    pane.addEventListener("keydown", keys);
    return () => {
      pane.removeEventListener("wheel", wheel);
      pane.removeEventListener("pointerdown", start);
      pane.removeEventListener("pointermove", move);
      pane.removeEventListener("keydown", keys);
    };
  }, [pane, scale, image.width, image.height, size.width, size.height, x, y]);
  return {
    attach: setPane,
    zoom,
    scale,
    transform: `translate(${Math.round(x)}px, ${Math.round(y)}px)`,
    setZoom: (value: Zoom) => {
      setView({ zoom: value, offset: center });
    },
  };
}

export type LibraryCamera = ReturnType<typeof useLibraryCamera>;
