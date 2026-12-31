import type { Store } from "@tanstack/react-store";

export interface ReviewState {
  /** Undefined until the user picks one. */
  chosen?: string;
  checker: boolean;
  /** The room of one Candidate's panes. */
  stage: { width: number; height: number };
}
export type ReviewStore = Store<ReviewState>;

export const initialReview: ReviewState = {
  checker: false,
  stage: { width: 0, height: 0 },
};
