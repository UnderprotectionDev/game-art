import { motionReplacement } from "@gameartcraft/contracts";
import type {
  ClipPreview,
  ClipReviewEditInput,
  ClipTarget,
  GenerationJob,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  skipToken,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";

import { shortId } from "../../editor/ui/workspace/editor-env";
import { useCandidateImage } from "../../generation/ui/components/generation-stage-preview";
import {
  clipPreviewReads,
  jobErrorMessage,
  sheetUnusable,
} from "../../jobs/ui/job-queries";
import type { JobsContext } from "../../jobs/ui/workspace/types";
import { approvedLabel } from "./approved-clip";
import { comparableClips } from "./clip-editor/comparable-clips";
import { useApprovedClips } from "./clip-editor/use-clip-document";
import { poseLabel, poseStates } from "./clip-frame-state";
import type { ClipIdentity, PoseState } from "./clip-frame-state";
import { ClipHeader } from "./clip-header";
import type { ClipHeading } from "./clip-header";
import { ClipPlayer } from "./clip-player";
import { clipReference } from "./clip-reference";
import type { ClipReferenceView } from "./frame-inspector";
import { PoseReplacementReview, resultOf } from "./pose-replacement-review";

import "./clip-review.css";

function SourceSheet({
  clip,
  states,
  resultId,
}: {
  clip: ClipPreview;
  states: readonly PoseState[];
  resultId: string;
}) {
  return (
    <figure className="clip-sheet">
      <div className="clip-source-grid">
        <img alt="Source sheet with four cell boundaries" src={clip.sheet} />
        <ol className="clip-sheet-cells" aria-label="Sheet cells">
          {clip.poses.map((pose, index) => {
            const kind = states[index]?.kind ?? "ready";
            return (
              <li key={index} data-state={kind}>
                <span>
                  {poseLabel(clip.playbackCells, index)}
                  {pose === null && " · Missing"}
                  {kind === "marked" && " · Review"}
                  {kind === "failed" && " · redraw failed"}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <figcaption>
        {shortId("SRC", resultId)} · 2 × 2 cells · one pose each
      </figcaption>
    </figure>
  );
}

function ReferenceFigure({ reference }: { reference: ClipReferenceView }) {
  return (
    <figure className="clip-reference">
      {reference.data !== undefined && (
        <img alt="Approved character Revision" src={reference.data} />
      )}
      {reference.failed && (
        <p role="alert">Approved Revision preview unavailable.</p>
      )}
      <figcaption>
        <strong>{reference.name}</strong>
        <span>{reference.revision ?? "Approved Revision"}</span>
      </figcaption>
    </figure>
  );
}

/** The redrawn poses that wait for a decision, for the frame strip. The frame
 * inspector reads the same cached previews. */
function useNewPoses(
  { jobs }: JobsContext,
  identity: ClipIdentity,
  states: readonly PoseState[]
) {
  return useQueries({
    queries: states.map(({ kind, job }) => {
      const result = kind === "new" && job ? resultOf(job) : undefined;
      return jobs.clipPreview.queryOptions({
        input:
          result === undefined
            ? skipToken
            : { ...identity, replacement: result },
        networkMode: "always",
        retry: false,
      });
    }),
  }).map(({ data }) => data?.replacement?.generated.png);
}

function clipStep(
  open: ((target: ClipTarget) => void) | undefined,
  target: ClipTarget | undefined
) {
  return (
    open &&
    target &&
    (() => {
      open(target);
    })
  );
}

/** What a clip without open frames is ready for. */
function NextStep({
  approved,
  onEdit,
  onApprove,
  onGodot,
}: {
  approved: boolean;
  onEdit: () => void;
  onApprove?: () => void;
  onGodot?: () => void;
}) {
  return (
    <div className="clip-inspector-footer">
      {approved
        ? onGodot && (
            <Button type="button" onClick={onGodot}>
              Deliver to Godot…
            </Button>
          )
        : onApprove && (
            <Button type="button" onClick={onApprove}>
              Approve clip…
            </Button>
          )}
      <Button type="button" variant="secondary" onClick={onEdit}>
        {approved ? "Edit clip" : "Continue to clip edit"}
      </Button>
    </div>
  );
}

function MotionReview({
  clip,
  ctx,
  identity,
  listing,
  openedReplacement,
  reference,
  heading,
  notices,
  openDetail,
}: {
  clip: ClipPreview;
  ctx: JobsContext;
  identity: ClipIdentity;
  listing: GenerationJob[];
  openedReplacement?: GenerationJob;
  reference: ClipReferenceView;
  heading: ClipHeading;
  notices?: ReactNode;
  openDetail?: (jobId: string) => void;
}) {
  const { jobId, resultId } = identity;
  const comparable = comparableClips(identity, listing, ctx.generationRecords);
  const approved = useApprovedClips(ctx.clips, ctx.projectId).get(jobId);
  const candidate: ClipTarget = { kind: "candidate", jobId, resultId };
  const decided: ClipTarget | undefined = approved && {
    kind: "asset",
    assetId: approved.assetId,
  };
  const { openClip } = ctx;
  const editClip =
    openClip &&
    (() => {
      openClip(decided ?? candidate);
    });
  const queries = useQueryClient();
  const previewKey = ctx.jobs.clipPreview.queryKey({ input: identity });
  const edit = useMutation(
    ctx.jobs.editClipReview.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: (updated) => {
        queries.setQueryData(previewKey, updated);
        // An open clip editor may show a picture this just replaced.
        if (ctx.clips) {
          void queries.invalidateQueries({ queryKey: ctx.clips.key() });
        }
      },
      onError: async () => {
        await queries.invalidateQueries({ queryKey: previewKey, exact: true });
      },
    })
  );
  const editReview = async (action: ClipReviewEditInput["action"]) =>
    await edit.mutateAsync({ clip: identity, action });
  const states = poseStates(clip, identity, listing);
  const newPoses = useNewPoses(ctx, identity, states);
  const initialPose = motionReplacement(
    openedReplacement?.request.motion
  )?.pose;
  // Decided once: a redraw sent from here must not turn the opened one into
  // history while the user is still working on it.
  const [historical, setHistorical] = useState(
    () =>
      initialPose !== undefined &&
      states[initialPose]?.job?.id !== openedReplacement?.id
  );
  return (
    <section className="clip-motion-review" aria-label="Motion review">
      <ClipPlayer
        poses={clip.poses}
        size={clip.size}
        playbackCells={clip.playbackCells}
        plays={clip.plays}
        keyframes={clip.keyframes}
        states={states}
        newPoses={newPoses}
        initialPose={initialPose}
        heading={{
          ...heading,
          approved:
            approved && editClip
              ? {
                  label: approvedLabel(approved),
                  edited: approved.edited,
                  open: editClip,
                }
              : undefined,
          compare:
            ctx.compareClips && comparable.length > 1
              ? () => {
                  ctx.compareClips?.(comparable);
                }
              : undefined,
        }}
        notices={
          <>
            {notices}
            {edit.isError && (
              <p role="alert" className="jobs-alert">
                {jobErrorMessage(
                  edit.error,
                  "Could not confirm the clip review change."
                )}
              </p>
            )}
          </>
        }
        sheet={
          <SourceSheet
            clip={clip}
            states={states}
            resultId={identity.resultId}
          />
        }
        overview={
          <>
            <ReferenceFigure reference={reference} />
            {editClip && states.every(({ kind }) => kind === "ready") && (
              <NextStep
                approved={approved !== undefined}
                onEdit={editClip}
                onApprove={clipStep(ctx.approveClip, candidate)}
                onGodot={clipStep(ctx.openClipGodot, decided)}
              />
            )}
          </>
        }
        renderPausedControls={(pose, controls) => (
          <PoseReplacementReview
            key={pose}
            inspection={{
              clip,
              ctx,
              identity,
              reference,
              states,
              pose,
              controls,
              editPending: edit.isPending,
              editReview,
              openDetail,
              editClip,
            }}
            openedReplacement={openedReplacement}
            historical={historical}
            showLatest={() => {
              setHistorical(false);
            }}
          />
        )}
      />
    </section>
  );
}

/** What is left to do with a sheet no clip can be cut from. */
function UnusableSheet({
  ctx,
  job,
  resultId,
  title,
}: {
  ctx: JobsContext;
  job?: GenerationJob;
  resultId: string;
  title: string;
}) {
  const { changeSetAside, reuseRequest } = ctx;
  const aside = ctx.setAside.has(resultId);
  return (
    <div className="clip-unusable">
      {job && reuseRequest && (
        <Button
          type="button"
          onClick={() => {
            reuseRequest(job);
          }}
        >
          Draw {title} again…
        </Button>
      )}
      {changeSetAside && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            changeSetAside([resultId], !aside);
          }}
        >
          {aside ? "Bring back" : "Set aside"}
        </Button>
      )}
      {job && reuseRequest && (
        <p>
          Opens Generate with the same motion. Nothing is sent until you press
          Generate.
        </p>
      )}
    </div>
  );
}

export function ClipReview({
  ctx,
  jobId,
  resultId,
  listing,
  openedReplacement,
  heading,
  notices,
  openDetail,
}: {
  ctx: JobsContext;
  jobId: string;
  resultId: string;
  listing: GenerationJob[];
  openedReplacement?: GenerationJob;
  heading: ClipHeading;
  notices?: ReactNode;
  openDetail?: (jobId: string) => void;
}) {
  const identity = { projectId: ctx.projectId, jobId, resultId };
  const clip = useQuery(
    ctx.jobs.clipPreview.queryOptions({
      input: identity,
      ...clipPreviewReads,
    })
  );
  const fallbackSheet = useCandidateImage(
    ctx.jobs,
    ctx.projectId,
    jobId,
    clip.isError ? { resultId } : undefined
  );
  const revisionId = clip.data?.referenceRevisionId;
  const reference = useQuery(
    ctx.jobs.referencePreview.queryOptions({
      input:
        revisionId === undefined
          ? skipToken
          : { projectId: ctx.projectId, revisionId },
      retry: false,
      networkMode: "always",
    })
  );
  if (clip.data) {
    const source =
      revisionId === undefined
        ? null
        : clipReference(ctx.generationRecords, revisionId);
    return (
      <MotionReview
        key={openedReplacement?.id ?? resultId}
        clip={clip.data}
        ctx={ctx}
        identity={identity}
        listing={listing}
        openedReplacement={openedReplacement}
        reference={{
          data: reference.data,
          failed: reference.isError,
          name: source?.name ?? "the approved Revision",
          revision: source?.revision,
        }}
        heading={heading}
        notices={notices}
        openDetail={openDetail}
      />
    );
  }
  const unusable = sheetUnusable(clip.error);
  return (
    <div className="clip-main">
      {notices}
      <ClipHeader
        heading={
          unusable
            ? {
                ...heading,
                kind: "can’t be used",
                help: "The AI’s sheet has no four separate poses, so there is no clip to play.",
              }
            : heading
        }
      />
      {clip.isPending && <output>Checking sheet and extracting poses…</output>}
      {clip.isError && (
        <p role="alert" className="jobs-alert">
          {jobErrorMessage(clip.error, "Clip preview unavailable.")}
        </p>
      )}
      {unusable && (
        <UnusableSheet
          ctx={ctx}
          job={listing.find(({ id }) => id === jobId)}
          resultId={resultId}
          title={heading.title}
        />
      )}
      {clip.isError && fallbackSheet.data !== undefined && (
        <div className="clip-scene" data-view="sheet">
          <div className="clip-sheet">
            <div className="clip-source-grid">
              <img
                alt="Source sheet with four cell boundaries"
                src={fallbackSheet.data}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
