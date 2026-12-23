import { useEffect, useRef } from "react";
import type { RefObject } from "react";

import { travel } from "./choices";
import { loadImage } from "./images";

/** Keeps a map canvas in step with the walk. */
export function useMap(
  canvas: RefObject<HTMLCanvasElement | null>,
  paint: (context: CanvasRenderingContext2D, atlas: ImageBitmap) => void
) {
  const paintRef = useRef(paint);
  useEffect(() => {
    paintRef.current = paint;
  });
  useEffect(() => {
    let atlas: ImageBitmap | null = null;
    const draw = () => {
      const context = canvas.current?.getContext("2d");
      if (context && atlas) {
        paintRef.current(context, atlas);
      }
    };
    const load = async () => {
      atlas = await loadImage("atlas");
      draw();
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The frame stays empty.
    load().catch(() => null);
    const listening = travel.subscribe(draw);
    return () => {
      listening.unsubscribe();
    };
  }, [canvas]);
}
