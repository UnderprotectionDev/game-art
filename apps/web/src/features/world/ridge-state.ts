import { createState } from "./state";

/** How the picture behind the glass is looked at. */
export type Pane = "Source" | "Wipe" | "Prepared";
export const PANES: Pane[] = ["Source", "Wipe", "Prepared"];

interface Glass {
  pane: Pane;
  /** Share the slider wiped; `null` leaves it to the scroll. */
  share: number | null;
}
/** What the panel asks of the mirror on the ridge. */
export const glass = createState<Glass>({ pane: "Wipe", share: null });
/** Share of the picture that sits on the grid by now, 0–1. */
export const settled = createState(0);

/** Distinct colours of each generated picture, and of its prepared sprite. */
export const COLOURS = [
  [46_768, 18],
  [38_160, 25],
  [24_682, 16],
  [30_331, 36],
] as const;
