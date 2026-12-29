import type {
  GodotClipContent,
  GodotClipDelivery,
  GodotClipView,
} from "@gameartcraft/contracts";
import { godotClipErrors } from "@gameartcraft/contracts";

import {
  CheckClipTile,
  FirstClipEvidence,
  FootLineTile,
} from "./clip-evidence";
import {
  ClipContentViewer,
  ClipReceiptViewer,
  LeftClipViewer,
} from "./clip-views";
import {
  animationText,
  checkRows,
  clipOf,
  pictureText,
  samePixels,
} from "./clip-words";
import type {
  ContentWords,
  Delivery,
  DeliveryKind,
  DeliveryView,
} from "./delivery-kind";
import { byName, count } from "./delivery-words";

const clipWords = (clip: GodotClipContent): ContentWords => ({
  picture: () => pictureText(clip),
  pictureRead: () => samePixels(clip),
  resource: animationText(clip),
  resourceNew: `SpriteFrames · “${clip.animation}” · ${count(clip.frames.length, "duration")}`,
  resourceRead: `${count(clip.frames.length, "frame")} · all pictures found`,
  history: clip.animation,
  replaced: (before) => `${clipOf(before).animation} is`,
  mismatch: `${clip.animation} would look wrong`,
  checks: checkRows(clip),
});

/** A sprite sheet and the SpriteFrames that plays it. */
export const clipKind: DeliveryKind = {
  resource: "animation",
  scene: "Your scene",
  errors: godotClipErrors,
  words: (content) => clipWords(clipOf(content)),
  sceneName: (many) =>
    `${count(many, "scene")} ${many === 1 ? "names" : "name"} it`,
  unseen: (complete) => ({
    name: complete
      ? "Code and binary scenes"
      : "Code, binary and some other scenes",
    cells: ["Not read", "Not read"],
    kind: "unseen",
    quiet: true,
  }),
  ContentViewer: ClipContentViewer,
  LeftViewer: LeftClipViewer,
  ReceiptViewer: ClipReceiptViewer,
  FirstEvidence: FirstClipEvidence,
  CheckTile: CheckClipTile,
  CheckedTile: FootLineTile,
};

export const clipDelivery = ({
  clip,
  picture,
  animation,
  timing,
  ...delivery
}: GodotClipDelivery): Delivery => ({
  ...delivery,
  content: clip,
  pictures: [picture],
  resource: animation,
  facts:
    timing === "godot" ? [{ label: "Timing", value: "Kept from Godot" }] : [],
});

function clipDisk({
  disk,
  picture,
  animation,
}: GodotClipView): DeliveryView["disk"] {
  if (disk.kind === "edited") {
    return {
      ...disk,
      files: byName([picture, disk.picture], [animation, disk.animation]),
    };
  }
  return disk.kind === "open"
    ? {
        ...disk,
        files: byName([picture, disk.picture], [animation, disk.animation]),
      }
    : disk;
}

export const clipDeliveryView = (view: GodotClipView): DeliveryView => ({
  ...view,
  content: view.clip,
  pictures: [view.picture],
  resource: view.animation,
  disk: clipDisk(view),
  deliveries: view.deliveries.map(clipDelivery),
});
