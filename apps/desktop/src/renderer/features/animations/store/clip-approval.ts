import type {
  ClipChange,
  ClipDocument,
  ClipFrame,
  ClipTrack,
} from "@gameartcraft/contracts";

import { joinLabels } from "../ui/clip-frame-state";
import { standing } from "./clip-align";
import { clipTimeline } from "./clip-timeline";

export interface ReviewRow {
  /** F4, or nothing when the change is about the whole clip. */
  frame?: number;
  what: string;
  value: string;
}

const at = ({ x, y }: { x: number; y: number }) => `${x}, ${y}`;

/** One change as the approval review lists it. */
// oxlint-disable-next-line eslint/complexity -- One case for each kind of change.
export function reviewRow(change: ClipChange): ReviewRow {
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- The default is the playback change.
  switch (change.type) {
    case "duration": {
      return {
        frame: change.frame,
        what: change.to > change.from ? "stays longer" : "stays shorter",
        value: `${change.from} → ${change.to} ms`,
      };
    }
    case "hidden": {
      return {
        frame: change.frame,
        what: "out of loop, sheet",
        value: "hidden",
      };
    }
    case "shown": {
      return {
        frame: change.frame,
        what: "back in loop, sheet",
        value: "plays",
      };
    }
    case "deleted": {
      return { frame: change.frame, what: "left the clip", value: "deleted" };
    }
    case "repeated": {
      return {
        frame: change.frame,
        what: `shows F${change.of} again`,
        value: "added",
      };
    }
    case "moved": {
      return {
        frame: change.frame,
        what: "moved",
        value: change.after === null ? "plays first" : `after F${change.after}`,
      };
    }
    case "pivot": {
      return {
        frame: change.frame,
        what: "pivot",
        value: `${at(change.from)} → ${at(change.to)}`,
      };
    }
    case "height": {
      const by = change.to - change.from;
      if (change.inAir) {
        return {
          frame: change.frame,
          what: "in the air",
          value: `${change.to} px`,
        };
      }
      if (by === 0) {
        return {
          frame: change.frame,
          what: "height kept",
          value: `${change.to} px`,
        };
      }
      return {
        frame: change.frame,
        what: by < 0 ? "lowered" : "raised",
        value: `${Math.abs(by)} px`,
      };
    }
    case "picture": {
      return { frame: change.frame, what: "redrawn", value: "new picture" };
    }
    case "ground": {
      return { what: "Ground line", value: `y ${change.from} → ${change.to}` };
    }
    default: {
      return {
        what: "Playback",
        value: change.to === "loop" ? "repeats" : "once",
      };
    }
  }
}

export const changedFrame = (change: ClipChange | undefined) =>
  change !== undefined && "frame" in change ? change.frame : undefined;

/** The change the review stands on: the picked one while its frame is on
 * screen, otherwise the first change of the frame on screen. */
export function activeChange(
  changes: readonly ClipChange[],
  picked: number | undefined,
  shown: number | undefined
) {
  const choice = picked === undefined ? undefined : changes[picked];
  if (
    choice !== undefined &&
    (!("frame" in choice) ||
      choice.type === "deleted" ||
      choice.frame === shown)
  ) {
    return picked;
  }
  const first = changes.findIndex((change) => changedFrame(change) === shown);
  return first === -1 ? undefined : first;
}

function feetWords(frame: ClipFrame) {
  const px = Math.abs(frame.feet);
  if (frame.feet === 0) {
    return "on the line";
  }
  return standing(frame) === "air"
    ? `${px} px in the air`
    : `feet ${px} px ${frame.feet > 0 ? "up" : "down"}`;
}

/** What one side of the comparison shows, in the terms of the change. */
export function sideDetail(
  track: ClipTrack,
  frame: ClipFrame | undefined,
  change: ClipChange | undefined
) {
  if (frame === undefined) {
    return "not in this version";
  }
  const timeline = clipTimeline(track.frames);
  let words = feetWords(frame);
  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- Every other change is about how the frame stands.
  switch (change?.type) {
    case "duration": {
      words = `${frame.durationMs} ms`;
      break;
    }
    case "hidden":
    case "shown": {
      words = frame.hidden ? "hidden" : "plays";
      break;
    }
    case "moved": {
      words = frame.hidden
        ? "hidden"
        : `plays ${timeline.placeOf(frame.id)} of ${timeline.playing.length}`;
      break;
    }
    case "pivot": {
      words = `pivot ${at(frame.pivot)}`;
      break;
    }
    case "plays": {
      words = track.plays === "loop" ? "repeats" : "plays once";
      break;
    }
    default:
  }
  return `F${frame.id} · ${words}`;
}

/** Both tracks on one canvas, so their pivots and ground lines meet. */
export function sharedCanvas(a: ClipTrack, b: ClipTrack) {
  const left = Math.max(a.root.x, b.root.x);
  const top = Math.max(a.root.y, b.root.y);
  const right = Math.max(a.canvas.width - a.root.x, b.canvas.width - b.root.x);
  const bottom = Math.max(
    a.canvas.height - a.root.y,
    b.canvas.height - b.root.y
  );
  return {
    canvas: { width: left + right, height: top + bottom },
    groundY: top,
    place: (track: ClipTrack, frame: ClipFrame): ClipFrame => ({
      ...frame,
      position: {
        x: frame.position.x + left - track.root.x,
        y: frame.position.y + top - track.root.y,
      },
    }),
  };
}

/** What the next Revision will hold, read from the edited track. */
export function approvalFacts({ edit }: Pick<ClipDocument, "edit">) {
  const playing = edit.frames.filter(({ hidden }) => !hidden);
  const count = playing.length;
  const pivots = [
    ...Map.groupBy(playing, ({ pivot }) => at(pivot)).entries(),
  ].toSorted(([, a], [, b]) => b.length - a.length);
  const [pivot, same] = pivots[0] ?? ["", []];
  const off = playing.filter(({ feet }) => feet !== 0);
  const [first] = off;
  let feet = "all feet on it";
  if (first !== undefined) {
    feet =
      off.length === 1
        ? `F${first.id} ${feetWords(first).replace("feet ", "")}`
        : `${off.length > 3 ? `${off.length} frames` : joinLabels(off.map(({ id }) => `F${id}`))} off it`;
  }
  const frames = `${count} ${count === 1 ? "frame" : "frames"}`;
  return [
    { label: "Order", value: playing.map(({ id }) => `F${id}`).join(" ") },
    {
      label: edit.plays === "loop" ? "Loop" : "Once",
      value: `${frames} · ${edit.lengthMs} ms`,
    },
    {
      label: "Pivots",
      value:
        same.length === count
          ? `${pivot} in all ${count}`
          : `${pivot} in ${same.length} of ${count}`,
    },
    { label: "Ground", value: `y ${edit.groundY}, ${feet}` },
  ];
}
