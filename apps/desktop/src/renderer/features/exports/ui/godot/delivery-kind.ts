import type {
  GodotClipCheckResult,
  GodotClipContent,
  GodotClipDelivery,
  GodotClipDeliveryFile,
  GodotClipView,
  GodotTilesetContent,
  GodotTilesetDelivery,
} from "@gameartcraft/contracts";
import type { ComponentType } from "react";

import type { Fact, LedgerRow } from "./delivery-parts";

/** Every Godot delivery is a picture and the resource that reads it: a
 * SpriteFrames for a clip, a TileSet for a tileset. The screens in this folder
 * work on this one shape. A `DeliveryKind` adds what only its files have. */
export type Content = GodotClipContent | GodotTilesetContent;

type FileOnDisk = Extract<GodotClipView["disk"], { kind: "edited" }>["picture"];
type OpenFileOnDisk = Extract<
  GodotClipView["disk"],
  { kind: "open" }
>["picture"];
export type CheckResults = Readonly<Record<string, GodotClipCheckResult>>;

export interface Delivery extends Pick<
  GodotClipDelivery,
  "deliveryId" | "status" | "updatedAt" | "replaces" | "resFolder"
> {
  content: Content;
  picture: GodotClipDeliveryFile;
  resource: GodotClipDeliveryFile;
  failure: GodotClipDelivery["failure"] | GodotTilesetDelivery["failure"];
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
      picture: FileOnDisk;
      resource: FileOnDisk;
    }
  | {
      kind: "open";
      deliveryId: string;
      picture: OpenFileOnDisk;
      resource: OpenFileOnDisk;
    };

export interface DeliveryView extends Pick<
  GodotClipView,
  "target" | "picture" | "scenes"
> {
  resource: GodotClipView["animation"];
  /** What a delivery of the asked Revision writes. */
  content: Content;
  disk: Disk;
  deliveries: readonly Delivery[];
}

/** One content in the words of its ledger rows. */
export interface ContentWords {
  picture: string;
  /** The picture, after it was read back. */
  pictureRead: string;
  resource: string;
  /** The resource, before there is one. */
  resourceNew: string;
  resourceRead: string;
  /** Names a delivery of it in the list of deliveries, instead of its
   * Revision. */
  history?: string;
  /** What a delivery over it takes off the disk. */
  replaced: string;
  /** Ends "It reads changed files when you switch to its window, and …". */
  mismatch: string;
  /** What each point of the check should look like. */
  checks: readonly { point: string; name: string; expected: string }[];
}

/** What a stopped or unfinished delivery left on the disk. */
export interface LeftOnDisk {
  delivery: Delivery;
  before?: Delivery;
  /** The delivery whose picture is on the disk. */
  shown?: { delivery: Delivery; label: string };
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
  words: (content: Content) => ContentWords;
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
}
