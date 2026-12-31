import type {
  Facing,
  GodotClipCheckResult,
  GodotClipContent,
  GodotClipDelivery,
  GodotClipDeliveryFile,
  GodotClipFileOnDisk,
  GodotClipOpenFile,
  GodotClipSetDelivery,
  GodotClipView,
  GodotTilesetContent,
  GodotTilesetDelivery,
  GodotUiKitDelivery,
  GodotUiKitPicture,
  NineSliceSettings,
  UiKitPiece,
} from "@gameartcraft/contracts";
import type { ComponentType } from "react";

import type { Fact, LedgerRow, ResultKind } from "./delivery-parts";

/** Every Godot delivery is its pictures and the resource that reads them: a
 * SpriteFrames for clips, a TileSet for a tileset, a manifest for a UI kit. The
 * screens in this folder
 * work on this one shape. A `DeliveryKind` adds what only its files have. */
export type Content =
  // A direction names its own Asset.
  | (GodotClipContent & { assetId?: string })
  | GodotTilesetContent
  | ClipSetContent
  | KitContent;

/** One action of a character, and the directions that a delivery renews. */
export interface ClipSetContent extends Pick<
  GodotClipSetDelivery,
  "action" | "facings" | "cell" | "pivot" | "directions"
> {
  character: string;
}

/** One picture of a UI kit in the manifest. The delivery that wrote it is known
 * once there is one. */
export interface KitPicture extends GodotUiKitPicture {
  piece: UiKitPiece;
  resPath: string;
  deliveryId: string | null;
  /** What the Theme draws it with. Null when the Theme doesn't use it. */
  margins: NineSliceSettings | null;
}

/** A UI kit after a delivery, and the pieces that the delivery renews. */
export interface KitContent {
  /** The kit's name. */
  kit: string;
  renews: readonly UiKitPiece[];
  pictures: readonly KitPicture[];
  /** The file that the delivery is for, when it leaves every picture alone. */
  only: "Theme" | "Manifest" | null;
}

/** `facing` is the direction that a picture of a clip set shows, `piece` the
 * part of a UI kit. The Theme of a UI kit goes with the pictures it reads and
 * has none. */
export type NextFile = GodotClipView["picture"] & {
  facing?: Facing | null;
  piece?: UiKitPiece | null;
};
export type DeliveryFile = GodotClipDeliveryFile &
  Pick<NextFile, "facing" | "piece">;

/** Pictures that belong to the resource and that a delivery never opens. */
export interface OtherPictures {
  /** "7 other walk PNGs" */
  name: string;
  count: number;
  /** Whether all of them are still as they were last delivered. Unknown while
   * this screen writes. */
  unchanged?: boolean;
}

export type FileOnDisk = GodotClipFileOnDisk;
export type CheckResults = Readonly<Record<string, GodotClipCheckResult>>;

export interface Delivery extends Pick<
  GodotClipDelivery,
  "deliveryId" | "status" | "updatedAt" | "replaces" | "resFolder"
> {
  content: Content;
  pictures: readonly [DeliveryFile, ...DeliveryFile[]];
  resource: DeliveryFile;
  others?: OtherPictures;
  failure:
    | GodotClipDelivery["failure"]
    | GodotTilesetDelivery["failure"]
    | GodotUiKitDelivery["failure"];
  check: {
    recordedAt: string;
    godotVersion: string | null;
    results: CheckResults;
  } | null;
  /** What the receipt says besides its Revision and folder. */
  facts: readonly Fact[];
}

export type Disk =
  | { kind: "new" }
  | { kind: "delivered"; deliveryId: string }
  | {
      kind: "edited";
      deliveryId: string;
      /** By file name. */
      files: ReadonlyMap<string, FileOnDisk>;
    }
  | {
      kind: "open";
      deliveryId: string;
      /** By file name. */
      files: ReadonlyMap<string, GodotClipOpenFile>;
    };

export interface DeliveryView extends Pick<GodotClipView, "target" | "scenes"> {
  pictures: readonly NextFile[];
  resource: NextFile;
  others?: OtherPictures;
  /** What a delivery of the asked Revision writes. */
  content: Content;
  disk: Disk;
  deliveries: readonly Delivery[];
}

/** One content in the words of its ledger rows. */
export interface ContentWords {
  /** One picture. */
  picture: (file: NextFile) => string;
  /** The picture, after it was read back. */
  pictureRead: (file: NextFile) => string;
  resource: string;
  /** The resource, before there is one. */
  resourceNew: string;
  resourceRead: string;
  /** Names a delivery of it in the list of deliveries, instead of its
   * Revision. */
  history?: string;
  /** The whole line of a past delivery in that list, given "3 files". */
  past?: (files: string) => string;
  /** What a delivery of it takes off the disk, such as "walk is". */
  replaced: (before: Content) => string;
  /** Ends "It reads changed files when you switch to its window, and …". */
  mismatch: string;
  /** What some new pictures are with a resource that isn't there, or is old.
   * Follows its file name. */
  mixed?: { missing: string; old: string };
  /** What each point of the check should look like. */
  checks: readonly { point: string; name: string; expected: string }[];
}

interface PictureState extends Pick<NextFile, "facing"> {
  kind: ResultKind;
  label?: string;
}

/** What a stopped or unfinished delivery left on the disk. */
export interface LeftOnDisk {
  delivery: Delivery;
  before?: Delivery;
  /** The delivery whose picture is on the disk. */
  shown?: { delivery: Delivery; label: string };
  /** Where each picture of a set stands. */
  states: readonly PictureState[];
  /** What the files are together. Null while the picture is new and the
   * resource is not: then the kind says what Godot would make of them. */
  text: string | null;
  /** Compares `before` with `delivery` under these names. */
  compare?: { now?: string; after?: string; name: string };
  stopped?: boolean;
}

export interface DeliveryKind {
  /** The resource in a sentence. */
  resource: string;
  /** What the user links the resource to. */
  scene: string;
  errors: Readonly<Record<string, { message: string }>>;
  /** `asked` limits a set to the directions that it renews. */
  words: (content: Content, asked?: Content) => ContentWords;
  /** The row for scenes that name the resource. */
  sceneName: (many: number) => string;
  /** The row for what we never read. */
  unseen: (complete: boolean) => LedgerRow;
  ContentViewer: ComponentType<{ content: Content }>;
  LeftViewer: ComponentType<LeftOnDisk>;
  ReceiptViewer: ComponentType<{ delivery: Delivery; before?: Delivery }>;
  /** Beside content that is about to be written, or on its way. */
  FirstEvidence: ComponentType<{ content: Content }>;
  /** What only Godot can show. */
  CheckTile: ComponentType<{ delivery: Delivery }>;
  /** Goes before the check the user recorded. */
  CheckedTile: ComponentType<{ content: Content }>;
  /** What the receipt says beside its facts. */
  ReceiptNote?: ComponentType<{ delivery: Delivery }>;
}
