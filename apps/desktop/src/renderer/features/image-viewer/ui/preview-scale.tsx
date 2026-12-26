import { useCallback, useLayoutEffect, useRef, useState } from "react";

import { observeDevicePixelRatio } from "../canvas/grid-canvas";
import { ImageViewer } from "./image-viewer";

interface Size {
  width: number;
  height: number;
}

export type PreviewZoom = "fit" | number;
export const pixelZooms = [1, 4, 8, 12] as const;
const emptyBox = { width: 0, height: 0 };
/** Largest pixel art Target Size. Such an image scrolls before it shrinks. */
const maxTargetEdge = 128;

export function fitScale(box: Size, image: Size, dpr: number, hd = false) {
  if (box.width <= 0 || box.height <= 0) {
    return 1;
  }
  const raw =
    Math.min(box.width / image.width, box.height / image.height) * dpr;
  const target = Math.max(image.width, image.height) <= maxTargetEdge;
  return !hd && (raw >= 1 || target)
    ? Math.max(1, Math.floor(raw))
    : Math.max(1, Math.floor(raw * 100)) / 100;
}

/** Comparison sources may shrink below 1:1, even for small pixel art. */
export function fitSourceScale(box: Size, image: Size, dpr: number) {
  const scale = fitScale(box, image, dpr);
  if (box.width <= 0 || box.height <= 0) {
    return scale;
  }
  return Math.min(
    scale,
    (box.width * dpr) / image.width,
    (box.height * dpr) / image.height
  );
}

export function scaleLabel(scale: number, hd = false) {
  return !hd && Number.isInteger(scale)
    ? `${scale}×`
    : `${Math.round(scale * 100)}%`;
}

export function previewZoomLabel(zoom: PreviewZoom, fit?: number, hd = false) {
  if (zoom !== "fit") {
    return scaleLabel(zoom, hd);
  }
  return fit === undefined ? "Fit" : `Fit ${scaleLabel(fit, hd)}`;
}

export function usePixelRatio() {
  const [dpr, setDpr] = useState(window.devicePixelRatio || 1);
  useLayoutEffect(() => observeDevicePixelRatio(setDpr), []);
  return dpr;
}

function pixels(value: string) {
  return Number(value.replace(/px$/u, "")) || 0;
}

function contentBox(element: HTMLElement): Size {
  const { paddingLeft, paddingRight, paddingTop, paddingBottom } =
    getComputedStyle(element);
  return {
    width: element.clientWidth - pixels(paddingLeft) - pixels(paddingRight),
    height: element.clientHeight - pixels(paddingTop) - pixels(paddingBottom),
  };
}

export function usePreviewBox() {
  const dpr = usePixelRatio();
  const [box, setBox] = useState<Size>(emptyBox);
  const wells = useRef(new Map<HTMLElement, Size>());
  const observer = useRef<ResizeObserver | undefined>(undefined);
  const publish = useCallback(() => {
    let width = Infinity;
    let height = Infinity;
    for (const size of wells.current.values()) {
      if (size.width > 0 && size.height > 0) {
        width = Math.min(width, size.width);
        height = Math.min(height, size.height);
      }
    }
    if (Number.isFinite(width) && Number.isFinite(height)) {
      setBox((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height }
      );
    }
  }, []);
  const attach = useCallback(
    (element: HTMLElement | null): (() => void) | undefined => {
      if (element === null) {
        return undefined;
      }
      wells.current.set(element, contentBox(element));
      publish();
      if (
        observer.current === undefined &&
        typeof ResizeObserver !== "undefined"
      ) {
        observer.current = new ResizeObserver((entries) => {
          for (const { target, contentRect } of entries) {
            if (target instanceof HTMLElement && wells.current.has(target)) {
              wells.current.set(target, contentRect);
            }
          }
          publish();
        });
      }
      observer.current?.observe(element);
      return () => {
        observer.current?.unobserve(element);
        wells.current.delete(element);
        if (wells.current.size === 0) {
          observer.current?.disconnect();
          observer.current = undefined;
        }
        publish();
      };
    },
    [publish]
  );
  return { attach, box, dpr };
}

export function scaledSize(
  { width, height }: Size,
  scale: number,
  dpr: number
) {
  return { width: (width * scale) / dpr, height: (height * scale) / dpr };
}

export function ScaledImage({
  src,
  alt,
  size,
  scale,
  dpr,
  hd = false,
  className,
}: {
  src: string;
  alt: string;
  size: Size;
  scale: number;
  dpr: number;
  hd?: boolean;
  className?: string;
}) {
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      style={{
        ...scaledSize(size, scale, dpr),
        maxWidth: "none",
        flex: "none",
        imageRendering: !hd && scale >= 1 ? "pixelated" : "auto",
      }}
    />
  );
}

export function ActualPreview({
  src,
  width,
  height,
  scale = 1,
}: Size & { src: string; scale?: number }) {
  const dpr = usePixelRatio();
  const label = `Prepared preview at ${scale}:1`;
  const size = { width, height };
  return scale === 1 ? (
    <div style={{ ...scaledSize(size, scale, dpr), flex: "none" }}>
      <ImageViewer
        canvasOnly
        fixedZoom
        initialZoom={1}
        src={src}
        identity={src}
        label={label}
        canvasLabel={label}
        {...size}
      />
    </div>
  ) : (
    <ScaledImage src={src} alt={label} size={size} scale={scale} dpr={dpr} />
  );
}

export function ActualSizes({
  src,
  size,
  className,
}: {
  src: string;
  size: Size;
  className: string;
}) {
  const scales = Math.max(size.width, size.height) <= 48 ? [1, 2] : [1];
  return (
    <aside className={className} aria-label="Actual size">
      {scales.map((scale) => (
        <figure key={scale}>
          <ActualPreview src={src} {...size} scale={scale} />
          <figcaption>{scale === 1 ? "1:1" : `${scale}×`}</figcaption>
        </figure>
      ))}
    </aside>
  );
}
