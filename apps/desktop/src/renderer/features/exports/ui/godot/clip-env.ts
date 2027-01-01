import type { GodotClipContent, GodotClipView } from "@gameartcraft/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";

import { spriteSheetQuery } from "../../../animations/ui/clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "../../../animations/ui/clip-editor/use-clip-document";
import { layOut } from "./lay-out-sheet";

/** What only the delivery of a clip has. */
interface ClipEnv {
  view: GodotClipView;
  /** "Warden" */
  character: string;
  effect: boolean;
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

/** Where the sprite sheets of the delivered clips are read. */
interface SheetsEnv {
  clips: ClipsQueryUtils;
  projectId: string;
  /** Of a clip that doesn't name its own. */
  assetId?: string;
}

const Sheets = createContext<SheetsEnv | null>(null);
export const SheetsProvider = Sheets.Provider;

/** A clip that is on screen. A direction names its Asset. */
export type ShownClip = GodotClipContent & { assetId?: string };

/** The cells of `clip`, side by side as it plays them. */
export function useSheetPicture(clip: ShownClip) {
  const env = useContext(Sheets);
  const queries = useQueryClient();
  const assetId = clip.assetId ?? env?.assetId;
  if (env === null || assetId === undefined) {
    throw new Error("Clip parts must render inside a clip delivery");
  }
  const { clips, projectId } = env;
  const { revisionId } = clip.revision;
  const sheet = spriteSheetQuery(clips, { projectId, assetId, revisionId });
  const { cell, pivot, frames } = clip;
  return useQuery({
    queryKey: [
      ...sheet.queryKey,
      { cell, pivot, frames: frames.map(({ id }) => id) },
    ],
    queryFn: async () => await layOut(await queries.query(sheet), clip),
    networkMode: "always",
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
}
