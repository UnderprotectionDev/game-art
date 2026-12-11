import type { PixelGrid } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/store";
import { useCallback } from "react";

import { connectImageCanvas } from "../canvas/grid-canvas";
import type { ViewSettings, Zoom } from "../canvas/grid-canvas";
import type { GridSettings } from "../store/grid-settings";

const zoomLevels = [
  ["fit", "Fit"],
  [1, "1:1"],
  [2, "2×"],
  [4, "4×"],
  [8, "8×"],
] as const satisfies readonly (readonly [Zoom, string])[];

interface ImageViewerProps {
  width: number;
  height: number;
  src: string;
  label: string;
  canvasLabel: string;
  identity: string;
  gridStore?: Store<GridSettings>;
  detectedGrid?: PixelGrid | null;
  initialZoom?: Zoom;
  fixedZoom?: boolean;
  viewStore?: Store<ViewSettings>;
  attachInteraction?: (canvas: HTMLCanvasElement) => () => void;
  interactive?: boolean;
}

function ImageViewerCanvas({
  width,
  height,
  src,
  label,
  canvasLabel,
  identity,
  gridStore,
  detectedGrid = null,
  fixedZoom = false,
  attachInteraction,
  interactive = false,
  view,
}: ImageViewerProps & { view: Store<ViewSettings> }) {
  const { zoom, status } = useSelector(view);
  const attach = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (canvas === null) {
        return () => {
          /* No canvas attached. */
        };
      }
      const disconnect = connectImageCanvas(
        canvas,
        view,
        { width, height, src },
        gridStore === undefined ? undefined : { store: gridStore, detectedGrid }
      );
      const disconnectInteraction = attachInteraction?.(canvas);
      return () => {
        disconnectInteraction?.();
        disconnect();
      };
    },
    [view, width, height, src, gridStore, detectedGrid, attachInteraction]
  );
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-caption">{label}</legend>
      {status === "ready" && (
        <p>
          Actual Size {width} × {height} px
        </p>
      )}
      {status === "loading" && <output>Reading image…</output>}
      {status === "error" && (
        <p role="alert">
          Image preview unavailable or dimensions do not match the saved image.
        </p>
      )}
      {!fixedZoom && (
        <div className="flex flex-wrap gap-1">
          {zoomLevels.map(([value, name]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant="secondary"
              aria-pressed={zoom === value}
              disabled={status !== "ready"}
              onClick={() => {
                view.setState((previous) => ({ ...previous, zoom: value }));
              }}
            >
              {name}
            </Button>
          ))}
        </div>
      )}
      <section
        aria-label={`${label} viewport — ${identity}`}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Oversized images must remain keyboard-scrollable without shrinking.
        tabIndex={0}
        className="bg-workbench-preview border-workbench-divider rounded-card max-h-80 min-w-0 overflow-auto border"
      >
        <canvas
          ref={attach}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The live Canvas 2D surface is not a static image.
          role="img"
          aria-label={canvasLabel}
          hidden={status !== "ready"}
          data-interactive={interactive && status === "ready"}
          className={
            status === "ready"
              ? `block max-w-none touch-none [image-rendering:pixelated] ${interactive ? "cursor-crosshair" : ""}`
              : "hidden"
          }
        />
      </section>
      {gridStore !== undefined && zoom === 1 && (
        <p className="text-caption">
          Grid hidden at 1:1. Enlarge or Fit to adjust the overlay.
        </p>
      )}
    </fieldset>
  );
}

function OwnedImageViewer(props: ImageViewerProps) {
  const view = useCreateStore<ViewSettings>({
    zoom: props.initialZoom ?? "fit",
    status: "loading",
  });
  return <ImageViewerCanvas {...props} view={view} />;
}

export function ImageViewer(props: ImageViewerProps) {
  return props.viewStore === undefined ? (
    <OwnedImageViewer {...props} />
  ) : (
    <ImageViewerCanvas {...props} view={props.viewStore} />
  );
}
