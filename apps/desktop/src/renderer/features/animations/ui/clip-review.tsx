import type {
  ClipPreview,
  Candidate,
  ClipPreviewInput,
  ClipReviewEditInput,
  GenerationJob,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { useCandidateImage } from "../../generation/ui/components/generation-stage-preview";
import { jobErrorMessage } from "../../jobs/ui/job-queries";
import type { JobsContext } from "../../jobs/ui/workspace/types";
import { ClipPlayer } from "./clip-player";
import { PoseReplacementReview } from "./pose-replacement-review";

import "./clip-review.css";

type ClipIdentity = Omit<ClipPreviewInput, "replacement">;

function MotionReview({
  clip,
  ctx,
  identity,
  listing,
  initialPose,
  openedReplacement,
}: {
  clip: ClipPreview;
  ctx: JobsContext;
  identity: ClipIdentity;
  listing: GenerationJob[];
  initialPose?: number;
  openedReplacement?: GenerationJob;
}) {
  const queries = useQueryClient();
  const previewKey = ctx.jobs.clipPreview.queryKey({ input: identity });
  const edit = useMutation(
    ctx.jobs.editClipReview.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: (updated) => {
        queries.setQueryData(previewKey, updated);
      },
      onError: async () => {
        await queries.invalidateQueries({ queryKey: previewKey, exact: true });
      },
    })
  );
  const editReview = (action: ClipReviewEditInput["action"]) => {
    edit.mutate({ clip: identity, action });
  };
  return (
    <section aria-label="Motion review">
      <h3>Motion</h3>
      <ClipPlayer
        poses={clip.poses}
        playbackCells={clip.playbackCells}
        keyframes={clip.keyframes}
        initialPose={initialPose}
        renderPausedControls={(poseIndex) => (
          <>
            {clip.poses[poseIndex] && (
              <div>
                <Button
                  type="button"
                  variant="secondary"
                  aria-pressed={clip.keyframes[poseIndex] ?? false}
                  disabled={edit.isPending}
                  onClick={() => {
                    editReview({
                      type: "setKeyframe",
                      pose: poseIndex,
                      selected: !clip.keyframes[poseIndex],
                    });
                  }}
                >
                  Keyframe for pose {poseIndex + 1}
                </Button>
              </div>
            )}
            <PoseReplacementReview
              key={poseIndex}
              clip={clip}
              ctx={ctx}
              identity={identity}
              listing={listing}
              poseIndex={poseIndex}
              openedReplacement={
                poseIndex === initialPose ? openedReplacement : undefined
              }
              editPending={edit.isPending}
              editReview={editReview}
            />
          </>
        )}
      />
      {edit.isError && (
        <p role="alert">
          {jobErrorMessage(
            edit.error,
            "Could not confirm the clip review change."
          )}
        </p>
      )}
    </section>
  );
}

export function ClipReview({
  ctx,
  jobId,
  resultId,
  listing,
  openedReplacement,
  sheetCandidate,
}: {
  ctx: JobsContext;
  jobId: string;
  resultId: string;
  listing: GenerationJob[];
  openedReplacement?: GenerationJob;
  sheetCandidate?: Candidate;
}) {
  const identity = { projectId: ctx.projectId, jobId, resultId };
  const initialPose =
    typeof openedReplacement?.request.motion === "object"
      ? openedReplacement.request.motion.replacement.pose
      : undefined;
  const clip = useQuery(
    ctx.jobs.clipPreview.queryOptions({
      input: identity,
      retry: false,
      networkMode: "always",
    })
  );
  const fallbackSheet = useCandidateImage(
    ctx.jobs,
    ctx.projectId,
    jobId,
    clip.isError ? sheetCandidate : undefined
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
  return (
    <div className="clip-review">
      {clip.isPending && <output>Checking sheet and extracting poses…</output>}
      {clip.isError && (
        <p role="alert">
          {jobErrorMessage(clip.error, "Clip preview unavailable.")}
        </p>
      )}
      {clip.isError && fallbackSheet.data !== undefined && (
        <div className="clip-source-grid">
          <img
            alt="Source sheet with four cell boundaries"
            src={fallbackSheet.data}
          />
        </div>
      )}
      {clip.data && (
        <>
          <MotionReview
            key={openedReplacement?.id ?? resultId}
            clip={clip.data}
            ctx={ctx}
            identity={identity}
            listing={listing}
            initialPose={initialPose}
            openedReplacement={openedReplacement}
          />
          <section aria-label="Character identity review">
            <h3>Character identity</h3>
            <div className="clip-review-sources">
              <figure>
                {reference.data !== undefined && (
                  <img alt="Approved character Revision" src={reference.data} />
                )}
                {reference.isError && (
                  <p role="alert">Approved Revision preview unavailable.</p>
                )}
                <figcaption title={revisionId}>Approved Revision</figcaption>
              </figure>
              <figure>
                <div className="clip-source-grid">
                  <img
                    alt="Source sheet with four cell boundaries"
                    src={clip.data.sheet}
                  />
                </div>
                <figcaption>Source sheet</figcaption>
              </figure>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
