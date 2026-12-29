import { formatClock } from "@gameartcraft/ui/lib/data-format";

import { joinLabels } from "../../../animations/store/join-labels";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import type { Content, Delivery, DeliveryView } from "./delivery-kind";

export const count = (many: number, one: string) =>
  `${many} ${many === 1 ? one : `${one}s`}`;

export const deliveryName = ({ deliveryId }: { deliveryId: string }) =>
  shortId("E", deliveryId);

export const revisionName = ({ revision }: Content) => `R${revision.number}`;

/** A path as the ledger names it. */
export const ledgerPath = ({ resPath }: { resPath: string }) =>
  resPath.replace("res://", "");

export const folderPath = (folder: string) => `${folder.replace(/\/$/u, "")}/`;

/** The two files of a delivery, which share their stem. */
export const filePair = ({ resource }: Pick<DeliveryView, "resource">) =>
  `${resource.name} + .png`;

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

type Files = Record<
  "picture" | "resource",
  Pick<Delivery["picture"], "name" | "before">
>;

/** The files a delivery writes. It leaves one alone that is already right. */
export const changedFiles = ({ picture, resource }: Files) =>
  [picture, resource].filter(({ before }) => before !== "same");

/** "2 new files", "1 replaced · 0 deleted" */
export function changeText(files: Files) {
  const changed = changedFiles(files);
  const added = changed.filter(({ before }) => before === "nothing").length;
  if (added > 0 && added === changed.length) {
    return count(added, "new file");
  }
  return [
    `${changed.length - added} replaced`,
    ...(added === 0 ? [] : [`${added} new`]),
    "0 deleted",
  ].join(" · ");
}

export const fileNames = (files: readonly { name: string }[]) =>
  joinLabels(files.map(({ name }) => name));
