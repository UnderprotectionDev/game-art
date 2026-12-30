import { godotUiKitErrors } from "@gameartcraft/contracts";
import type {
  GodotUiKitDelivery,
  GodotUiKitView,
  UiKitPiece,
} from "@gameartcraft/contracts";

import type {
  Delivery,
  DeliveryFile,
  DeliveryKind,
  DeliveryView,
  FileOnDisk,
  KitPicture,
  OtherPictures,
} from "./delivery-kind";
import { count } from "./delivery-words";
import { CheckKitTile, ManifestTile } from "./ui-kit-evidence";
import {
  KitContentViewer,
  KitReceiptViewer,
  LeftKitViewer,
} from "./ui-kit-views";
import { kitWords } from "./ui-kit-words";

/** The approved pictures of a UI kit and the manifest that names them. */
export const uiKitKind: DeliveryKind = {
  resource: "manifest",
  scene: "Your game",
  errors: godotUiKitErrors,
  words: kitWords,
  sceneName: (many) =>
    `${count(many, "scene")} ${many === 1 ? "names" : "name"} the manifest`,
  unseen: () => ({
    name: "Your game",
    cells: ["Not read", "Not read"],
    kind: "unseen",
    quiet: true,
  }),
  ContentViewer: KitContentViewer,
  LeftViewer: LeftKitViewer,
  ReceiptViewer: KitReceiptViewer,
  FirstEvidence: ManifestTile,
  CheckTile: CheckKitTile,
  CheckedTile: ManifestTile,
};

/** Pictures the manifest lists and a delivery doesn't write. */
function others(
  many: number,
  unchanged: boolean | undefined
): OtherPictures | undefined {
  return many === 0
    ? undefined
    : {
        name: `${count(many, "other")} in the manifest`,
        count: many,
        unchanged,
      };
}

/** `unchanged` tells whether these pictures are as they were delivered. */
export function uiKitDelivery(
  { name, pieces, pictures, files, ...delivery }: GodotUiKitDelivery,
  unchanged?: (pieces: readonly UiKitPiece[]) => boolean
): Delivery {
  const resource = files.find(({ piece }) => piece === null);
  const [first, ...more] = files.filter(({ piece }) => piece !== null);
  if (resource === undefined || first === undefined) {
    throw new Error("A UI kit delivery writes a picture and its manifest");
  }
  const written: readonly [DeliveryFile, ...DeliveryFile[]] = [first, ...more];
  const rest = pictures
    .map(({ piece }) => piece)
    .filter((piece) => !pieces.includes(piece));
  return {
    ...delivery,
    content: { kit: name, renews: pieces, pictures },
    pictures: written,
    resource,
    others: others(rest.length, unchanged?.(rest)),
    check: null,
    facts: [],
  };
}

function uiKitDisk({
  disk,
  pieces,
  manifest,
}: GodotUiKitView): DeliveryView["disk"] {
  if (disk.kind === "open") {
    return {
      ...disk,
      files: new Map(disk.files.map(({ name, now }) => [name, now])),
    };
  }
  if (disk.kind !== "edited") {
    return disk;
  }
  return {
    ...disk,
    files: new Map(
      [...pieces, manifest].flatMap(
        ({ name, onDisk }): [string, FileOnDisk][] =>
          onDisk === null ? [] : [[name, onDisk]]
      )
    ),
  };
}

/** What a delivery of these pieces writes, over what is on the disk. */
export function uiKitView(
  view: GodotUiKitView,
  asked: readonly UiKitPiece[]
): DeliveryView {
  const { pieces, manifest, target, folder } = view;
  const written = pieces.filter(({ piece }) => asked.includes(piece));
  const unchanged = (some: readonly UiKitPiece[]) =>
    pieces.every(
      ({ piece, onDisk }) => !some.includes(piece) || onDisk === "same"
    );
  const rest = pieces.flatMap(({ piece, delivered }) =>
    delivered === null || asked.includes(piece) ? [] : [piece]
  );
  return {
    target: { ...target, resFolder: folder.resPath },
    scenes: { names: [], complete: true },
    pictures: written,
    resource: manifest,
    others: others(rest.length, unchanged(rest)),
    content: {
      kit: view.name,
      renews: asked,
      pictures: pieces.flatMap<KitPicture>(
        ({ piece, resPath, approved, delivered }) => {
          if (!asked.includes(piece)) {
            return delivered === null ? [] : [delivered];
          }
          return approved === null
            ? []
            : [{ ...approved, piece, resPath, deliveryId: null }];
        }
      ),
    },
    disk: uiKitDisk(view),
    deliveries: view.deliveries.map((delivery) =>
      uiKitDelivery(delivery, unchanged)
    ),
  };
}
