import type { ClipFrame } from "@gameartcraft/contracts";
import type { Store } from "@tanstack/react-store";
import { useCallback } from "react";
import type { ReactNode } from "react";

import {
  scaledSize,
  usePixelRatio,
} from "../../../image-viewer/ui/preview-scale";
import { hiddenBleed, paintClip, share } from "../../canvas/clip-painter";
import type { ClipLayer, ClipPictures } from "../../canvas/clip-painter";
import type {
  ClipEditorState,
  ClipEditorStore,
} from "../../store/clip-editor-store";

function observeSize(
  element: HTMLElement | null,
  report: (element: HTMLElement) => void
) {
  if (element === null || typeof ResizeObserver === "undefined") {
    return () => {
      /* Nothing to measure. */
    };
  }
  const observer = new ResizeObserver(() => {
    report(element);
  });
  report(element);
  observer.observe(element);
  return () => {
    observer.disconnect();
  };
}

/** Keeps the size "fit" zoom follows. Attach to the stage's element.
 * Pictures side by side share the width. */
export function useStageMeasure<S extends Pick<ClipEditorState, "stage">>(
  store: Store<S>,
  columns = 1
) {
  return useCallback(
    (element: HTMLElement | null) =>
      observeSize(element, ({ clientWidth, clientHeight: height }) => {
        const width = clientWidth / columns;
        const { stage } = store.get();
        if (stage.width !== width || stage.height !== height) {
          store.setState((state) => ({ ...state, stage: { width, height } }));
        }
      }),
    [store, columns]
  );
}

/** Keeps the width the timeline lanes fill. */
export function useLanesMeasure(store: ClipEditorStore) {
  return useCallback(
    (element: HTMLElement | null) =>
      observeSize(element, ({ clientWidth: lanes }) => {
        if (lanes > 0 && store.get().lanes !== lanes) {
          store.setState((state) => ({ ...state, lanes }));
        }
      }),
    [store]
  );
}

/** The recessed well a clip plays in. `label` and `tools` float over its
 * corners; the picture stays centred below them. */
export function ClipStage({
  store,
  title,
  detail,
  tools,
  overlay,
  children,
}: {
  store: ClipEditorStore;
  title: string;
  detail: string;
  tools?: ReactNode;
  /** A card over the stage that doesn't scroll with the picture. */
  overlay?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className="clip-stage"
      aria-label="Clip stage"
      ref={useStageMeasure(store)}
    >
      <div className="clip-stage-view">{children}</div>
      <p className="clip-stage-chip" data-side="start">
        <b>{title}</b>
        <span>{detail}</span>
      </p>
      {tools !== undefined && (
        <div className="clip-stage-chip" data-side="end">
          {tools}
        </div>
      )}
      {overlay}
    </section>
  );
}

/** One or more frames on the clip canvas, in whole device pixels. */
export function ClipCanvas({
  layers,
  canvas,
  pictureSize,
  pictures,
  scale,
  label,
  children,
}: {
  layers: readonly ClipLayer[];
  canvas: { width: number; height: number };
  /** Lets a hidden frame show whole where it reaches past the canvas. */
  pictureSize?: number;
  pictures: ClipPictures;
  /** Device pixels for one picture pixel. CSS sets the size without it. */
  scale?: number;
  label: string;
  /** Marks placed over the picture. */
  children?: ReactNode;
}) {
  const dpr = usePixelRatio();
  const size =
    scale === undefined
      ? { aspectRatio: `${canvas.width} / ${canvas.height}` }
      : scaledSize(canvas, scale, dpr);
  const bleed = hiddenBleed(layers, canvas, pictureSize ?? 0);
  const width = canvas.width + bleed.left + bleed.right;
  const height = canvas.height + bleed.top + bleed.bottom;
  return (
    <div className="clip-canvas" style={size}>
      <canvas
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The picture is composed on this canvas.
        role="img"
        aria-label={label}
        width={width}
        height={height}
        style={{
          left: share(-bleed.left, canvas.width),
          top: share(-bleed.top, canvas.height),
          width: share(width, canvas.width),
          height: share(height, canvas.height),
        }}
        ref={(element) =>
          element === null
            ? undefined
            : paintClip(element, layers, pictures, bleed)
        }
      />
      {children}
    </div>
  );
}

/** A frame's picture inside a square box, enlarged in whole steps. */
export function FramePicture({
  frame,
  pictures,
  pictureSize,
  box = 96,
}: {
  frame: ClipFrame;
  pictures: ClipPictures;
  pictureSize: number;
  box?: number;
}) {
  const dpr = usePixelRatio();
  const scale = Math.max(1, Math.floor((box * dpr) / pictureSize));
  const side = Math.min(box, (pictureSize * scale) / dpr);
  return (
    <span className="clip-frame-picture" style={{ width: box, height: box }}>
      <img
        alt=""
        draggable={false}
        src={pictures[frame.picture]}
        style={{ width: side, height: side }}
      />
    </span>
  );
}

/** A note beside the picture, at half its height. */
export function StageNote({
  side,
  tone,
  title,
  detail,
}: {
  side: "before" | "after";
  tone: "onion" | "move" | "info";
  title: string;
  detail: string;
}) {
  return (
    <p className="clip-stage-note" data-side={side} data-tone={tone}>
      <b>{title}</b>
      <span>{detail}</span>
    </p>
  );
}
