import type { ClipTrack } from "@gameartcraft/contracts";
import type { RefObject } from "react";

import { PlayerBar } from "./player-bar";
import { usePreviewPlayer, usePreviewStep } from "./use-preview-player";

/** Plays one track. */
export function useClipPlayer(
  { frames, plays }: Pick<ClipTrack, "frames" | "plays">,
  surface: RefObject<HTMLElement | null>
) {
  const player = usePreviewPlayer({
    clips: [frames],
    loops: plays === "loop",
    surface,
  });
  const place = usePreviewStep(player);
  return {
    frame: player.lead?.playing[place - 1],
    place,
    bar: <PlayerBar player={player} />,
  };
}
