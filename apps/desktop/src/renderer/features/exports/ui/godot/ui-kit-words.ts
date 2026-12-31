import type {
  GodotUiKitPicture,
  GodotUiKitPieceView,
  GodotUiKitView,
  NineSliceSettings,
  UiKitPiece,
} from "@gameartcraft/contracts";

import { joinLabels } from "../../../animations/store/join-labels";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { allEqual, marginWords } from "../../../ui-kits/store/nine-slice-store";
import { pieceLabel } from "../../../ui-kits/ui/composer-model";
import type {
  Content,
  ContentWords,
  Delivery,
  KitContent,
  KitPicture,
  NextFile,
} from "./delivery-kind";
import { count, deliveryName, isTheme, revisionName } from "./delivery-words";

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

/** What Godot calls the places of the Theme that a piece fills. */
const slots: Partial<Record<UiKitPiece, string>> = {
  ready: "normal",
  unavailable: "disabled",
  panel: "panel",
};
export const slotOf = (piece: UiKitPiece) => slots[piece];

/** "Button normal", or nothing for a piece Godot has no place for. */
export function placeOf(piece: UiKitPiece) {
  const slot = slots[piece];
  return slot === undefined || piece === "panel" ? slot : `Button ${slot}`;
}

/** "8 px", "10, 8 px" for across and down, or all four sides. */
export function marginText(settings: NineSliceSettings) {
  const { left, top, right, bottom } = settings;
  if (allEqual(settings)) {
    return `${left} px`;
  }
  return left === right && top === bottom
    ? `${left}, ${top} px`
    : `${marginWords(settings)} px`;
}

/** "Theme · normal, disabled, panel" */
export function themeText(pictures: readonly KitPicture[]) {
  const names = inOrder(pictures).flatMap(({ piece, margins }) =>
    margins === null ? [] : (slotOf(piece) ?? [])
  );
  return ["Theme", ...(names.length === 0 ? [] : [names.join(", ")])].join(
    " · "
  );
}

export const buttonStates: ReadonlySet<UiKitPiece> = new Set([
  "ready",
  "waiting",
  "unavailable",
]);

/** "state" while the kit is only a button, "picture" with a panel or frame. */
const kitNoun = (pieces: readonly { piece: UiKitPiece }[]) =>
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

/** The same for the narrow history: "Waiting", "2 PNGs" or "Theme". */
function shortName(kit: KitContent) {
  if (kit.only !== null) {
    return kit.only;
  }
  const many = renewed(kit).length;
  return many === 1 ? kitName(kit) : `${many} PNGs`;
}

export function kitWords(content: Content): ContentWords {
  const kit = kitOf(content);
  const pictures = renewed(kit);
  const [first] = pictures;
  const text = (file: NextFile) => {
    if (isTheme(file)) {
      return themeText(kit.pictures);
    }
    const { piece } = file;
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
    history: shortName(kit),
    past: (files) => {
      if (kit.only !== null) {
        return pictures.length === 1
          ? `${kit.only} · ${pieceName(first)}`
          : kit.only;
      }
      if (kit.pictures.length === 1 && first.revision.number === 1) {
        return `${shortId("A", first.assetId)} · ${pieceName(first)}`;
      }
      return pictures.length === 1
        ? `${pieceName(first)} · ${revisionName(first)}`
        : `${shortId("A", first.assetId)} · ${files}`;
    },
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
  /** Only its margins are newer. */
  | "resliced"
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
  if (!due) {
    return "found";
  }
  return approved?.revision.revisionId === delivered.revision.revisionId
    ? "resliced"
    : "changed";
}

type Pieces = readonly GodotUiKitPieceView[];

const damaged = <File extends Pick<GodotUiKitView["theme"], "onDisk">>(
  file: File
) => (file.onDisk === "edited" || file.onDisk === "missing" ? [file] : []);

/** The files that aren't the ones we wrote. */
export const damagedFiles = ({ pieces, theme, manifest }: GodotUiKitView) => [
  ...pieces.flatMap(damaged),
  ...damaged(theme),
  ...damaged(manifest),
];

/** What a delivery writes when every picture is right and the Theme or the
 * manifest isn't. */
function repairs({ pieces, theme, manifest }: GodotUiKitView) {
  const approved = inOrder(pieces).filter((piece) => piece.approved !== null);
  if (damaged(manifest).length > 0) {
    return approved;
  }
  return damaged(theme).length > 0
    ? approved.filter(({ restyles }) => restyles)
    : [];
}

export function sortPieces(view: GodotUiKitView) {
  const { pieces, theme, manifest } = view;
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
    resliced: of("resliced"),
    found: of("found"),
    listed: ordered.filter(({ delivered }) => delivered !== null),
    /** The Theme and the manifest, when they aren't the ones we wrote. */
    broken: [...damaged(theme), ...damaged(manifest)],
    repairs: repairs(view),
  };
  const states = ordered.filter(({ piece }) => buttonStates.has(piece));
  const others = ordered.filter(({ piece }) => !buttonStates.has(piece));
  /** The panel and the frame step back while nothing is left to do with them. */
  const onlyStates =
    states.length > 0 && others.every((piece) => groups.found.includes(piece));
  return {
    ...groups,
    /** What the pictures' side of the manifest shows. */
    shown: onlyStates
      ? { noun: "state", pieces: states }
      : { noun: "picture", pieces: ordered },
    /** Every piece is delivered, approved as it is, and still there. */
    complete:
      groups.found.length === ordered.length && groups.broken.length === 0,
  };
}
export type SortedPieces = ReturnType<typeof sortPieces>;

const verb = (many: Pieces, one: string, more: string) =>
  many.length === 1 ? one : more;

const fileList = (pieces: Pieces) => joinLabels(pieces.map(({ name }) => name));

const brokenText = ({ name, onDisk }: SortedPieces["broken"][number]) =>
  `${name} ${onDisk === "edited" ? "was edited" : "is gone"}`;

export function manifestSummary(sorted: SortedPieces) {
  const { all, noun, complete, listed, missing, edited, changed, resliced } =
    sorted;
  if (complete) {
    const { shown } = sorted;
    return `${count(shown.pieces.length, `approved ${shown.noun}`)} · every path leads to a real file`;
  }
  const files = listed.length - missing.length;
  const gone = all.length - files;
  return [
    `${files} of ${count(all.length, noun)} ${files === 1 ? "has" : "have"} a file`,
    ...(gone === 0 ? [] : [`${gone} ${gone === 1 ? "is" : "are"} missing`]),
    ...(edited.length === 0 ? [] : [`${edited.length} edited`]),
    ...(changed.length === 0 ? [] : [`${changed.length} changed`]),
    ...(resliced.length === 0 ? [] : [`${resliced.length} with new margins`]),
    ...sorted.broken.map(brokenText),
  ].join(" · ");
}

/** What keeps the manifest from being complete, in sentences. */
export function missingText(sorted: SortedPieces) {
  const { all, noun, undelivered, unapproved, missing, edited, changed } =
    sorted;
  const { resliced } = sorted;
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
  if (resliced.length > 0) {
    told.push(
      `The Theme does not have the saved margins of ${pieceNames(resliced)} yet. The ${verb(resliced, "picture stays as it is", "pictures stay as they are")}.`
    );
  }
  for (const { name, onDisk } of sorted.broken) {
    told.push(
      onDisk === "edited"
        ? `${name} was edited outside this app${name.endsWith(".tres") ? ", so it no longer draws every piece as we wrote it" : ""}.`
        : `${name} is not there any more.`
    );
  }
  if (sorted.listed.length < all.length) {
    told.push(`The manifest lists a ${noun} only after it is delivered.`);
  }
  return told.join(" ");
}

/** Names the state in the rail. */
export function manifestHeading(sorted: SortedPieces) {
  const { all, listed, missing, edited, changed, resliced, broken } = sorted;
  if (listed.length < all.length) {
    return "Manifest is not complete";
  }
  const strange = [...edited, ...missing, ...broken];
  if (strange.length > 1) {
    return `${strange.length} files changed`;
  }
  const [file] = strange;
  if (file !== undefined) {
    return `${file.name} ${file.onDisk === "edited" ? "was edited" : "is missing"}`;
  }
  if (changed.length === 0) {
    return `${resliced.length === 1 ? pieceName(resliced[0]) : resliced.length} ${verb(resliced, "has", "pieces have")} new margins`;
  }
  return changed.length === 1
    ? `${pieceName(changed[0])} has a newer picture`
    : `${changed.length} newer pictures`;
}

/** "Theme · Button normal", or the game itself. */
export function usedBy(
  { piece, delivered }: GodotUiKitPieceView,
  theme: GodotUiKitView["theme"]
) {
  const place = placeOf(piece);
  if (place === undefined || delivered === null || delivered.margins === null) {
    return "Your game";
  }
  const state = theme.onDisk;
  if (state === null) {
    return "Your game";
  }
  return {
    same: `Theme · ${place}`,
    edited: "Check Theme",
    missing: "Theme missing",
  }[state];
}

const stretchesWhole = ({ piece, margins }: GodotUiKitPieceView) => {
  if (piece === "panel" || margins === null) {
    return false;
  }
  const { left, top, right, bottom, across, down, centre } = margins.settings;
  return (
    left + top + right + bottom === 0 &&
    across === "stretch" &&
    down === "stretch" &&
    centre === "draw"
  );
};

/** The pieces Godot has a place for whose approved picture has no margins of
 * its own. */
export function unslicedPieces({ pieces }: GodotUiKitView) {
  const approved = inOrder(pieces).filter(
    (piece) => piece.approved !== null && slotOf(piece.piece) !== undefined
  );
  const unsaved = approved.filter(({ margins }) => margins?.saved === false);
  return {
    out: approved.filter(({ margins }) => margins === null),
    kept: unsaved.filter((piece) => !stretchesWhole(piece)),
    stretch: unsaved.filter(stretchesWhole),
  };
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
