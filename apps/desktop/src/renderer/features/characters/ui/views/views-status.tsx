import { CheckIcon, XIcon } from "lucide-react";

import type { ViewTile } from "./view-tiles";

export const stateWords: Record<ViewTile["state"], string> = {
  approved: "Approved",
  inReview: "In review",
  rejected: "Set aside",
  failed: "Not made",
  making: "Making",
  missing: "Not made yet",
};

export function ViewStatus({ state }: { state: ViewTile["state"] }) {
  return (
    <span className="views-status" data-state={state}>
      {state === "approved" && (
        <CheckIcon size={13} strokeWidth={2.8} aria-hidden="true" />
      )}
      {(state === "rejected" || state === "failed") && (
        <XIcon size={13} strokeWidth={2.8} aria-hidden="true" />
      )}
      {state === "inReview" && <i aria-hidden="true" />}
      {stateWords[state]}
    </span>
  );
}
