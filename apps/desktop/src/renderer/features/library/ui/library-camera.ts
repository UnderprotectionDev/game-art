import { useLayoutEffect, useRef, useState } from "react";

import { fitScale, stepZoom } from "../../editor/store/editor-store";
import { createWheelSteps } from "../../image-viewer/canvas/wheel-steps";
import { usePixelRatio } from "../../image-viewer/ui/preview-scale";

interface Point {
  x: number;
  y: number;
}
const center = { x: 0, y: 0 };
/** A number is device pixels per image pixel, so it survives a display change. */
type Zoom = number | "fit" | "actual";

export function comparisonZoom(
  left: number,
  right: number,
  direction: 1 | -1,
  dpr: number
) {
  const edge = direction === 1 ? Math.max(left, right) : Math.min(left, right);
  const next = stepZoom(edge, direction, dpr);
  return next === edge ? undefined : next;
}

function bounded(offset: number, rendered: number, viewport: number) {
  const limit = Math.max(0, (rendered - viewport) / 2 + 40);
  return Math.max(-limit, Math.min(limit, offset));
}

/** Keep the pixel under the cursor fixed as the display scale changes. */
export function useLibraryCamera(
  image: { width: number; height: number },
  smooth: boolean
) {
  const [pane, setPane] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const drag = useRef<Point | null>(null);
  const steps = useRef(createWheelSteps());
  const dpr = usePixelRatio();
  // The two comparison panes fit independently. Zoom controls need both
  // measured scales so that neither pane moves in the opposite direction.
  const [leftFit, setLeftFit] = useState<number>();
  const [rightFit, setRightFit] = useState<number>();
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
  const fit =
    size.width > 80 && size.height > 80
      ? fitScale(size, image, dpr, smooth)
      : 1;
  const { zoom } = view;
  const scale = zoom === "fit" ? fit : (zoom === "actual" ? 1 : zoom) / dpr;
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
      const direction = steps.current(event);
      if (direction === 0) {
        return;
      }
      const rect = pane.getBoundingClientRect();
      const px = event.clientX - rect.left - rect.width / 2;
      const py = event.clientY - rect.top - rect.height / 2;
      const next = stepZoom(scale, direction, dpr);
      if (next !== scale) {
        setView({
          zoom: next * dpr,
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
            zoom: stepZoom(scale, event.key === "-" ? -1 : 1, dpr) * dpr,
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
  }, [
    pane,
    scale,
    dpr,
    image.width,
    image.height,
    size.width,
    size.height,
    x,
    y,
  ]);
  return {
    comparisonFit: [
      [leftFit, setLeftFit],
      [rightFit, setRightFit],
    ] as const,
    attach: setPane,
    zoom,
    scale,
    transform: `translate(${Math.round(x)}px, ${Math.round(y)}px)`,
    /** Takes a CSS scale, like `scale`. */
    setZoom: (value: Zoom) => {
      setView({
        zoom: typeof value === "number" ? value * dpr : value,
        offset: center,
      });
    },
  };
}

export type LibraryCamera = ReturnType<typeof useLibraryCamera>;
