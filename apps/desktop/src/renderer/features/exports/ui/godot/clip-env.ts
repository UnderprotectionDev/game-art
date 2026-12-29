import type { GodotClipView } from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";

import { spriteSheetQuery } from "../../../animations/ui/clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "../../../animations/ui/clip-editor/use-clip-document";

/** What only the delivery of a clip has. */
interface ClipEnv {
  clips: ClipsQueryUtils;
  projectId: string;
  view: GodotClipView;
  /** "Warden" */
  character: string;
  /** Delivers with the clip's own durations, or the ones from Godot. */
  deliver: (timing: "clip" | "godot") => void;
}

const Env = createContext<ClipEnv | null>(null);
export const ClipProvider = Env.Provider;

export function useClip() {
  const env = useContext(Env);
  if (env === null) {
    throw new Error("Clip parts must render inside a clip delivery");
  }
  return env;
}

/** The sprite sheet of any delivered Revision. */
export function useSheetPicture(revisionId: string) {
  const { clips, projectId, view } = useClip();
  return useQuery(
    spriteSheetQuery(clips, { projectId, assetId: view.assetId, revisionId })
  );
}
