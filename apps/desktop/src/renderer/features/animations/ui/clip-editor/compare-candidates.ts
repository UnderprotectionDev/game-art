import type { ClipTarget, OpenedClip } from "@gameartcraft/contracts";
import { useQueries } from "@tanstack/react-query";

import { shortId } from "../../../editor/ui/workspace/editor-env";
import type { OpenCandidate } from "./compare-inspector";
import { trackFacts } from "./loop-stage";
import { clipErrorMessage, clipQuery, targetId } from "./use-clip-document";
import type { ClipsQueryUtils } from "./use-clip-document";

/** A candidate on screen: open, still opening, or not readable. */
export interface Candidate {
  id: string;
  name: string;
  target: ClipTarget;
  open?: OpenCandidate;
  /** Why it didn't open. */
  problem?: string;
  retrying: boolean;
  retry: () => void;
}

/** What the user would edit, and whether it was approved before. */
export function clipState({ base, changes }: OpenedClip["document"]) {
  const approved =
    base.revision === null
      ? "not approved"
      : `R${base.revision.number} approved`;
  return changes.length === 0 ? approved : `${approved}, edited`;
}

function openCandidate(
  id: string,
  name: string,
  target: ClipTarget,
  { document, pictures }: OpenedClip
): OpenCandidate {
  const touched =
    document.base.revision !== null || document.changes.length > 0;
  return {
    id,
    target,
    document,
    side: {
      id,
      name,
      detail: `${trackFacts(document.edit)}${touched ? ` · ${clipState(document)}` : ""}`,
      track: document.edit,
      pictures,
    },
  };
}

export function useCandidates({
  clips,
  projectId,
  targets,
}: {
  clips: ClipsQueryUtils;
  projectId: string;
  targets: readonly ClipTarget[];
}): Candidate[] {
  const queries = useQueries({
    queries: targets.map((target) => clipQuery(clips, projectId, target)),
  });
  return targets.map((target, index) => {
    const id = targetId(target);
    const name = shortId(target.kind === "asset" ? "A" : "C", id);
    const query = queries[index];
    return {
      id,
      name,
      target,
      open: query?.data && openCandidate(id, name, target, query.data),
      problem:
        query?.data === undefined && query?.isError
          ? clipErrorMessage(query.error, "The clip can’t be read.")
          : undefined,
      retrying: query?.isFetching ?? false,
      retry: () => {
        void query?.refetch();
      },
    };
  });
}
