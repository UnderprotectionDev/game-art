import type { ClipAsset, OpenedClip } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useEffect } from "react";
import type { ReactNode, RefObject } from "react";

import { pictureImage } from "../../../animations/canvas/clip-painter";
import { ClipCanvas } from "../../../animations/ui/clip-editor/clip-stage";
import {
  clipErrorMessage,
  useOpenedClip,
} from "../../../animations/ui/clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "../../../animations/ui/clip-editor/use-clip-document";
import { StageScene } from "./stage-scene";
import type { StageSurroundings } from "./stage-scene";
import { useClipPlayer } from "./use-clip-player";

interface ClipSurroundings extends StageSurroundings {
  tools: ReactNode;
  /** The stage, which hears Space while it is on screen. */
  surface: RefObject<HTMLElement | null>;
}

function PlayingClip({
  opened: { document, pictures },
  surface,
  ...surroundings
}: ClipSurroundings & { opened: OpenedClip }) {
  const { frames, canvas, root, plays } = document.base;
  const { label } = surroundings;
  const { frame, place, bar } = useClipPlayer({ frames, plays }, surface);
  const layers = frame === undefined ? [] : [{ frame }];
  // Decoded ahead, so the first round doesn't blink.
  useEffect(() => {
    for (const { picture } of frames) {
      pictureImage(pictures, picture);
    }
  }, [frames, pictures]);

  const drawn = (scale: number, name: string) => (
    <ClipCanvas
      layers={layers}
      canvas={canvas}
      pictures={pictures}
      scale={scale}
      label={name}
    />
  );
  return (
    <>
      <StageScene
        {...surroundings}
        sprite={{
          size: canvas,
          foot: root,
          renderPicture: (scale) => drawn(scale, `${label}, frame ${place}`),
          renderTrueSize: () => drawn(1, `${label} at 1:1`),
        }}
      />
      {bar}
    </>
  );
}

/** Plays the clip's active Revision. An unapproved edit stays in the editor. */
export function ClipStage({
  clips,
  projectId,
  asset,
  ...clip
}: ClipSurroundings & {
  clips: ClipsQueryUtils;
  projectId: string;
  asset: ClipAsset;
}) {
  const { data, error, isFetching, refetch } = useOpenedClip(clips, projectId, {
    kind: "asset",
    assetId: asset.assetId,
  });
  if (data !== undefined) {
    return (
      <PlayingClip
        key={data.document.base.revision?.revisionId}
        opened={data}
        {...clip}
      />
    );
  }
  const { label, tools } = clip;
  return (
    <>
      <StageScene
        label={label}
        tools={tools}
        tone={error === null ? "waiting" : "failed"}
      >
        {error === null ? (
          <output>Opening the clip…</output>
        ) : (
          <>
            <p role="alert">
              {clipErrorMessage(error, "This clip can’t be read.")}
            </p>
            <Button
              variant="secondary"
              size="compact"
              disabled={isFetching}
              focusableWhenDisabled
              onClick={() => {
                void refetch();
              }}
            >
              Retry
            </Button>
          </>
        )}
      </StageScene>
      <div className="character-player" />
    </>
  );
}
