import { useState } from "react";

import {
  ScaledImage,
  scaledSize,
} from "../../../image-viewer/ui/preview-scale";
import { StageScene } from "./stage-scene";
import type { StageSurroundings } from "./stage-scene";
import { standingRow } from "./standing-row";

export interface ImageSubject {
  kind: "image";
  png: string | undefined;
  width: number;
  height: number;
  failed?: boolean;
}

export function ImageStage({
  subject: { png, failed = false, width, height },
  ...surroundings
}: StageSurroundings & { subject: ImageSubject }) {
  // The picture stays hidden until its feet are found, so it never drops.
  const [feet, setFeet] = useState<number>();
  const [broken, setBroken] = useState(false);
  const { label } = surroundings;
  if (failed || broken) {
    return (
      <StageScene {...surroundings} tone="failed">
        <p role="alert">This picture can’t be read.</p>
      </StageScene>
    );
  }
  if (png === undefined) {
    return (
      <StageScene {...surroundings} tone="waiting">
        <output>Opening the picture…</output>
      </StageScene>
    );
  }
  const size = { width, height };
  return (
    <StageScene
      {...surroundings}
      sprite={{
        size,
        foot: { x: width / 2, y: feet ?? height },
        renderPicture: (scale, dpr) => (
          <img
            alt={label}
            draggable={false}
            src={png}
            style={{
              ...scaledSize(size, scale, dpr),
              imageRendering: scale >= 1 ? "pixelated" : "auto",
              visibility: feet === undefined ? "hidden" : undefined,
            }}
            onLoad={({ currentTarget }) => {
              setFeet(standingRow(currentTarget) || height);
            }}
            onError={() => {
              setBroken(true);
            }}
          />
        ),
        renderTrueSize: (dpr) => (
          <ScaledImage src={png} alt="" size={size} scale={1} dpr={dpr} />
        ),
      }}
    />
  );
}
