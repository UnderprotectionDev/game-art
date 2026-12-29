import type {
  GodotTilesetDelivery,
  GodotTilesetView,
} from "@gameartcraft/contracts";
import { godotTilesetErrors } from "@gameartcraft/contracts";

import type { Delivery, DeliveryKind, DeliveryView } from "./delivery-kind";
import { count } from "./delivery-words";
import {
  CheckTilesetTile,
  FirstTilesetEvidence,
  TerrainRulesTile,
} from "./tileset-evidence";
import {
  LeftTilesetViewer,
  TilesetContentViewer,
  TilesetReceiptViewer,
} from "./tileset-views";
import { tilesetWords } from "./tileset-words";

/** An atlas and the TileSet that knows its tiles. */
export const tilesetKind: DeliveryKind = {
  resource: "TileSet",
  scene: "Your map",
  errors: godotTilesetErrors,
  words: tilesetWords,
  sceneName: (many) =>
    `${count(many, "scene")} ${many === 1 ? "names" : "name"} the TileSet`,
  unseen: () => ({
    name: "Cells you painted",
    cells: ["Not read", "Not read"],
    kind: "unseen",
    quiet: true,
  }),
  ContentViewer: TilesetContentViewer,
  LeftViewer: LeftTilesetViewer,
  ReceiptViewer: TilesetReceiptViewer,
  FirstEvidence: FirstTilesetEvidence,
  CheckTile: CheckTilesetTile,
  CheckedTile: TerrainRulesTile,
};

export const tilesetDelivery = ({
  tileset,
  tileSet,
  ...delivery
}: GodotTilesetDelivery): Delivery => ({
  ...delivery,
  content: tileset,
  resource: tileSet,
  facts: [],
});

function tilesetDisk(disk: GodotTilesetView["disk"]): DeliveryView["disk"] {
  if (disk.kind === "edited") {
    return { ...disk, resource: disk.tileSet };
  }
  return disk.kind === "open" ? { ...disk, resource: disk.tileSet } : disk;
}

export const tilesetDeliveryView = (view: GodotTilesetView): DeliveryView => ({
  ...view,
  content: view.tileset,
  resource: view.tileSet,
  disk: tilesetDisk(view.disk),
  deliveries: view.deliveries.map(tilesetDelivery),
});
