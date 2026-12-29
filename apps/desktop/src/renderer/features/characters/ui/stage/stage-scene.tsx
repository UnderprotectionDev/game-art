import type { CSSProperties, ReactNode } from "react";

import {
  scaledSize,
  usePreviewBox,
} from "../../../image-viewer/ui/preview-scale";
import { stageGround, stageScale } from "../../store/stage-fit";
import type { Size } from "../../store/stage-fit";

/** The largest side, in CSS px, the 1:1 card has room for. */
const trueSizeLimit = 128;

/** What every kind of subject passes on to the scene around it. */
export interface StageSurroundings {
  label: string;
  /** Bottom left. */
  aside?: ReactNode;
}

export interface StageSprite {
  size: Size;
  /** The point of the picture that stands on the middle of the ground. */
  foot: { x: number; y: number };
  /** Draws the picture at `scale` device pixels for one picture pixel. */
  renderPicture: (scale: number, dpr: number) => ReactNode;
  /** The same picture for the 1:1 card. */
  renderTrueSize: (dpr: number) => ReactNode;
}

interface SceneStyle extends CSSProperties {
  "--stage-ground": string;
}

function TrueSize({ sprite, dpr }: { sprite: StageSprite; dpr: number }) {
  const { width, height } = scaledSize(sprite.size, 1, dpr);
  return Math.max(width, height) > trueSizeLimit ? null : (
    <figure className="character-stage-true-size" aria-hidden="true">
      {sprite.renderTrueSize(dpr)}
      <figcaption>1:1</figcaption>
    </figure>
  );
}

export function StageScene({
  label,
  aside,
  tone = "ready",
  tools,
  sprite,
  children,
}: StageSurroundings & {
  tone?: "ready" | "waiting" | "failed";
  /** Top right. */
  tools?: ReactNode;
  sprite?: StageSprite;
  /** What to say while there is no sprite. */
  children?: ReactNode;
}) {
  const { attach, box, dpr } = usePreviewBox();
  const whole = (px: number) => Math.round(px * dpr) / dpr;
  const ground = whole(stageGround(box));
  const style: SceneStyle = { "--stage-ground": `${ground}px` };
  let standing: ReactNode;
  if (sprite !== undefined) {
    const { size, foot } = sprite;
    const scale = stageScale(box, { width: size.width, height: foot.y }, dpr);
    const shown = scaledSize(size, scale, dpr);
    const { width: left, height: above } = scaledSize(
      { width: foot.x, height: foot.y },
      scale,
      dpr
    );
    standing = (
      <>
        <span
          className="character-stage-shadow"
          style={{ width: shown.width * 0.4 }}
        />
        <div
          className="character-stage-sprite"
          style={{
            left: whole(box.width / 2 - left),
            bottom: ground - (shown.height - above),
          }}
        >
          {sprite.renderPicture(scale, dpr)}
        </div>
      </>
    );
  }
  return (
    <div className="character-stage-scene" ref={attach} style={style}>
      {standing}
      {children !== undefined && (
        <div className="character-stage-message">{children}</div>
      )}
      <div className="character-stage-top">
        <p className="character-stage-label" data-tone={tone}>
          <span>{label}</span>
        </p>
        {tools}
      </div>
      {aside !== undefined && (
        <div className="character-stage-aside">{aside}</div>
      )}
      {sprite !== undefined && <TrueSize sprite={sprite} dpr={dpr} />}
    </div>
  );
}
