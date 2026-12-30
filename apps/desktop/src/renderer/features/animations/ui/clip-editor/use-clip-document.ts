import { clipErrors } from "@gameartcraft/contracts";
import type {
  ApproveClipInput,
  ClipAction,
  ClipAsset,
  ClipDocument,
  ClipList,
  ClipTarget,
  EditClipInput,
  OpenedClip,
  SpriteSheetInput,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import {
  skipToken,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { Mutation } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../../ipc/client";

export type ClipsQueryUtils = CoreQueryUtils["clips"];

export function clipErrorMessage(error: unknown, fallback: string) {
  const known = Object.entries(clipErrors).find(
    ([code]) => error instanceof ORPCError && error.code === code
  );
  return known?.[1].message ?? fallback;
}

export function targetId(target: ClipTarget) {
  return target.kind === "asset" ? target.assetId : target.resultId;
}

export function clipQuery(
  clips: ClipsQueryUtils,
  projectId: string,
  target: ClipTarget,
  revisionId?: string
) {
  return clips.open.queryOptions({
    input:
      revisionId === undefined
        ? { projectId, target }
        : { projectId, target, revisionId },
    networkMode: "always",
    retry: false,
    // Only this editor changes the document, and every edit returns it. A
    // later visit reads it again, as clip review may have replaced a picture.
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
}

/** The sprite sheet of an approved clip. Reading it writes the file. */
export function spriteSheetQuery(
  clips: ClipsQueryUtils,
  input: SpriteSheetInput
) {
  return clips.spriteSheet.queryOptions({
    input,
    networkMode: "always",
    retry: false,
    // Packed once per visit: the working edit it reports may change between.
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
}

/** The approved clips of a project, for lists outside the editor. */
export function clipListQuery(clips: ClipsQueryUtils, projectId: string) {
  return clips.list.queryOptions({
    input: { projectId },
    networkMode: "always",
    retry: false,
  });
}

const noClips: readonly ClipAsset[] = [];

/** The approved clip each generated clip became, by the generated clip's Job.
 * Assets approved apart from one are clips of their own. */
export function useApprovedClips(
  clips: ClipsQueryUtils | undefined,
  projectId: string
): ReadonlyMap<string, ClipAsset> {
  const { data } = useQuery<ClipList>(
    clips
      ? clipListQuery(clips, projectId)
      : { queryKey: ["approved-clips", projectId], queryFn: skipToken }
  );
  return new Map(
    (data?.clips ?? noClips)
      .filter(({ separate }) => !separate)
      .map((clip) => [clip.origin.jobId, clip])
  );
}

function missesPicture(
  { base, previous, edit }: ClipDocument,
  opened: OpenedClip
) {
  return [base, edit, ...(previous ? [previous] : [])].some(({ frames }) =>
    frames.some(({ picture }) => opened.pictures[picture] === undefined)
  );
}

/** Puts a returned document in the cache, under the name it was opened with
 * and under its own once it became an Asset. */
function useWriteDocument(
  clips: ClipsQueryUtils,
  projectId: string,
  opened: ClipTarget
) {
  const queries = useQueryClient();
  return (document: ClipDocument, separate = false) => {
    const from = clipQuery(clips, projectId, opened).queryKey;
    const current = queries.getQueryData(from);
    if (current === undefined) {
      return;
    }
    const own = clipQuery(clips, projectId, document.target).queryKey;
    const next = { ...current, document };
    queries.setQueryData(own, next);
    if (!separate) {
      queries.setQueryData(from, next);
    }
    const changed = separate ? [from] : [];
    if (missesPicture(document, current)) {
      changed.push(own, ...(separate ? [] : [from]));
    }
    for (const queryKey of changed) {
      void queries.invalidateQueries({ queryKey, exact: true });
    }
  };
}

export interface ClipEditing {
  /** Sends one action. Actions run one at a time, in order. Resolves to the
   * new document, or to nothing when the core refused it. */
  act: (action: ClipAction) => Promise<ClipDocument | null>;
  /** The latest action still on its way. */
  pending?: ClipAction;
  /** The latest action, once it was answered. */
  settled?: ClipAction;
  /** Why the latest action changed nothing. */
  failure: Error | null;
}

export function useClipEditing(
  clips: ClipsQueryUtils,
  projectId: string,
  opened: ClipTarget,
  document: ClipDocument
): ClipEditing {
  const queries = useQueryClient();
  const write = useWriteDocument(clips, projectId, opened);
  const edit = useMutation(
    clips.edit.mutationOptions({
      networkMode: "always",
      retry: false,
      scope: { id: `clip-${targetId(opened)}` },
      onSuccess: (next) => {
        write(next);
        // Lists elsewhere say whether an approved clip was edited since.
        if (
          next.target.kind === "asset" &&
          next.changes.length > 0 !== document.changes.length > 0
        ) {
          void queries.invalidateQueries({
            queryKey: clipListQuery(clips, projectId).queryKey,
          });
        }
      },
    })
  );
  return {
    act: async (action) => {
      try {
        return await edit.mutateAsync({
          projectId,
          target: document.target,
          action,
        });
      } catch {
        // The bar names the reason; the document stays as it was.
        return null;
      }
    },
    pending: edit.isPending ? edit.variables.action : undefined,
    settled: edit.isPending ? undefined : edit.variables?.action,
    failure: edit.error,
  };
}

/** Approval writes the document it returns. An Asset made apart from an
 * approved clip opens by itself; the original keeps its Revision. */
export function useClipApproval({
  clips,
  projectId,
  opened,
  document,
  openTarget,
  onApproved,
}: {
  clips: ClipsQueryUtils;
  projectId: string;
  opened: ClipTarget;
  document: ClipDocument;
  openTarget: (target: ClipTarget) => void;
  onApproved?: () => void;
}) {
  const queries = useQueryClient();
  const write = useWriteDocument(clips, projectId, opened);
  const approval = useMutation(
    clips.approve.mutationOptions({
      networkMode: "always",
      retry: false,
      scope: { id: `clip-${targetId(opened)}` },
      onSuccess: (next, { as }) => {
        const separate = as.kind === "asset" && document.base.revision !== null;
        write(next, separate);
        void queries.invalidateQueries({
          queryKey: clipListQuery(clips, projectId).queryKey,
        });
        onApproved?.();
        if (separate) {
          openTarget(next.target);
        }
      },
    })
  );
  return {
    approval,
    /** Approves the version on screen. */
    approve: (
      input: Pick<ApproveClipInput, "as" | "operationId" | "reskinReview">
    ) => {
      approval.mutate({
        projectId,
        target: document.target,
        version: document.version,
        ...input,
      });
    },
  };
}

type ClipWrite = Mutation<
  ClipDocument,
  Error,
  EditClipInput | ApproveClipInput
>;

const wasNotWritten = ({ state: { data, error } }: ClipWrite) =>
  data
    ? data.unsaved !== null
    : error instanceof ORPCError &&
      (error.code === "DISK_FULL" || error.code === "WRITE_FAILED");

/** Whether the latest clip change of this project missed the disk. The next
 * one that is written ends it. */
export function useClipWriteFailed(
  clips: ClipsQueryUtils,
  projectId: string | null | undefined
) {
  const failures = useMutationState<boolean, ClipWrite>({
    filters: {
      mutationKey: clips.key({ type: "mutation" }),
      predicate: ({ state }) => state.status !== "pending",
    },
    select: (write) =>
      write.state.variables?.projectId === projectId && wasNotWritten(write),
  });
  return failures.at(-1) === true;
}

export function useOpenedClip(
  clips: ClipsQueryUtils,
  projectId: string,
  target: ClipTarget
) {
  return useQuery(clipQuery(clips, projectId, target));
}
