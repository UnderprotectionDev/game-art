import { useCreateStore } from "@tanstack/react-store";

import type { Spot, TerrainJoin } from "./terrain-joins";
import { firstSeed } from "./terrain-layout";
import type { GroundShape } from "./terrain-layout";

/** What the user looks at in one opened terrain. */
interface TerrainState {
  /** The sample ground, also while the board of joins covers it. */
  shape: GroundShape;
  seed: number;
  showsJoins: boolean;
  /** The tile the user picked, in the result it was picked in. `null` after
   * the user let go of it. */
  picked?: { resultId: string; tile: number | null };
  spot?: Spot;
  join?: Pick<TerrainJoin, "direction" | "first" | "second">;
  /** Missing until the user changes the zoom. */
  scale?: number;
}

const initial: TerrainState = {
  shape: "path",
  seed: firstSeed,
  showsJoins: false,
};

/** One store for as long as the terrain stays open. */
export function useTerrainStore() {
  return useCreateStore(initial, ({ setState }) => ({
    show: (view: GroundShape | "joins") => {
      setState((state) =>
        view === "joins"
          ? { ...state, showsJoins: true }
          : {
              ...state,
              showsJoins: false,
              shape: view,
              spot: view === state.shape ? state.spot : undefined,
            }
      );
    },
    setSeed: (seed: number) => {
      setState((state) => ({ ...state, seed, spot: undefined }));
    },
    pick: (resultId: string, tile: number | null, spot?: Spot) => {
      setState((state) => ({ ...state, picked: { resultId, tile }, spot }));
    },
    pickJoin: (join: TerrainState["join"]) => {
      setState((state) => ({ ...state, join }));
    },
    showSpot: (
      resultId: string,
      tile: number,
      ground: { shape: GroundShape; seed: number; spot: Spot }
    ) => {
      setState((state) => ({
        ...state,
        ...ground,
        showsJoins: false,
        picked: { resultId, tile },
      }));
    },
    zoom: (scale: number) => {
      setState((state) => ({ ...state, scale }));
    },
  }));
}

export type TerrainStore = ReturnType<typeof useTerrainStore>;
