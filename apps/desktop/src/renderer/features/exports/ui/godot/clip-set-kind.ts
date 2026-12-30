import type {
  Facing,
  GodotClipSetDelivery,
  GodotClipSetFile,
  GodotClipSetView,
} from "@gameartcraft/contracts";
import { godotClipErrors } from "@gameartcraft/contracts";

import { clipKind } from "./clip-kind";
import {
  CheckedSetTile,
  CheckSetTile,
  FirstSetEvidence,
  ReceiptNotes,
} from "./clip-set-evidence";
import {
  LeftSetViewer,
  SetContentViewer,
  SetReceiptViewer,
} from "./clip-set-views";
import { clipSetWords, othersName } from "./clip-set-words";
import type {
  Delivery,
  DeliveryFile,
  DeliveryKind,
  DeliveryView,
  Disk,
  FileOnDisk,
  OtherPictures,
} from "./delivery-kind";

/** The clips of a character's directions and the one SpriteFrames that plays
 * them. */
export const clipSetKind: DeliveryKind = {
  ...clipKind,
  errors: godotClipErrors,
  words: clipSetWords,
  ContentViewer: SetContentViewer,
  LeftViewer: LeftSetViewer,
  ReceiptViewer: SetReceiptViewer,
  FirstEvidence: FirstSetEvidence,
  CheckTile: CheckSetTile,
  CheckedTile: CheckedSetTile,
  ReceiptNote: ReceiptNotes,
};

function others(
  action: string,
  count: number,
  unchanged?: boolean
): OtherPictures | undefined {
  return count === 0
    ? undefined
    : { name: othersName(action, count), count, unchanged };
}

const resourceOf = <F extends { facing: Facing | null }>(
  files: readonly F[]
) => {
  const resource = files.find(({ facing }) => facing === null);
  if (resource === undefined) {
    throw new Error("A direction set holds a SpriteFrames");
  }
  return resource;
};

/** `unchanged` tells whether these directions are as they were delivered. */
export function clipSetDelivery(
  {
    files,
    action,
    facings,
    cell,
    pivot,
    directions,
    timing,
    ...delivery
  }: GodotClipSetDelivery,
  character: string,
  unchanged?: (facings: readonly Facing[]) => boolean
): Delivery {
  const [first, ...more] = files.filter(({ facing }) => facing !== null);
  if (first === undefined) {
    throw new Error("A delivery of directions writes a picture");
  }
  const rest = directions
    .map(({ facing }) => facing)
    .filter((facing) => !facings.includes(facing));
  const pictures: readonly [DeliveryFile, ...DeliveryFile[]] = [first, ...more];
  return {
    ...delivery,
    content: { character, action, facings, cell, pivot, directions },
    pictures,
    resource: resourceOf(files),
    others: others(action, rest.length, unchanged?.(rest)),
    facts:
      timing === "godot" ? [{ label: "Timing", value: "Kept from Godot" }] : [],
  };
}

/** A file of the set beside its last delivery. */
function onDisk({ before }: GodotClipSetFile): FileOnDisk {
  if (before === "nothing") {
    return "missing";
  }
  return before === "edited" ? "edited" : "same";
}

function clipSetDisk({ disk, files, directions }: GodotClipSetView): Disk {
  if (disk.kind === "open") {
    return {
      ...disk,
      files: new Map(disk.files.map(({ name, now }) => [name, now])),
    };
  }
  if (disk.kind !== "edited") {
    return disk;
  }
  const delivered = files.filter(
    ({ facing }) =>
      facing === null ||
      directions.some((plan) => plan.facing === facing && plan.before !== null)
  );
  return {
    ...disk,
    files: new Map(delivered.map((file) => [file.name, onDisk(file)])),
  };
}

/** A file this delivery doesn't open is right as it is. */
const nextFile = (file: GodotClipSetFile) =>
  file.change === "leftAlone" ? { ...file, before: "same" as const } : file;

export function clipSetView(view: GodotClipSetView): DeliveryView {
  const { action, cell, pivot, directions, files, characterName } = view;
  const written = files.filter(
    ({ facing, change }) => facing !== null && change !== "leftAlone"
  );
  const alone = files.filter(
    ({ facing, change }) => facing !== null && change === "leftAlone"
  );
  const unchanged = (facings: readonly Facing[]) =>
    directions.every(
      (plan) => !facings.includes(plan.facing) || plan.onDisk === "same"
    );
  return {
    // The directions of a character have a folder of their own.
    target: { ...view.target, resFolder: view.folder.resPath },
    scenes: view.scenes,
    pictures: written,
    resource: nextFile(resourceOf(files)),
    others: others(
      action,
      alone.length,
      alone.every((file) => onDisk(file) === "same")
    ),
    content: {
      character: characterName,
      action,
      cell,
      pivot,
      facings: directions
        .filter(({ selected }) => selected)
        .map(({ facing }) => facing),
      directions: directions.flatMap(({ after }) =>
        after === null ? [] : [after]
      ),
    },
    disk: clipSetDisk(view),
    deliveries: view.deliveries.map((delivery) =>
      clipSetDelivery(delivery, characterName, unchanged)
    ),
  };
}
