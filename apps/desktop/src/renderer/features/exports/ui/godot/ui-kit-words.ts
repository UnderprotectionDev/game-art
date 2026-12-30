import type {
  GodotUiKitPicture,
  GodotUiKitPieceView,
  GodotUiKitView,
  UiKitPiece,
} from "@gameartcraft/contracts";

import { joinLabels } from "../../../animations/store/join-labels";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { pieceLabel } from "../../../ui-kits/ui/composer-model";
import type {
  Content,
  ContentWords,
  Delivery,
  KitContent,
  KitPicture,
  NextFile,
} from "./delivery-kind";
import { count, deliveryName, revisionName } from "./delivery-words";

export function kitOf(content: Content): KitContent {
  if (!("renews" in content)) {
    throw new Error("A UI kit delivery holds a UI kit");
  }
  return content;
}

/** The button states come first: they are what a game changes between. */
const shownOrder = [
  "ready",
  "unavailable",
  "waiting",
  "panel",
  "frame",
  "other",
] as const satisfies readonly UiKitPiece[];

export const inOrder = <Item extends { piece: UiKitPiece }>(
  items: readonly Item[]
) =>
  items.toSorted(
    (one, other) =>
      shownOrder.indexOf(one.piece) - shownOrder.indexOf(other.piece)
  );

const buttonStates: ReadonlySet<UiKitPiece> = new Set([
  "ready",
  "waiting",
  "unavailable",
]);

/** "state" while the kit is only a button, "picture" with a panel or frame. */
export const kitNoun = (pieces: readonly { piece: UiKitPiece }[]) =>
  pieces.every(({ piece }) => buttonStates.has(piece)) ? "state" : "picture";

export const pieceName = ({ piece }: { piece: UiKitPiece }) =>
  pieceLabel[piece];

/** "Ready and Waiting" */
export const pieceNames = (pieces: readonly { piece: UiKitPiece }[]) =>
  joinLabels(pieces.map(pieceName));

/** "A-33/R2" */
export const pictureSource = (
  picture: Pick<GodotUiKitPicture, "assetId" | "revision">
) => `${shortId("A", picture.assetId)}/${revisionName(picture)}`;

/** "E-20 · A-33/R2" */
export const heldText = ({ deliveryId, ...picture }: KitPicture) =>
  [
    ...(deliveryId === null ? [] : [deliveryName({ deliveryId })]),
    pictureSource(picture),
  ].join(" · ");

/** The pictures a delivery renews. */
export const renewed = ({ renews, pictures }: KitContent) =>
  pictures.filter(({ piece }) => renews.includes(piece));

/** "A-33/R2" or "3 approved pictures" */
export function kitSource(kit: KitContent) {
  const pictures = renewed(kit);
  return pictures.length === 1
    ? pictureSource(pictures[0])
    : count(pictures.length, "approved picture");
}

/** "Waiting" or "Brass UI Kit" */
export function kitName(kit: KitContent) {
  const pictures = renewed(kit);
  return pictures.length === 1 ? pieceName(pictures[0]) : kit.kit;
}

export function kitWords(content: Content): ContentWords {
  const kit = kitOf(content);
  const pictures = renewed(kit);
  const [first] = pictures;
  const text = ({ piece }: NextFile) => {
    const picture = kit.pictures.find((each) => each.piece === piece);
    return picture
      ? `${picture.width} × ${picture.height} · ${pictureSource(picture)}`
      : "Not listed";
  };
  const listed = `Manifest · ${count(kit.pictures.length, "picture")}`;
  return {
    picture: text,
    pictureRead: text,
    resource: listed,
    resourceNew: listed,
    resourceRead: listed,
    past: (files) =>
      pictures.length === 1
        ? `${pieceName(first)} · ${revisionName(first)}`
        : `${shortId("A", first.assetId)} · ${files}`,
    replaced: () => "pictures are",
    mismatch: "the manifest and the pictures would not match",
    mixed: {
      missing: "is not there yet, so nothing names these files.",
      old: "is still old, so it doesn’t describe the new pictures.",
    },
    checks: [],
  };
}

/** Where one piece stands between its approval and its file. */
export type PieceState =
  | "unapproved"
  | "undelivered"
  | "missing"
  | "edited"
  | "changed"
  | "found";

export function pieceState({
  approved,
  delivered,
  onDisk,
  due,
}: GodotUiKitPieceView): PieceState {
  if (delivered === null) {
    return approved === null ? "unapproved" : "undelivered";
  }
  if (onDisk === "missing" || onDisk === "edited") {
    return onDisk;
  }
  return due ? "changed" : "found";
}

type Pieces = readonly GodotUiKitPieceView[];

export function sortPieces({ pieces, manifest }: GodotUiKitView) {
  const ordered = inOrder(pieces);
  const of = (...states: PieceState[]) =>
    ordered.filter((piece) => states.includes(pieceState(piece)));
  const groups = {
    all: ordered,
    noun: kitNoun(ordered),
    due: ordered.filter(({ due }) => due),
    unapproved: of("unapproved"),
    undelivered: of("undelivered"),
    missing: of("missing"),
    edited: of("edited"),
    changed: of("changed"),
    found: of("found"),
    listed: ordered.filter(({ delivered }) => delivered !== null),
    /** The manifest itself isn't the one we wrote. */
    manifest: manifest.onDisk === "same" ? null : manifest.onDisk,
  };
  return {
    ...groups,
    /** Every piece is delivered, approved as it is, and still there. */
    complete:
      groups.found.length === ordered.length && manifest.onDisk === "same",
  };
}
export type SortedPieces = ReturnType<typeof sortPieces>;

const verb = (many: Pieces, one: string, more: string) =>
  many.length === 1 ? one : more;

const fileList = (pieces: Pieces) => joinLabels(pieces.map(({ name }) => name));

export function manifestSummary(
  sorted: SortedPieces,
  { name }: GodotUiKitView["manifest"]
) {
  const { all, noun, complete, listed, missing, edited, changed } = sorted;
  if (complete) {
    return `${count(all.length, `approved ${noun}`)} · every path leads to a real file`;
  }
  const files = listed.length - missing.length;
  const gone = all.length - files;
  return [
    `${files} of ${count(all.length, noun)} ${files === 1 ? "has" : "have"} a file`,
    ...(gone === 0 ? [] : [`${gone} ${gone === 1 ? "is" : "are"} missing`]),
    ...(edited.length === 0 ? [] : [`${edited.length} edited`]),
    ...(changed.length === 0 ? [] : [`${changed.length} changed`]),
    ...(sorted.manifest === null
      ? []
      : [`${name} ${sorted.manifest === "edited" ? "was edited" : "is gone"}`]),
  ].join(" · ");
}

/** What keeps the manifest from being complete, in sentences. */
export function missingText(
  sorted: SortedPieces,
  { name }: GodotUiKitView["manifest"]
) {
  const { all, noun, undelivered, unapproved, missing, edited, changed } =
    sorted;
  const told: string[] = [];
  if (undelivered.length > 0) {
    told.push(
      `${pieceNames(undelivered)} ${verb(undelivered, "is approved but has", "are approved but have")} no file yet.`
    );
  }
  if (unapproved.length > 0) {
    told.push(
      `${pieceNames(unapproved)} ${verb(unapproved, "needs", "need")} your approval first.`
    );
  }
  if (missing.length > 0) {
    told.push(
      `${fileList(missing)} ${verb(missing, "is", "are")} not there any more.`
    );
  }
  if (edited.length > 0) {
    told.push(
      `${fileList(edited)} ${verb(edited, "was", "were")} edited outside this app.`
    );
  }
  if (changed.length > 0) {
    told.push(
      `You approved a newer ${pieceNames(changed)} after the last delivery. ${verb(changed, "The file still holds", "The files still hold")} the old ${verb(changed, "picture", "pictures")}.`
    );
  }
  if (sorted.manifest !== null) {
    told.push(
      sorted.manifest === "edited"
        ? `${name} was edited outside this app.`
        : `${name} is not there any more.`
    );
  }
  if (sorted.listed.length < all.length) {
    told.push(`The manifest lists a ${noun} only after it is delivered.`);
  }
  return told.join(" ");
}

/** Names the state in the rail. */
export function manifestHeading(
  sorted: SortedPieces,
  { name }: GodotUiKitView["manifest"]
) {
  const { all, listed, missing, edited, changed } = sorted;
  if (listed.length < all.length) {
    return "Manifest is not complete";
  }
  if (sorted.manifest !== null) {
    return `${name} ${sorted.manifest === "edited" ? "was edited" : "is missing"}`;
  }
  const strange = [...edited, ...missing];
  if (strange.length > 1) {
    return `${strange.length} files changed`;
  }
  if (strange.length === 1) {
    return `${strange[0].name} ${edited.length === 1 ? "was edited" : "is missing"}`;
  }
  return changed.length === 1
    ? `${pieceName(changed[0])} has a newer picture`
    : `${changed.length} newer pictures`;
}

/** What a redelivery replaced: the pictures that the delivery before it
 * already listed. Empty for a delivery that only adds pictures. */
export function updatesOf(delivery: Delivery, before: Delivery | undefined) {
  if (delivery.status !== "delivered" || before === undefined) {
    return [];
  }
  const was = kitOf(before.content).pictures;
  return inOrder(
    renewed(kitOf(delivery.content)).flatMap((now) => {
      const file = delivery.pictures.find(({ piece }) => piece === now.piece);
      const old = was.find(({ piece }) => piece === now.piece);
      return file === undefined || file.before === "same" || old === undefined
        ? []
        : [{ piece: now.piece, now, old, file }];
    })
  );
}
export type Update = ReturnType<typeof updatesOf>[number];
