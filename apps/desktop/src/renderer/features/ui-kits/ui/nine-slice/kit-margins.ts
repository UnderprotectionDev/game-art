import type { NineSliceMargins, UiKitPiece } from "@gameartcraft/contracts";
import { skipToken, useQueries } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../../ipc/client";
import type { RevisionEntry } from "../../../candidates/ui/import-session";
import { sameSettings } from "../../store/nine-slice-store";
import type { SlicePiece } from "../../store/nine-slice-store";
import { kitPieces } from "../kit-layout";

export type ApprovedPieces = ReadonlyMap<UiKitPiece, RevisionEntry>;

const buttonStates = ["ready", "waiting", "unavailable"] as const;
export const slicedPieces = ["panel", ...buttonStates] as const;

export function slicePieceOf(piece: UiKitPiece): SlicePiece | undefined {
  if (piece === "panel") {
    return "panel";
  }
  return buttonStates.some((state) => state === piece) ? "button" : undefined;
}

/** The approved pictures that share one set of margins. */
export function approvedSlices(approved: ApprovedPieces, piece: SlicePiece) {
  return (piece === "panel" ? (["panel"] as const) : buttonStates).flatMap(
    (part) => {
      const entry = approved.get(part);
      return entry ? [{ name: kitPieces[part], entry }] : [];
    }
  );
}

export function marginsOptions(
  uiKits: Pick<CoreQueryUtils["uiKits"], "margins">,
  projectId: string,
  revisionIds: readonly string[]
) {
  return uiKits.margins.queryOptions({
    input:
      revisionIds.length === 0
        ? skipToken
        : { projectId, revisionIds: [...revisionIds] },
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}

/** What is saved for each approved Revision of a kit. */
export function useSavedMargins(
  uiKits: Pick<CoreQueryUtils["uiKits"], "margins">,
  projectId: string,
  approved: ApprovedPieces
) {
  const pieces = slicedPieces.flatMap((piece) => {
    const entry = approved.get(piece);
    return entry
      ? [{ piece, revisionId: entry.approvedRevision.revisionId }]
      : [];
  });
  const answers = useQueries({
    queries: pieces.map(({ revisionId }) =>
      marginsOptions(uiKits, projectId, [revisionId])
    ),
  });
  const byPiece = new Map<UiKitPiece, NineSliceMargins>(
    pieces.flatMap(({ piece }, index) => {
      const margins = answers[index]?.data;
      return margins ? [[piece, margins] as const] : [];
    })
  );
  const states = pieces.filter(({ piece }) => piece !== "panel");
  const saved = states.map(({ piece }) => byPiece.get(piece)?.saved ?? null);
  const [first = null] = saved;
  return {
    byPiece,
    panel: byPiece.get("panel")?.saved ?? null,
    /** Null until every approved state has the same margins. */
    button:
      first !== null &&
      saved.every((other) => other !== null && sameSettings(first, other))
        ? first
        : null,
    states: states.length,
    pending: answers.some(({ isPending }) => isPending),
    failed: answers.some(({ isError }) => isError),
  };
}
