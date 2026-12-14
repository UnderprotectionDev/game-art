import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback, useLayoutEffect } from "react";
import type { ReactNode } from "react";

import type {
  AttachCanvasInteraction,
  GridOverlay,
} from "../../../image-viewer/canvas/grid-canvas";
import { connectStageCanvas } from "../../canvas/stage-canvas";
import type {
  PixelProbe,
  StageFrame,
  StagePresentation,
  StageSource,
} from "../../canvas/stage-canvas";

export interface StageImage {
  role: "Before" | "After";
  /** Facts before the zoom in the pane label, e.g. ["C-101", "32×32"]. */
  caption: readonly string[];
  /** Facts after the zoom, e.g. ["no edits"]. */
  tail?: readonly string[];
  canvasLabel: string;
  src: string;
  width: number;
  height: number;
  identity: string;
  frameVersion?: number;
  smooth?: boolean;
  pixelGrid?: boolean;
  /** The pane stands for an image this many times larger, e.g. a nearest
   * scale preview drawn from its input; only the zoom label changes. */
  zoomFactor?: number;
  overlay?: GridOverlay;
  attachInteraction?: AttachCanvasInteraction;
  interactive?: boolean;
  /** Positioned over the image in its CSS box, e.g. a crop frame. */
  annotations?: ReactNode;
  onFrame?: (frame: StageFrame) => void;
}

function changed<T extends object>(previous: T, next: T, key: string) {
  if (!(key in next)) {
    return false;
  }
  return Reflect.get(previous, key) !== Reflect.get(next, key);
}

/** Bridges React props into the callback-ref canvas controller. It is not a
 * second owner of the image, the zoom or the edit history. */
function useBridge<T extends object>(value: T) {
  const store = useCreateStore<T>(value);
  useLayoutEffect(() => {
    const previous = store.get();
    if (Object.keys(value).some((key) => changed(previous, value, key))) {
      store.setState(() => value);
    }
  });
  return store;
}

function hex(rgba: PixelProbe["rgba"]) {
  return `#${rgba
    .slice(0, 3)
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

export function StageCanvas({
  image,
  scale,
}: {
  image: StageImage;
  scale: number | "actual";
}) {
  const onFrameChange = image.onFrame;
  const source = useBridge<StageSource>({
    src: image.src,
    width: image.width,
    height: image.height,
    identity: image.identity,
    frameVersion: image.frameVersion,
  });
  const presentation = useBridge<StagePresentation>({
    scale,
    smooth: image.smooth ?? false,
    pixelGrid: image.pixelGrid ?? false,
  });
  const frame = useCreateStore<StageFrame>({ status: "loading" });
  const probe = useCreateStore<PixelProbe | null>(null);
  const status = useSelector(frame, (state) => state.status);
  const displayed = useSelector(frame, (state) => state.frameVersion);
  const hovered = useSelector(probe);
  const { overlay, attachInteraction } = image;
  const attach = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (canvas === null) {
        return () => {
          /* No canvas attached. */
        };
      }
      const subscription =
        onFrameChange === undefined
          ? undefined
          : frame.subscribe(() => {
              onFrameChange(frame.get());
            });
      const disconnect = connectStageCanvas(
        canvas,
        source,
        presentation,
        frame,
        {
          overlay,
          attachInteraction,
          onProbe: (next) => {
            probe.setState(() => next);
          },
        }
      );
      return () => {
        subscription?.unsubscribe();
        disconnect();
      };
    },
    [
      source,
      presentation,
      frame,
      probe,
      overlay,
      attachInteraction,
      onFrameChange,
    ]
  );
  const editable = attachInteraction !== undefined;
  const canInteract =
    (image.interactive ?? false) &&
    (status === "ready" ||
      (status === "loading" &&
        displayed !== undefined &&
        image.frameVersion !== undefined &&
        displayed <= image.frameVersion));
  return (
    <>
      <div className="editor-image" data-status={status}>
        <canvas
          ref={attach}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The live Canvas 2D surface is not a static image.
          role="img"
          aria-label={image.canvasLabel}
          data-interactive={canInteract}
          data-editable={editable}
          className="transparency-checker"
        />
        {image.annotations}
      </div>
      {status === "loading" && displayed === undefined && (
        <output className="editor-pane-message">Reading image…</output>
      )}
      {status === "error" && (
        <p role="alert" className="editor-pane-message">
          Image preview unavailable or dimensions do not match the saved image.
        </p>
      )}
      {hovered !== null && (
        <div className="editor-probe" aria-live="off">
          <span
            className="editor-probe-swatch"
            style={{ backgroundColor: hex(hovered.rgba) }}
          />
          <b>
            x {hovered.x} · y {hovered.y}
          </b>
          <span>
            {hex(hovered.rgba)} · α {hovered.rgba[3]}
          </span>
        </div>
      )}
    </>
  );
}
