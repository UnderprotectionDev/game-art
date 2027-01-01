import type { ClipTarget } from "@gameartcraft/contracts";
import { useSelector } from "@tanstack/react-store";

import { ClipCanvas } from "../../../animations/ui/clip-editor/clip-stage";
import { useOpenedClip } from "../../../animations/ui/clip-editor/use-clip-document";
import {
  fitSourceScale,
  usePixelRatio,
} from "../../../image-viewer/ui/preview-scale";
import type { ClipStep } from "./clip-tiles";
import { shownTrack } from "./clips-data";
import type { ClipReading, ClipsPlace } from "./clips-data";
import type { ClipsPlayer, PlayingClip } from "./clips-player";

/** A direction's clip on the shared clock. */
function PlayingPicture({
  clip: { opened, timeline },
  player,
  box,
  label,
}: {
  clip: PlayingClip;
  player: ClipsPlayer;
  box: number;
  label: string;
}) {
  const dpr = usePixelRatio();
  const { canvas } = shownTrack(opened);
  const id = useSelector(player.clock, ({ ms }) => timeline.frameAt(ms)?.id);
  const frame = timeline.playing.find((item) => item.id === id);
  return (
    <ClipCanvas
      layers={frame === undefined ? [] : [{ frame }]}
      canvas={canvas}
      pictures={opened.pictures}
      scale={fitSourceScale({ width: box, height: box }, canvas, dpr)}
      label={label}
    />
  );
}

/** What a direction plays, or why it shows nothing. */
export function ClipTilePicture({
  reading,
  clip,
  player,
  box,
  label,
  empty,
}: {
  reading: ClipReading | undefined;
  clip: PlayingClip | undefined;
  player: ClipsPlayer;
  box: number;
  label: string;
  empty?: string;
}) {
  if (clip !== undefined) {
    return (
      <PlayingPicture clip={clip} player={player} box={box} label={label} />
    );
  }
  if (reading?.state === "failed") {
    return <span className="views-picture-missing">Can’t read the clip</span>;
  }
  return reading?.state === "loading" || empty === undefined ? null : (
    <span className="views-tile-empty">{empty}</span>
  );
}

interface StillPlace {
  core: Pick<ClipsPlace["core"], "clips">;
  projectId: string;
}

/** One still frame of a clip. */
export function ClipStill({
  place: { core, projectId },
  target,
  frame,
  box,
}: {
  place: StillPlace;
  target: ClipTarget;
  frame: number;
  box: number;
}) {
  const dpr = usePixelRatio();
  const { data, isError } = useOpenedClip(core.clips, projectId, target);
  const base = data?.document.base;
  const shown = base?.frames.filter(({ hidden }) => !hidden)[frame - 1];
  if (data === undefined || base === undefined || shown === undefined) {
    return isError ? (
      <span className="views-picture-missing">No picture</span>
    ) : null;
  }
  return (
    <ClipCanvas
      layers={[{ frame: shown }]}
      canvas={base.canvas}
      pictures={data.pictures}
      scale={fitSourceScale({ width: box, height: box }, base.canvas, dpr)}
      label=""
    />
  );
}

/** The still frame a request sends for its step. */
export function StepPicture({
  place,
  step: { approved, frame },
  box,
}: {
  place: StillPlace;
  step: ClipStep;
  box: number;
}) {
  return (
    <ClipStill
      place={place}
      target={{ kind: "asset", assetId: approved.assetId }}
      frame={frame}
      box={box}
    />
  );
}
