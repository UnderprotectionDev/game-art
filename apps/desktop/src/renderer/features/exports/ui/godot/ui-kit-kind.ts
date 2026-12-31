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
  KitContent,
  KitPicture,
  OtherPictures,
} from "./delivery-kind";
import { count, isTheme } from "./delivery-words";
import { CheckKitTile, ManifestTile } from "./ui-kit-evidence";
import {
  KitContentViewer,
  KitReceiptViewer,
  LeftKitViewer,
} from "./ui-kit-views";
import { kitWords } from "./ui-kit-words";

/** The approved pictures of a UI kit, the Theme that draws them and the manifest
 * that names them. */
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

/** What the kit has on the disk and a delivery doesn't write. */
function others(
  many: number,
  theme: boolean,
  unchanged: boolean | undefined
): OtherPictures | undefined {
  const names = [
    ...(many === 0 ? [] : [count(many, "other picture")]),
    ...(theme ? ["the Theme"] : []),
  ];
  return names.length === 0
    ? undefined
    : {
        name: names.join(" and ").replace(/^t/u, "T"),
        count: many + (theme ? 1 : 0),
        unchanged,
      };
}

const onlyFile = (
  files: readonly { piece?: UiKitPiece | null; before: string }[],
  theme: boolean
): KitContent["only"] => {
  if (files.some(({ piece, before }) => piece !== null && before !== "same")) {
    return null;
  }
  return theme ? "Theme" : "Manifest";
};

/** `unchanged` tells whether these pictures, and the Theme if asked, are as they
 * were delivered. */
export function uiKitDelivery(
  { name, pieces, pictures, files, ...delivery }: GodotUiKitDelivery,
  unchanged?: (pieces: readonly UiKitPiece[], theme: boolean) => boolean
): Delivery {
  const resource = files.find((file) => file.piece === null && !isTheme(file));
  const [first, ...more] = files.filter((file) => file !== resource);
  if (resource === undefined || first === undefined) {
    throw new Error("A UI kit delivery writes a picture and its manifest");
  }
  const written: readonly [DeliveryFile, ...DeliveryFile[]] = [first, ...more];
  const rest = pictures
    .map(({ piece }) => piece)
    .filter((piece) => !pieces.includes(piece));
  const theme = files.find(isTheme);
  const leavesTheme =
    theme === undefined && pictures.some(({ margins }) => margins !== null);
  return {
    ...delivery,
    content: {
      kit: name,
      renews: pieces,
      pictures,
      only: onlyFile(files, theme !== undefined),
    },
    pictures: written,
    resource,
    others: others(rest.length, leavesTheme, unchanged?.(rest, leavesTheme)),
    check: null,
    facts: [],
  };
}

function uiKitDisk({
  disk,
  pieces,
  theme,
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
      [...pieces, theme, manifest].flatMap(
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
  const { pieces, theme, manifest, target, folder } = view;
  const written = pieces.filter(({ piece }) => asked.includes(piece));
  const restyled = written.some(({ restyles }) => restyles);
  const leavesTheme = !restyled && theme.onDisk !== null;
  const unchanged = (some: readonly UiKitPiece[], withTheme: boolean) =>
    (!withTheme || theme.onDisk === "same") &&
    pieces.every(
      ({ piece, onDisk }) => !some.includes(piece) || onDisk === "same"
    );
  const rest = pieces.flatMap(({ piece, delivered }) =>
    delivered === null || asked.includes(piece) ? [] : [piece]
  );
  return {
    target: { ...target, resFolder: folder.resPath },
    scenes: { names: [], complete: true },
    pictures: restyled ? [...written, { ...theme, piece: null }] : written,
    resource: manifest,
    others: others(rest.length, leavesTheme, unchanged(rest, leavesTheme)),
    content: {
      kit: view.name,
      renews: asked,
      only: onlyFile(written, restyled),
      pictures: pieces.flatMap<KitPicture>(
        ({ piece, resPath, approved, delivered, margins }) => {
          if (!asked.includes(piece)) {
            return delivered === null ? [] : [delivered];
          }
          return approved === null
            ? []
            : [
                {
                  ...approved,
                  piece,
                  resPath,
                  deliveryId: null,
                  margins: margins?.settings ?? null,
                },
              ];
        }
      ),
    },
    disk: uiKitDisk(view),
    deliveries: view.deliveries.map((delivery) =>
      uiKitDelivery(delivery, unchanged)
    ),
  };
}
