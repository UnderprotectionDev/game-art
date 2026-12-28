import type { ClipTrack } from "@gameartcraft/contracts";

import {
  scaledSize,
  usePixelRatio,
} from "../../../image-viewer/ui/preview-scale";
import { paintLoopOutline } from "../../canvas/loop-outline";
import { measuredLoop } from "../../store/loop-words";
import type { LoopSide } from "./loop-stage";

/** The last frame's outline over the first frame's shape. */
export function LoopOutline({
  side: { track, pictures, name },
  size,
}: {
  side: LoopSide;
  /** CSS px of the longer edge. */
  size: number;
}) {
  const dpr = usePixelRatio();
  const loop = measuredLoop(track);
  if (loop === null) {
    return null;
  }
  const { canvas } = track;
  const longest = Math.max(canvas.width, canvas.height);
  const scale = Math.max(1, Math.ceil((size * dpr) / longest));
  return (
    <canvas
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The outlines are drawn on this canvas.
      role="img"
      aria-label={`${name}: outline of F${loop.last} over F${loop.first}`}
      className="loop-outline"
      width={canvas.width * scale}
      height={canvas.height * scale}
      style={scaledSize(canvas, (size / longest) * dpr, dpr)}
      ref={(element) =>
        element === null
          ? undefined
          : paintLoopOutline(element, track, pictures, scale)
      }
    />
  );
}

export function OutlineLegend({ track }: { track: ClipTrack }) {
  const loop = measuredLoop(track);
  return loop === null ? null : (
    <p className="loop-legend">
      <span data-ghost="last">F{loop.last} last</span>
      <span data-ghost="first">F{loop.first} first</span>
    </p>
  );
}
