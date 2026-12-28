import type {
  TilesetEditing,
  TilesetsWorkspaceProps,
} from "../tilesets-workspace";
import type { TerrainEntry } from "./terrain-models";

export interface OpenedTerrainProps {
  orpc: TilesetsWorkspaceProps["orpc"];
  projectId: string;
  entry: TerrainEntry;
  /** Every saved terrain, this one included. */
  terrains: readonly TerrainEntry[];
  active: boolean;
  changeSetAside: TilesetsWorkspaceProps["changeSetAside"];
  /** Back to the list and the form. */
  onClose: () => void;
  onEdit: (editing: TilesetEditing) => void;
}

/** A saved terrain at full width: its ground, joins, sources and checks. */
export function OpenedTerrain({ entry }: OpenedTerrainProps) {
  return <output className="tilesets-waiting">{entry.name}</output>;
}
