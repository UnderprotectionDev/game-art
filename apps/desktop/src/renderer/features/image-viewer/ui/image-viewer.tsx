import type { PixelGrid } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/store";
import { useCallback, useLayoutEffect } from "react";
import type { RefCallback } from "react";

import { connectImageCanvas, editableMaxCssSize } from "../canvas/grid-canvas";
import type {
  AttachCanvasInteraction,
  CanvasSource,
  ViewSettings,
  Zoom,
} from "../canvas/grid-canvas";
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
  smooth?: boolean;
  showTransparency?: boolean;
  canvasOnly?: boolean;
  fitMaxWidth?: number;
  fitViewport?: string;
  viewStore?: Store<ViewSettings>;
  attachInteraction?: AttachCanvasInteraction;
  interactive?: boolean;
  frameVersion?: number;
}

function useCanvasSource({
  width,
  height,
  src,
  identity,
  frameVersion,
}: CanvasSource) {
  // Bridge the React source descriptor into the attached canvas controller.
  // It is not a second owner of the image or edit history.
  const source = useCreateStore<CanvasSource>({
    width,
    height,
    src,
    identity,
    frameVersion,
  });
  useLayoutEffect(() => {
    const previous = source.get();
    if (
      previous.width !== width ||
      previous.height !== height ||
      previous.src !== src ||
      previous.identity !== identity ||
      previous.frameVersion !== frameVersion
    ) {
      source.setState(() => ({ width, height, src, identity, frameVersion }));
    }
  }, [source, width, height, src, identity, frameVersion]);
  return source;
}

function framePresentation(
  status: ViewSettings["status"],
  hasFrame: boolean | undefined,
  editable: boolean,
  interactive: boolean,
  displayedVersion: number | undefined,
  frameVersion: number | undefined
) {
  const showCanvas = status === "ready" || (editable && hasFrame === true);
  // An append-only frame can be edited while its newer PNG decodes. Undo
  // may restore pixels, so wait for its replacement frame before erasing.
  const canInteract =
    interactive &&
    (status === "ready" ||
      (status === "loading" &&
        showCanvas &&
        displayedVersion !== undefined &&
        frameVersion !== undefined &&
        displayedVersion <= frameVersion));
  return { showCanvas, canInteract };
}

function ImageDecodeError({
  retained,
  onRetry,
}: {
  retained: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-2">
      <p role="alert">
        {retained
          ? "New image preview unavailable. The last verified preview is shown."
          : "Image preview unavailable or dimensions do not match the saved image."}
      </p>
      <Button type="button" variant="secondary" onClick={onRetry}>
        Retry image preview
      </Button>
    </div>
  );
}

function ViewerCanvas({
  attach,
  label,
  shown,
  interactive,
  transparency,
  smooth,
  centered,
}: {
  attach: RefCallback<HTMLCanvasElement>;
  label: string;
  shown: boolean;
  interactive: boolean;
  transparency: boolean;
  smooth: boolean;
  centered: boolean;
}) {
  return (
    <canvas
      ref={attach}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The live Canvas 2D surface is not a static image.
      role="img"
      aria-label={label}
      hidden={!shown}
      data-interactive={interactive}
      data-transparency={transparency}
      className={
        shown
          ? `data-[transparency=true]:transparency-checker block max-w-none touch-none data-[interactive=true]:cursor-crosshair ${smooth ? "" : "[image-rendering:pixelated]"} ${centered ? "mx-auto" : ""}`
          : "hidden"
      }
    />
  );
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
  smooth = false,
  showTransparency,
  canvasOnly = false,
  fitMaxWidth,
  fitViewport,
  attachInteraction,
  interactive = false,
  frameVersion,
  view,
}: ImageViewerProps & { view: Store<ViewSettings> }) {
  const {
    zoom,
    status,
    hasFrame,
    frameVersion: displayedVersion,
  } = useSelector(view);
  const source = useCanvasSource({
    width,
    height,
    src,
    identity,
    frameVersion,
  });
  const attach = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (canvas === null) {
        return () => {
          /* No canvas attached. */
        };
      }
      return connectImageCanvas(
        canvas,
        view,
        source,
        gridStore === undefined
          ? undefined
          : { store: gridStore, detectedGrid },
        attachInteraction,
        fitMaxWidth,
        smooth,
        fitViewport === undefined
          ? undefined
          : canvas.closest<HTMLElement>(fitViewport)
      );
    },
    [
      view,
      source,
      gridStore,
      detectedGrid,
      attachInteraction,
      fitMaxWidth,
      fitViewport,
      smooth,
    ]
  );
  const editable = attachInteraction !== undefined;
  const { showCanvas, canInteract } = framePresentation(
    status,
    hasFrame,
    editable,
    interactive,
    displayedVersion,
    frameVersion
  );
  const canvas = (
    <ViewerCanvas
      attach={attach}
      label={canvasLabel}
      shown={showCanvas}
      interactive={canInteract}
      transparency={showTransparency ?? editable}
      smooth={smooth}
      centered={editable}
    />
  );
  if (canvasOnly) {
    return (
      <>
        {canvas}
        {status === "error" && (
          <span role="alert">Image preview unavailable.</span>
        )}
      </>
    );
  }
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-caption">{label}</legend>
      {showCanvas && (
        <p>
          Actual Size {width} × {height} px
        </p>
      )}
      {status === "loading" && !showCanvas && <output>Reading image…</output>}
      {status === "error" && (
        <ImageDecodeError
          retained={showCanvas}
          onRetry={() => {
            // Retrying the same source creates a new decode attempt without
            // replacing the canvas controller or changing project pixels.
            source.setState((previous) => ({ ...previous }));
          }}
        />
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
              disabled={!showCanvas}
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
        className={`bg-workbench-preview border-workbench-divider rounded-card relative min-w-0 overflow-auto border ${editable ? "" : "max-h-80"}`}
        style={editable ? { maxHeight: editableMaxCssSize } : undefined}
      >
        {canvas}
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
