import type { ClipPreview, GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { useCandidateImage } from "../../generation/ui/components/generation-stage-preview";
import { jobErrorMessage } from "../../jobs/ui/job-queries";
import type { Candidate } from "../../jobs/ui/job-view-model";
import type { JobsContext } from "../../jobs/ui/workspace/types";

import "./clip-review.css";

function ClipPlayback({ clip }: { clip: ClipPreview }) {
  const [playing, setPlaying] = useState(
    () => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
  const [cell, setCell] = useState(0);
  const { playbackCells, poses } = clip;
  const poseIndex = playbackCells[cell] ?? 0;
  const pose = poses[poseIndex];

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
    </section>
  );
}

export function ClipReview({
  ctx,
  job,
  candidate,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  candidate: Candidate;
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
      {clip.data && <ClipPlayback key={candidate.resultId} clip={clip.data} />}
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
