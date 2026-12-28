import { useCreateStore } from "@tanstack/react-store";

import type { Spot, TerrainJoin } from "./terrain-joins";
import { firstSeed } from "./terrain-layout";
import type { GroundShape } from "./terrain-layout";

export const compareViews = [
  ["before", "Before"],
  ["after", "After"],
  ["split", "Split"],
] as const;

type CompareView = (typeof compareViews)[number][0];

/** What the user looks at in one opened terrain. */
interface TerrainState {
  /** The sample ground, also while the board of joins covers it. */
  shape: GroundShape;
  seed: number;
  showsJoins: boolean;
  /** Terrain tile numbers retain their meaning across rebuilds. */
  picked?: number | null;
  compareView: CompareView;
  spot?: Spot;
  join?: Pick<TerrainJoin, "direction" | "first" | "second">;
  /** Missing until the user changes the zoom. */
  scale?: number;
}

const initial: TerrainState = {
  shape: "path",
  seed: firstSeed,
  showsJoins: false,
  compareView: "split",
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
    pick: (tile: number | null, spot?: Spot) => {
      setState((state) => ({ ...state, picked: tile, spot }));
    },
    setCompareView: (compareView: CompareView) => {
      setState((state) => ({ ...state, compareView }));
    },
    pickJoin: (join: TerrainState["join"]) => {
      setState((state) => ({ ...state, join }));
    },
    showSpot: (
      tile: number,
      ground: { shape: GroundShape; seed: number; spot: Spot }
    ) => {
      setState((state) => ({
        ...state,
        ...ground,
        showsJoins: false,
        picked: tile,
      }));
    },
    zoom: (scale: number) => {
      setState((state) => ({ ...state, scale }));
    },
  }));
}

export type TerrainStore = ReturnType<typeof useTerrainStore>;
