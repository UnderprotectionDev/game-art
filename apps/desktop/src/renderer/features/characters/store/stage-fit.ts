import { fitScale } from "../../image-viewer/ui/preview-scale";

export interface Size {
  width: number;
  height: number;
}

/** The painted scene, and how far its grass line lies above its lower edge. */
const scene = { width: 792, height: 818, ground: 161 };
/** Kept free on each side for the cards in the lower corners. */
const cornerWidth = 142;
/** Kept free above the head for the label and the background choice. */
const topHeight = 64;

/** Height of the ground line while the scene covers the stage from below. */
export function stageGround({ width, height }: Size) {
  return Math.max(width / scene.width, height / scene.height) * scene.ground;
}

/** Device pixels for one picture pixel. `standing` is the picture's width and
 * its height above the feet. */
export function stageScale(stage: Size, standing: Size, dpr: number) {
  return fitScale(
    {
      width: Math.min(stage.width * 0.6, stage.width - 2 * cornerWidth),
      height: stage.height - stageGround(stage) - topHeight,
    },
    { width: standing.width, height: Math.max(1, standing.height) },
    dpr
  );
}
