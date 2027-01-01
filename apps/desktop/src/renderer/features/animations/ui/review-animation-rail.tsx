import type { GenerationJob } from "@gameartcraft/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";

import { slotCandidate } from "../../jobs/ui/job-view-model";
import type { JobsContext } from "../../jobs/ui/workspace/types";
import {
  AnimationRail,
  animationJobEntry,
  animationRailJobs,
  viewsForReference,
} from "./animation-rail";
import { useApprovedClips } from "./clip-editor/use-clip-document";
import { clipStatus, poseStates } from "./clip-frame-state";
import { clipReference } from "./clip-reference";
import { clipDisplayName } from "./motion-presets";

/** What the open clip still needs. Its frames are already loaded for review. */
function useOpenClipStatus(
  ctx: JobsContext,
  listing: GenerationJob[],
  jobId: string | undefined,
  savedResultId: string | undefined
) {
  const slot = listing.find(({ id }) => id === jobId)?.slots[0];
  const resultId = savedResultId ?? (slot && slotCandidate(slot)?.resultId);
  const identity =
    jobId === undefined || resultId === undefined
      ? undefined
      : { projectId: ctx.projectId, jobId, resultId };
  const clip = useQuery(
    ctx.jobs.clipPreview.queryOptions({
      input: identity ?? skipToken,
      retry: false,
      networkMode: "always",
    })
  );
  return identity && clip.data
    ? clipStatus(clip.data, poseStates(clip.data, identity, listing))
    : undefined;
}

export function ReviewAnimationRail({
  ctx,
  revisionId,
  listing,
  selectedJobId,
  selectedResultId,
  openJob,
  openSaved,
  openMotionComposer,
  openReference,
}: {
  ctx: JobsContext;
  revisionId: string;
  listing?: GenerationJob[];
  selectedJobId?: string;
  selectedResultId?: string;
  openJob: (id: string) => void;
  openSaved: (id: string) => void;
  openMotionComposer?: (id: string) => void;
  openReference?: (id: string) => void;
}) {
  const reference = useQuery(
    ctx.jobs.referencePreview.queryOptions({
      input: revisionId ? { projectId: ctx.projectId, revisionId } : skipToken,
      retry: false,
      networkMode: "always",
    })
  );
  const source = clipReference(ctx.generationRecords, revisionId);
  const jobs = animationRailJobs(listing ?? [], revisionId);
  const liveIds = new Set(jobs.map(({ id }) => id));
  const saved = (ctx.generationRecords ?? []).flatMap(({ clip, resultId }) =>
    clip?.referenceRevisionId === revisionId &&
    (!liveIds.has(clip.jobId) || resultId === selectedResultId)
      ? [
          {
            id: resultId,
            name: clipDisplayName(clip.title),
            detail: `${clip.plays ?? "loop"} · ${clip.frames ?? 8} frames`,
            status: "Saved",
            ready: true,
            jobId: clip.jobId,
          },
        ]
      : []
  );
  const savedIds = new Set(saved.map(({ jobId }) => jobId));
  const status = useOpenClipStatus(
    ctx,
    listing ?? [],
    selectedJobId ?? saved.find(({ id }) => id === selectedResultId)?.jobId,
    selectedResultId
  );
  const approved = useApprovedClips(ctx.clips, ctx.projectId);
  const entries = [
    ...jobs
      .filter(({ id }) => !savedIds.has(id))
      .map((job) => ({ ...animationJobEntry(job), jobId: job.id })),
    ...saved,
  ].map(({ jobId, ...entry }) => {
    if (status && entry.id === (selectedResultId ?? selectedJobId)) {
      return { ...entry, status: status.label, tone: status.tone };
    }
    const asset = approved.get(jobId);
    return asset
      ? {
          ...entry,
          name: clipDisplayName(asset.name),
          status: `R${asset.active.number}`,
        }
      : entry;
  });
  return (
    <AnimationRail
      reference={{
        name: source?.name ?? "Approved Revision",
        detail: source ? `${source.revision} · ${source.size}` : undefined,
        data: reference.data,
      }}
      character={{
        openViews: viewsForReference(
          ctx.generationRecords,
          revisionId,
          ctx.openViews
        ),
        openOverview:
          source && openReference
            ? () => {
                openReference(revisionId);
              }
            : undefined,
      }}
      entries={entries}
      selectedId={selectedResultId ?? selectedJobId}
      open={(id) => {
        if (liveIds.has(id)) {
          openJob(id);
        } else {
          openSaved(id);
        }
      }}
      newAnimation={
        openMotionComposer &&
        (() => {
          openMotionComposer(revisionId);
        })
      }
    />
  );
}
