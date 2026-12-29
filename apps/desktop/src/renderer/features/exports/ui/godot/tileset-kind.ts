import type {
  GodotTilesetDelivery,
  GodotTilesetView,
} from "@gameartcraft/contracts";
import { godotTilesetErrors } from "@gameartcraft/contracts";

import type { Delivery, DeliveryKind, DeliveryView } from "./delivery-kind";
import { byName, count } from "./delivery-words";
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
  picture,
  tileSet,
  ...delivery
}: GodotTilesetDelivery): Delivery => ({
  ...delivery,
  content: tileset,
  pictures: [picture],
  resource: tileSet,
  facts: [],
});

function tilesetDisk({
  disk,
  picture,
  tileSet,
}: GodotTilesetView): DeliveryView["disk"] {
  if (disk.kind === "edited") {
    return {
      ...disk,
      files: byName([picture, disk.picture], [tileSet, disk.tileSet]),
    };
  }
  return disk.kind === "open"
    ? {
        ...disk,
        files: byName([picture, disk.picture], [tileSet, disk.tileSet]),
      }
    : disk;
}

export const tilesetDeliveryView = (view: GodotTilesetView): DeliveryView => ({
  ...view,
  content: view.tileset,
  pictures: [view.picture],
  resource: view.tileSet,
  disk: tilesetDisk(view),
  deliveries: view.deliveries.map(tilesetDelivery),
});
