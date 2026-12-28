import { useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";

import { activeChange, changedFrame } from "../../store/clip-approval";
import { useClipEditor, useClipPlayback } from "./clip-editor-env";

/** What the approval review shows, while it is open. */
export interface ReviewState {
  view: "before" | "after" | "split";
  /** Index of the picked change. */
  picked?: number;
  /** Asks for the name of a separate Asset. */
  separate: boolean;
}
export type ReviewStore = Store<ReviewState>;

/** The change and the frame both sides stand on. */
export function useReviewed(review: ReviewStore) {
  const { document } = useClipEditor();
  const { shown } = useClipPlayback();
  const picked = useSelector(review, (state) => state.picked);
  const active = activeChange(document.changes, picked, shown?.id);
  const change = active === undefined ? undefined : document.changes[active];
  return {
    active,
    change,
    frame: change?.type === "deleted" ? changedFrame(change) : shown?.id,
  };
}
