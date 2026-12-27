import type {
  GodotClipCheckPoint,
  GodotClipContent,
  GodotClipDeliveryFile,
  GodotClipFrame,
  GodotClipView,
} from "@gameartcraft/contracts";
import { formatClock } from "@gameartcraft/ui/lib/data-format";

import { joinLabels } from "../../../animations/store/join-labels";
import { shortId } from "../../../editor/ui/workspace/editor-env";

export const count = (many: number, one: string) =>
  `${many} ${many === 1 ? one : `${one}s`}`;

export const frameNames = (ids: readonly number[]) =>
  joinLabels(ids.map((id) => `F${id}`));

export const lengthMs = (frames: readonly GodotClipFrame[]) =>
  frames.reduce((sum, { durationMs }) => sum + durationMs, 0);

export const deliveryName = ({ deliveryId }: { deliveryId: string }) =>
  shortId("E", deliveryId);

export const revisionName = ({ revision }: GodotClipContent) =>
  `R${revision.number}`;

const pictureSize = ({ cell, frames }: GodotClipContent) =>
  `${cell.width * frames.length} × ${cell.height}`;

export const cellCount = ({ frames }: GodotClipContent) =>
  count(frames.length, "cell");

export const pictureText = (clip: GodotClipContent) =>
  `${pictureSize(clip)} · ${cellCount(clip)}`;

export const samePixels = (clip: GodotClipContent) =>
  `${pictureSize(clip)} · same pixels as ${revisionName(clip)}`;

export const animationText = ({ animation, frames }: GodotClipContent) =>
  `${animation} ${count(frames.length, "frame")}`;

/** A path as the ledger names it. */
export const ledgerPath = ({ resPath }: { resPath: string }) =>
  resPath.replace("res://", "");

export const folderPath = (folder: string) => `${folder.replace(/\/$/u, "")}/`;

/** The two files of one clip, which share their stem. */
export const filePair = ({ animation }: Pick<GodotClipView, "animation">) =>
  `${animation.name} + .png`;

export function hiddenText({ hidden }: GodotClipContent) {
  if (hidden.length === 0) {
    return null;
  }
  return hidden.length === 1
    ? `${frameNames(hidden)} is hidden in the clip, so it is not in the picture and not in the animation.`
    : `${frameNames(hidden)} are hidden in the clip, so they are not in the picture and not in the animation.`;
}

const ids = ({ frames }: GodotClipContent) => frames.map(({ id }) => id);

/** Frames of `after` that `before` doesn't have. */
export const addedFrames = (
  before: GodotClipContent,
  after: GodotClipContent
) => ids(after).filter((id) => !ids(before).includes(id));

/** "F5 is back", "F9 is new and F2 is gone". */
export function framesNote(before: GodotClipContent, after: GodotClipContent) {
  const added = addedFrames(before, after);
  const groups = [
    ["back", added.filter((id) => before.hidden.includes(id))],
    ["new", added.filter((id) => !before.hidden.includes(id))],
    ["gone", addedFrames(after, before)],
  ] as const;
  return joinLabels(
    groups.flatMap(([word, frames]) =>
      frames.length === 0
        ? []
        : [
            `${frameNames(frames)} ${frames.length === 1 ? "is" : "are"} ${word}`,
          ]
    )
  );
}

/** Frames whose duration isn't the one in `others`. */
export const retimed = (
  frames: readonly GodotClipFrame[],
  others: readonly GodotClipFrame[]
) =>
  frames.filter(({ id, durationMs }) =>
    others.some((other) => other.id === id && other.durationMs !== durationMs)
  );

/** "F1 and F6 are longer" */
export function editNote(
  written: readonly GodotClipFrame[],
  onDisk: readonly GodotClipFrame[]
) {
  const edited = retimed(onDisk, written);
  const longer = edited.filter(({ id, durationMs }) =>
    written.some((frame) => frame.id === id && frame.durationMs < durationMs)
  );
  const groups = [
    ["longer", longer],
    ["shorter", edited.filter((frame) => !longer.includes(frame))],
  ] as const;
  return joinLabels(
    groups.flatMap(([word, frames]) =>
      frames.length === 0
        ? []
        : [
            `${frameNames(frames.map(({ id }) => id))} ${frames.length === 1 ? "is" : "are"} ${word}`,
          ]
    )
  );
}

/** "F1 and F6 stay at 240 ms." */
export function timingText(
  frames: readonly GodotClipFrame[],
  [one, more]: readonly [one: string, more: string]
) {
  const byDuration = Map.groupBy(frames, ({ durationMs }) => durationMs);
  return [...byDuration]
    .map(
      ([durationMs, group]) =>
        `${frameNames(group.map(({ id }) => id))} ${group.length === 1 ? one : more} ${durationMs} ms.`
    )
    .join(" ");
}

function rhythm({ frames }: GodotClipContent) {
  const shortest = Math.min(...frames.map(({ durationMs }) => durationMs));
  const held = frames.filter(({ durationMs }) => durationMs !== shortest);
  const [first] = held;
  if (first === undefined) {
    return frames.length === 1
      ? `${shortest} ms`
      : `Every frame ${shortest} ms`;
  }
  const times = first.durationMs / shortest;
  if (
    !Number.isInteger(times) ||
    held.some(({ durationMs }) => durationMs !== first.durationMs)
  ) {
    return `${lengthMs(frames)} ms in all`;
  }
  return `${frameNames(held.map(({ id }) => id))} ${times === 2 ? "twice" : `${times} times`} as long`;
}

/** What each point of the check should look like. */
export function checkRows(clip: GodotClipContent) {
  const frames = count(clip.frames.length, "frame");
  const without =
    clip.hidden.length === 0 ? "" : `, no ${frameNames(clip.hidden)}`;
  return [
    { point: "import", name: "Import", expected: "No errors" },
    { point: "order", name: "Frame order", expected: `${frames}${without}` },
    { point: "timing", name: "Timing", expected: rhythm(clip) },
    { point: "footLine", name: "Foot line", expected: "Feet on one line" },
    { point: "trimmedEdges", name: "Trimmed edges", expected: "Margins kept" },
  ] as const satisfies readonly {
    point: GodotClipCheckPoint;
    name: string;
    expected: string;
  }[];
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

type Files = Record<
  "picture" | "animation",
  Pick<GodotClipDeliveryFile, "name" | "before">
>;

/** The files a delivery writes. It leaves one alone that is already right. */
export const changedFiles = ({ picture, animation }: Files) =>
  [picture, animation].filter(({ before }) => before !== "same");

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
