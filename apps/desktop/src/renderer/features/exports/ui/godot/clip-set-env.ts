import type { Facing, GodotClipSetView } from "@gameartcraft/contracts";
import { createContext, useContext } from "react";

/** What only the delivery of a direction set has. */
interface ClipSetEnv {
  view: GodotClipSetView;
  /** The same delivery with the timing from Godot, once it is read. Undefined
   * when no picked direction was retimed there. */
  kept?: GodotClipSetView;
  /** The view of the picked directions is still being read. */
  waiting: boolean;
  pick: (facings: readonly Facing[]) => void;
  /** Delivers with the clips' own durations, or the ones from Godot. */
  deliver: (timing: "clip" | "godot") => void;
}

const Env = createContext<ClipSetEnv | null>(null);
export const ClipSetProvider = Env.Provider;

export function useClipSet() {
  const env = useContext(Env);
  if (env === null) {
    throw new Error("Direction parts must render inside a set delivery");
  }
  return env;
}
