import type {
  ApproveDirectionClipInput,
  ClipDirection,
  DirectionClip,
  RejectDirectionClipInput,
  ViewRejection,
} from "@gameartcraft/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../../ipc/client";
import {
  clipListQuery,
  useOpenedClip,
} from "../../../animations/ui/clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "../../../animations/ui/clip-editor/use-clip-document";
import { jobListOptions } from "../../../jobs/ui/job-queries";
import type { JobsContext } from "../../../jobs/ui/workspace/types";
import { directionErrorCode } from "../clips/clip-errors";
import { useAnswers } from "../views/view-review-inspector";
import {
  refreshAfterDecision,
  viewQuestions,
} from "../views/view-review-model";
import type { ReviewState } from "../views/view-review-pictures";
import { clipItems, reviewedSubject } from "./direction-model";

export interface ReviewedClip {
  jobId: string;
  resultId: string;
  direction: ClipDirection;
}

/** What the review reads and writes. */
export interface ReviewCore {
  ctx: JobsContext;
  characters: CoreQueryUtils["characters"];
  clips: ClipsQueryUtils;
}

/** Every clip of the reviewed action, as the project has them now. */
function useActionClips(
  { ctx, characters }: ReviewCore,
  { action, view }: ClipDirection
) {
  const query = useQuery(
    characters.clips.queryOptions({
      input: { projectId: ctx.projectId, assetId: view.characterAssetId },
      networkMode: "always",
      retry: false,
    })
  );
  const clips =
    query.data?.actions.find((item) => item.action === action)?.clips ?? [];
  return {
    query,
    items: clipItems(clips),
    saved: clips.find(({ facing }) => facing === view.facing),
  };
}

function useDecision(
  { ctx, characters, clips }: ReviewCore,
  target: { projectId: string; jobId: string; resultId: string },
  /** The core knows another clip than the one on screen. */
  onChanged: () => void
) {
  const queries = useQueryClient();
  const refresh = async () => {
    await Promise.all([
      refreshAfterDecision(queries),
      queries.invalidateQueries({ queryKey: clips.key() }),
      queries.invalidateQueries({
        queryKey: jobListOptions(ctx.jobs, ctx.projectId).queryKey,
      }),
    ]);
  };
  const settled = {
    networkMode: "always",
    retry: false,
    onSuccess: refresh,
    onError: async (error: Error) => {
      const code = directionErrorCode(error);
      if (code === "CLIP_CHANGED" || code === "REVIEW_INCOMPLETE") {
        onChanged();
      }
      if (code === "CLIP_CHANGED" || code === "ALREADY_APPROVED") {
        await refresh();
      }
    },
  } as const;
  const approve = useMutation({
    ...settled,
    mutationFn: async (
      seen: Pick<
        ApproveDirectionClipInput,
        "version" | "answers" | "operationId"
      >
    ) => await characters.approveClip.call({ ...target, ...seen }),
  });
  const reject = useMutation({
    ...settled,
    mutationFn: async (rejection: RejectDirectionClipInput["rejection"]) =>
      await characters.rejectClip.call({ ...target, rejection }),
  });
  return {
    reject,
    approve,
    /** An approval that may have been saved is asked for again, not repeated. */
    approveSeen: (
      seen: Pick<ApproveDirectionClipInput, "version" | "answers">
    ) => {
      const last = approve.variables;
      const again =
        last?.version === seen.version &&
        directionErrorCode(approve.error) !== "ACTION_CONFLICT";
      reject.reset();
      approve.mutate({
        ...seen,
        operationId: again ? last.operationId : crypto.randomUUID(),
      });
    },
  };
}

/** What was decided about this clip, and what took its place. */
function reviewStanding(
  { resultId }: ReviewedClip,
  { query, saved }: ReturnType<typeof useActionClips>,
  approved: boolean,
  putAway: boolean
) {
  const pending = saved?.pending ?? undefined;
  const own = pending?.resultId === resultId ? pending : undefined;
  if (approved) {
    return { state: "approved" as const };
  }
  return {
    state:
      putAway || own?.state === "rejected"
        ? ("rejected" as const)
        : ("new" as const),
    rejection: own?.state === "rejected" ? own.rejection : undefined,
    /** The saved list knows a newer clip. While it is read again, it may not
     * know this one yet. */
    replacedBy:
      query.isSuccess && !query.isFetching && own === undefined
        ? saved
        : undefined,
  };
}

/** The unapproved edit an approval of this direction's redraw drops. */
function useDroppedEdit(
  { ctx, clips }: ReviewCore,
  approvedAssetId: string | undefined
) {
  const list = useQuery({
    ...clipListQuery(clips, ctx.projectId),
    enabled: approvedAssetId !== undefined,
  });
  return list.data?.clips.find(
    ({ assetId, edited }) => edited && assetId === approvedAssetId
  );
}

/** What the project says about this clip now. */
export function useDirectionReview(core: ReviewCore, clip: ReviewedClip) {
  const { ctx, clips } = core;
  const { projectId } = ctx;
  const { jobId, resultId, direction } = clip;
  const opened = useOpenedClip(clips, projectId, {
    kind: "candidate",
    jobId,
    resultId,
  });
  const document = opened.data?.document;
  const action = useActionClips(core, direction);
  const answers = useAnswers(
    document && reviewedSubject(document),
    viewQuestions(direction.view).length
  );
  const decision = useDecision(core, { projectId, jobId, resultId }, () => {
    answers.reset();
  });
  const { approve, reject } = decision;
  const approved = approve.isSuccess || document?.target.kind === "asset";
  const standing: {
    state: ReviewState;
    rejection?: ViewRejection | null;
    replacedBy?: DirectionClip;
  } = reviewStanding(
    clip,
    action,
    approved,
    ctx.setAside.has(resultId) || reject.isSuccess
  );
  const droppedEdit = useDroppedEdit(
    core,
    action.saved?.approved?.assetId ?? undefined
  );
  return {
    opened,
    document,
    action,
    answers,
    ...decision,
    ...standing,
    rejection: standing.rejection ?? reject.data,
    droppedEdit: standing.state === "new" ? droppedEdit : undefined,
  };
}
export type DirectionReviewModel = ReturnType<typeof useDirectionReview>;
