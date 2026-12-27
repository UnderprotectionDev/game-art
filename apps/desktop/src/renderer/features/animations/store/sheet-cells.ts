import type { ClipChange, ClipFrame, ClipTrack } from "@gameartcraft/contracts";

import { changeClause } from "./clip-changes";
import { joinLabels } from "./join-labels";

/** Hidden frames that would play between two cells of the sheet. */
interface SheetGap {
  /** The cell after them; the number of cells at the end. */
  at: number;
  frames: number[];
}

/** Which frame each cell holds and where hidden ones are missing. */
export function sheetCells(frames: readonly ClipFrame[]) {
  const cells: ClipFrame[] = [];
  const gaps: SheetGap[] = [];
  for (const frame of frames) {
    const last = gaps.at(-1);
    if (!frame.hidden) {
      cells.push(frame);
    } else if (last?.at === cells.length) {
      last.frames.push(frame.id);
    } else {
      gaps.push({ at: cells.length, frames: [frame.id] });
    }
  }
  return { cells, gaps };
}

/** Frame names in order, runs shortened: "F1–F4, F6–F8". */
export function frameRanges(ids: readonly number[]) {
  const runs: { first: number; last: number }[] = [];
  for (const id of ids) {
    const run = runs.at(-1);
    if (run !== undefined && id === run.last + 1) {
      run.last = id;
    } else {
      runs.push({ first: id, last: id });
    }
  }
  return runs.map(({ first, last }) =>
    first === last ? `F${first}` : `F${first}–F${last}`
  );
}

/** Says which frames have no cell and what that does to the order. */
export function hiddenNote(frames: readonly ClipFrame[], revision: string) {
  const { cells, gaps } = sheetCells(frames);
  const [gap] = gaps;
  if (gap === undefined) {
    return {
      title: "Every frame has a cell",
      text: `No frame is hidden in ${revision}, so none is left out.`,
    };
  }
  const names = frameRanges(gaps.flatMap((each) => each.frames));
  const one = gaps.length === 1 && gap.frames.length === 1;
  const inside = gap.at > 0 && gap.at < cells.length;
  let order = "the cells beside them follow each other";
  if (cells.length === 1) {
    order = `F${cells[0].id} is the only cell`;
  } else if (gaps.length === 1 && inside) {
    order = `F${cells[gap.at].id} follows F${cells[gap.at - 1].id}`;
  } else if (gaps.length === 1 && gap.at === 0) {
    order = `the sheet starts with F${cells[0].id}`;
  } else if (gaps.length === 1) {
    order = `the sheet ends with F${cells[gap.at - 1].id}`;
  }
  return {
    title: `${joinLabels(names)} ${one ? "has" : "have"} no cell`,
    text: `${one ? "It is" : "They are"} hidden in ${revision}, so ${order}.`,
  };
}

const namedChanges = 3;

/** Where the ground line is when a pivot far from the picture leaves it
 * outside the cell. */
export function groundOutside({
  canvas,
  root,
}: Pick<ClipTrack, "canvas" | "root">) {
  if (root.y < 0) {
    return `${-root.y} px above the cell`;
  }
  return root.y > canvas.height
    ? `${root.y - canvas.height} px below the cell`
    : undefined;
}

/** What the working edit holds beyond the active Revision, in a sentence. */
export function pendingNote(
  changes: readonly ClipChange[],
  { active, next }: { active: string; next: string }
) {
  const clauses = changes.map(changeClause);
  const named = clauses.slice(0, namedChanges);
  const more = clauses.length - named.length;
  const list = joinLabels(more > 0 ? [...named, `${more} more`] : named);
  const it = changes.length === 1 ? "it" : "them";
  return `${list.charAt(0).toUpperCase()}${list.slice(1)} after ${active}. Approve ${it} as ${next} to get a sheet with ${it}.`;
}

/** The first changed frame the clip still has. */
export function pendingFrame(
  changes: readonly ClipChange[],
  { frames }: Pick<ClipTrack, "frames">
) {
  return changes
    .flatMap((change) => ("frame" in change ? [change.frame] : []))
    .find((frame) => frames.some(({ id }) => id === frame));
}

/** A cell stays wide enough for its number and its time. */
const narrowest = 64;
/** A taller cell would push the stage off the screen. */
const tallest = 160;

/** Device pixels for one picture pixel in the strip: 1 wherever it fits. */
export function stripScale(
  { width, height }: { width: number; height: number },
  dpr: number
) {
  return height > tallest * dpr
    ? 1 / Math.ceil(height / (tallest * dpr))
    : Math.max(1, Math.ceil((narrowest * dpr) / width));
}

export function stripSize(scale: number) {
  if (scale === 1) {
    return "true size";
  }
  return scale > 1 ? `${scale}× size` : `1/${Math.round(1 / scale)} size`;
}
