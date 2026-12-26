import type {
  ClipPreview,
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
import { useEffect, useState } from "react";

import { useCandidateImage } from "../../generation/ui/components/generation-stage-preview";
import { jobErrorMessage } from "../../jobs/ui/job-queries";
import type { Candidate } from "../../jobs/ui/job-view-model";
import type { JobsContext } from "../../jobs/ui/workspace/types";
import { PoseReplacementReview } from "./pose-replacement-review";

import "./clip-review.css";

function ClipPlayback({
  clip,
  ctx,
  job,
  candidate,
  listing,
  initialPose,
}: {
  clip: ClipPreview;
  ctx: JobsContext;
  job: GenerationJob;
  candidate: Candidate;
  listing: GenerationJob[];
  initialPose?: number;
}) {
  const [playing, setPlaying] = useState(
    () =>
      initialPose === undefined &&
      !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
  const [cell, setCell] = useState(() =>
    initialPose === undefined ? 0 : clip.playbackCells.indexOf(initialPose)
  );
  const { playbackCells, poses } = clip;
  const poseIndex = playbackCells[cell] ?? 0;
  const pose = poses[poseIndex];
  const queries = useQueryClient();
  const identity = {
    projectId: ctx.projectId,
    jobId: job.id,
    resultId: candidate.resultId,
  };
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

  useEffect(() => {
    const timer = playing
      ? window.setInterval(() => {
          setCell((previous) => (previous + 1) % playbackCells.length);
        }, 100)
      : null;
    return () => {
      if (timer !== null) {
        window.clearInterval(timer);
      }
    };
  }, [playing, playbackCells.length]);

  return (
    <section aria-label="Motion review">
      <h3>Motion</h3>
      <p>
        {poses.length} source poses · {playbackCells.length} playback cells
      </p>
      {pose !== undefined && (
        <figure className="clip-preview-pose">
          <img alt={`Playback pose ${poseIndex + 1}`} src={pose.png} />
          <figcaption>64 × 64 px · Ground row {pose.groundRow}</figcaption>
        </figure>
      )}
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setPlaying(!playing);
        }}
      >
        {playing ? "Pause clip" : "Play clip"}
      </Button>
      <ol className="clip-preview-strip" aria-label="Source poses">
        {poses.map(({ png }, index) => (
          <li key={index}>
            <Button
              type="button"
              variant="secondary"
              aria-label={`Inspect pose ${index + 1}`}
              aria-pressed={index === poseIndex}
              onClick={() => {
                setPlaying(false);
                setCell(playbackCells.indexOf(index));
              }}
            >
              <img alt="" src={png} />
              {index + 1}
              {clip.keyframes[index] && (
                <span className="clip-keyframe-marker" aria-label="Keyframe">
                  ◆
                </span>
              )}
            </Button>
          </li>
        ))}
      </ol>
      <details>
        <summary>Compare loop transition</summary>
        <div className="clip-loop-pair">
          <figure>
            <img alt="Last pose" src={poses.at(-1)?.png} />
            <figcaption>Last pose</figcaption>
          </figure>
          <figure>
            <img alt="First pose" src={poses[0]?.png} />
            <figcaption>First pose</figcaption>
          </figure>
        </div>
      </details>
      {!playing && pose !== undefined && (
        <>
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
          <PoseReplacementReview
            key={poseIndex}
            clip={clip}
            ctx={ctx}
            job={job}
            identity={identity}
            listing={listing}
            poseIndex={poseIndex}
            editPending={edit.isPending}
            editReview={editReview}
          />
        </>
      )}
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
  job,
  candidate,
  listing,
  initialPose,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  candidate: Candidate;
  listing: GenerationJob[];
  initialPose?: number;
}) {
  const input = {
    projectId: ctx.projectId,
    jobId: job.id,
    resultId: candidate.resultId,
  };
  const clip = useQuery(
    ctx.jobs.clipPreview.queryOptions({
      input,
      retry: false,
      networkMode: "always",
    })
  );
  const sheet = useCandidateImage(ctx.jobs, ctx.projectId, job.id, candidate);
  const revisionId = job.request.referenceRevisionId;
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
      {clip.data && (
        <ClipPlayback
          key={`${candidate.resultId}:${initialPose ?? "loop"}`}
          clip={clip.data}
          ctx={ctx}
          job={job}
          candidate={candidate}
          listing={listing}
          initialPose={initialPose}
        />
      )}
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
            {sheet.data !== undefined && (
              <div className="clip-source-grid">
                <img
                  alt="Source sheet with four cell boundaries"
                  src={sheet.data}
                />
              </div>
            )}
            {sheet.isError && (
              <p role="alert">Source sheet preview unavailable.</p>
            )}
            <figcaption>Source sheet</figcaption>
          </figure>
        </div>
      </section>
    </div>
  );
}
