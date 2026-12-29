import type { ClipAsset, OpenedClip } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useEffect, useState } from "react";
import type { ReactNode, RefObject } from "react";

import { acceptsShortcuts, clipShortcuts } from "../../../../shortcuts";
import { pictureImage } from "../../../animations/canvas/clip-painter";
import type { ClipClock } from "../../../animations/store/clip-clock-store";
import { keepsSpace } from "../../../animations/ui/clip-editor/clip-keys";
import { ClipCanvas } from "../../../animations/ui/clip-editor/clip-stage";
import { useClipClock } from "../../../animations/ui/clip-editor/use-clip-clock";
import {
  clipErrorMessage,
  useOpenedClip,
} from "../../../animations/ui/clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "../../../animations/ui/clip-editor/use-clip-document";
import { sheetTransport } from "../../../animations/ui/sprite-sheet/sheet-env";
import { ownSpeed, previewTimeline, retimed } from "../../store/preview-speed";
import type { PreviewSpeed } from "../../store/preview-speed";
import { PlayerBar } from "./player-bar";
import { StageScene } from "./stage-scene";
import type { StageSurroundings } from "./stage-scene";

interface ClipSurroundings extends StageSurroundings {
  tools: ReactNode;
  /** The stage, which hears Space while it is on screen. */
  surface: RefObject<HTMLElement | null>;
}

function openingClock(): ClipClock {
  const still =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  return { playing: !still, ms: 0 };
}

/** A focused control keeps its own Space. */
const ownsSpace = (event: KeyboardEvent) =>
  keepsSpace(event) ||
  (event.target instanceof Element &&
    event.target.closest('[role="switch"]') !== null);

function PlayingClip({
  opened: { document, pictures },
  surface,
  ...surroundings
}: ClipSurroundings & { opened: OpenedClip }) {
  const { frames, canvas, root, plays } = document.base;
  const { label } = surroundings;
  const [picked, setPicked] = useState<PreviewSpeed>();
  const [loop, setLoop] = useState(plays === "loop");
  const clock = useCreateStore<ClipClock>(openingClock());
  const timeline = previewTimeline(frames, picked);
  const { step, toggle } = sheetTransport(clock, timeline);
  const playing = useSelector(clock, (state) => state.playing);
  const place = useSelector(clock, ({ ms }) =>
    timeline.placeOf(timeline.frameAt(ms)?.id ?? 0)
  );
  const frame = timeline.playing[place - 1];
  const layers = frame === undefined ? [] : [{ frame }];

  useClipClock(clock, { lengthMs: timeline.lengthMs, loops: loop });
  useHotkeys(
    [
      {
        hotkey: clipShortcuts.play,
        callback: (event) => {
          if (!ownsSpace(event)) {
            event.preventDefault();
            toggle();
          }
        },
        options: { preventDefault: false },
      },
    ],
    {
      enabled: () => acceptsShortcuts(surface.current),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      conflictBehavior: "allow",
    }
  );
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
      <PlayerBar
        playing={playing}
        onToggle={toggle}
        onStep={(by) => {
          step(by);
        }}
        place={place}
        count={timeline.playing.length}
        speed={picked ?? ownSpeed(frames)}
        onSpeed={(speed) => {
          const next = previewTimeline(frames, speed);
          clock.setState((state) => retimed(state, timeline, next));
          setPicked(speed);
        }}
        loop={loop}
        onLoop={setLoop}
      />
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
  const { label, aside, tools } = clip;
  return (
    <>
      <StageScene
        label={label}
        aside={aside}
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
