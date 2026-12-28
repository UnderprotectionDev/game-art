import type { LibraryRecord } from "@gameartcraft/contracts";

import type { ApprovalBlock } from "./approval-panel";

interface Size {
  width: number;
  height: number;
}

export const sizeText = ({ width, height }: Size) => `${width}×${height}`;

/** "01-fener-bekcisi.png" → "01-fener-bekcisi" */
export function fileStem(name: string) {
  return name.replace(/\.[^.]+$/u, "") || name;
}

/** "01-fener-bekcisi.png" → "fener bekcisi": a name to start typing from. */
export function readableFileName(name: string) {
  const words = fileStem(name)
    .split(/[\s_.-]+/u)
    .filter((word) => word !== "");
  const [first, ...rest] = words;
  return (/^\d+$/u.test(first ?? "") && rest.length > 0 ? rest : words).join(
    " "
  );
}

type PendingPreparation = NonNullable<LibraryRecord["pendingPreparation"]>;

/** Why this size cannot be approved yet, and the action that settles it. */
export function sizeBlock(
  candidate: Size,
  { targetSize, hd }: PendingPreparation
): ApprovalBlock {
  const now = `This Candidate is ${sizeText(candidate)}.`;
  if (targetSize === undefined) {
    return {
      kind: "size",
      title: "Choose a sprite size first",
      detail: `${now} Pick its sprite size in Grid, then approve the result.`,
      prepareLabel: "Open Grid",
    };
  }
  const size = sizeText(targetSize);
  return {
    kind: "size",
    title: hd ? `Resize to ${size} first` : `Prepare at ${size} first`,
    detail: `${now} Its ${hd ? "delivery" : "sprite"} size is ${size}.`,
    prepareLabel: hd ? `Resize to ${size}` : `Prepare at ${size}`,
  };
}
