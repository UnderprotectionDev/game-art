import type { ClipChange, ClipDocument } from "@gameartcraft/contracts";

import { heldTimes } from "./clip-timeline";
import { joinLabels } from "./join-labels";

const at = ({ x, y }: { x: number; y: number }) => `${x}, ${y}`;

export interface ChangeRow {
  label: string;
  value: string;
  /** Both as one phrase, e.g. "F5 hidden". */
  phrase: string;
}

function frameRow(
  change: Exclude<ClipChange, { type: "ground" | "plays" }>,
  frame: string
): ChangeRow {
  if (change.type === "duration") {
    return {
      label: `${frame} duration`,
      value: `${change.from} → ${change.to} ms`,
      phrase: `${frame} duration`,
    };
  }
  if (change.type === "pivot") {
    return {
      label: `${frame} pivot`,
      value: `${at(change.from)} → ${at(change.to)}`,
      phrase: `${frame} pivot`,
    };
  }
  if (change.type === "height") {
    return change.inAir
      ? {
          label: `${frame} in the air`,
          value: `${change.to} px`,
          phrase: `${frame} in air`,
        }
      : {
          label: `${frame} height`,
          value: `${change.from} → ${change.to} px`,
          phrase: `${frame} ${change.to < change.from ? "lowered" : "raised"}`,
        };
  }
  if (change.type === "moved") {
    return {
      label: `${frame} moved`,
      value: change.after === null ? "plays first" : `after F${change.after}`,
      phrase: `${frame} moved`,
    };
  }
  if (change.type === "repeated") {
    return {
      label: frame,
      value: `repeats F${change.of}`,
      phrase: `${frame} repeats F${change.of}`,
    };
  }
  const value = change.type === "picture" ? "redrawn" : change.type;
  return { label: frame, value, phrase: `${frame} ${value}` };
}

/** One change as the inspector lists it. */
export function changeRow(change: ClipChange): ChangeRow {
  if (change.type === "ground") {
    return {
      label: "Ground line",
      value: `y ${change.from} → ${change.to}`,
      phrase: "ground line moved",
    };
  }
  if (change.type === "plays") {
    return {
      label: "Playback",
      value: change.to === "loop" ? "repeats" : "once",
      phrase: change.to === "loop" ? "repeats" : "plays once",
    };
  }
  return frameRow(change, `F${change.frame}`);
}

/** What a change did, as part of a sentence: "F2 pivot moved". */
export function changeClause(change: ClipChange): string {
  if (change.type === "ground") {
    return "ground line moved";
  }
  if (change.type === "plays") {
    return change.to === "loop"
      ? "playback set to repeat"
      : "playback set to once";
  }
  const { phrase } = changeRow(change);
  if (change.type === "duration") {
    return `F${change.frame} time changed`;
  }
  if (change.type === "pivot") {
    return `${phrase} moved`;
  }
  return change.type === "height" && change.inAir
    ? `F${change.frame} put in the air`
    : phrase;
}

/** The word frames with the same kind of change share, e.g. "held". */
function sharedWord(change: ClipChange, unitMs: number) {
  if (change.type === "duration") {
    if (heldTimes(change.to, unitMs) !== undefined) {
      return "held";
    }
    return change.to > change.from ? "longer" : "shorter";
  }
  return "frame" in change && change.type !== "repeated"
    ? changeRow(change).phrase.replace(`F${change.frame} `, "")
    : undefined;
}

/** All changes in one line, e.g. "F1 and F6 held · F5 hidden". */
export function changeSummary(changes: readonly ClipChange[], unitMs: number) {
  const groups = new Map<string, string[]>();
  for (const change of changes) {
    const word = sharedWord(change, unitMs);
    if (word === undefined || !("frame" in change)) {
      groups.set(changeRow(change).phrase, []);
    } else {
      const frames = groups.get(word) ?? [];
      groups.set(word, [...frames, `F${change.frame}`]);
    }
  }
  return [...groups]
    .map(([word, frames]) =>
      frames.length === 0 ? word : `${joinLabels(frames)} ${word}`
    )
    .join(" · ");
}

/** Short enough for the change bar at the smallest window. */
export function failureReason(
  reason: NonNullable<ClipDocument["unsaved"]>["reason"]
) {
  return reason === "DISK_FULL"
    ? "the disk is full"
    : "the folder can’t be written";
}
