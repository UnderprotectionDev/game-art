import { formatClock } from "@gameartcraft/ui/lib/data-format";

import { joinLabels } from "../../../animations/store/join-labels";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import type {
  Delivery,
  DeliveryFile,
  NextFile,
  OtherPictures,
} from "./delivery-kind";

export const count = (many: number, one: string) =>
  `${many} ${many === 1 ? one : `${one}s`}`;

export const deliveryName = ({ deliveryId }: { deliveryId: string }) =>
  shortId("E", deliveryId);

export const revisionName = ({ revision }: { revision: { number: number } }) =>
  `R${revision.number}`;

/** Tells whether a delivery is of the same Revision as `asked`. */
export const sameRevision =
  (asked: { revision: { revisionId: string } }) =>
  ({ content }: Delivery) =>
    "revision" in content &&
    content.revision.revisionId === asked.revision.revisionId;

/** What the name column of a ledger has room for. */
const roomForPath = 30;

/** A path as the ledger names it. One that doesn't fit starts at its folder;
 * the rail names the whole path. */
export const ledgerPath = ({ resPath }: { resPath: string }) => {
  const path = resPath.replace("res://", "");
  return path.length > roomForPath ? path.split("/").slice(-2).join("/") : path;
};

export const folderPath = (folder: string) => `${folder.replace(/\/$/u, "")}/`;

/** What is known about files, by their names. */
export const byName = <State>(
  ...files: readonly (readonly [{ name: string }, State])[]
): ReadonlyMap<string, State> =>
  new Map(files.map(([{ name }, state]) => [name, state]));

interface Files<F> {
  pictures: readonly F[];
  resource: F;
}

/** In the order they are written. */
export const filesOf = <F>({ pictures, resource }: Files<F>) => [
  ...pictures,
  resource,
];

/** "Both files" or "All 9 files". */
export const everyFile = (many: number) =>
  many === 2 ? "Both files" : `All ${many} files`;

const stem = (name: string) => name.replace(/\.[^.]+$/u, "");

/** The Theme of a UI kit stands with the pictures that it reads. */
export const isTheme = ({ name }: { name: string }) => name.endsWith(".tres");

/** The files of a delivery in a few words. A clip's two share their stem. */
export function filePair({ pictures, resource }: Files<{ name: string }>) {
  const [first] = pictures;
  const theme = pictures.find(isTheme);
  if (theme !== undefined) {
    return `${theme.name} + ${count(pictures.length, "file")}`;
  }
  if (pictures.length !== 1 || first === undefined) {
    return pictures.length === 0
      ? resource.name
      : `${pictures.length} PNGs + ${resource.name}`;
  }
  return stem(first.name) === stem(resource.name)
    ? `${resource.name} + .png`
    : `${first.name} + ${resource.name}`;
}

export const dayText = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export const dateText = (iso: string) =>
  `${dayText(iso)}, ${formatClock(new Date(iso))}`;

const isToday = (iso: string) =>
  new Date(iso).toDateString() === new Date().toDateString();

/** The time today, otherwise the day. */
export const whenText = (iso: string) =>
  isToday(iso) ? formatClock(new Date(iso)) : dayText(iso);

/** "14:36", or "Dec 18, 14:36" on a later day. */
export const stampText = (iso: string) =>
  isToday(iso) ? formatClock(new Date(iso)) : dateText(iso);

/** "at 14:32", or "on Dec 18, 14:32" on a later day. */
export const atText = (iso: string) =>
  `${isToday(iso) ? "at" : "on"} ${stampText(iso)}`;

type Written = Pick<DeliveryFile, "name" | "before">;

/** The files a delivery writes. It leaves one alone that is already right. */
export const changedFiles = <F extends Written>(files: Files<F>) =>
  filesOf(files).filter(({ before }) => before !== "same");

/** "2 new files", "1 replaced · 0 deleted" */
export function changeText({
  others,
  ...files
}: Files<NextFile> & { others?: OtherPictures }) {
  const changed = changedFiles(files);
  const added = changed.filter(({ before }) => before === "nothing").length;
  if (added > 0 && added === changed.length) {
    return count(added, "new file");
  }
  const same = files.pictures.length + 1 - changed.length;
  return [
    `${changed.length - added} replaced`,
    ...(added === 0 ? [] : [`${added} new`]),
    ...(others === undefined ? [] : [`${others.count + same} left alone`]),
    "0 deleted",
  ].join(" · ");
}

export const fileNames = (files: readonly { name: string }[]) =>
  joinLabels(files.map(({ name }) => name));
