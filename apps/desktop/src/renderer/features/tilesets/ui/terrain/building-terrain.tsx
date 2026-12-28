import type { TilesetsWorkspaceProps } from "../tilesets-workspace";
import type { TerrainPlan } from "./terrain-models";

export interface BuildingTerrainProps {
  orpc: TilesetsWorkspaceProps["orpc"];
  projectId: string;
  plan: TerrainPlan;
  /** Back to the form with the same draft. Nothing was saved. */
  onStop: () => void;
  /** The saved atlas; its id is also the id of the new terrain. */
  onBuilt: (terrainId: string) => void;
}

/** Draws the 32 tiles one by one, then saves the atlas. */
export function BuildingTerrain({ plan }: BuildingTerrainProps) {
  return <output className="tilesets-waiting">Building {plan.name}…</output>;
}
