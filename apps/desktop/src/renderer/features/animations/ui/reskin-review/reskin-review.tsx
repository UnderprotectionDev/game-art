import type { GenerationJob, OpenedClip } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { shortId } from "../../../editor/ui/workspace/editor-env";
import { dimensions } from "../../../generation/ui/components/generation-settings-fields";
import type { Slot } from "../../../jobs/ui/job-view-model";
import {
  jobTitle,
  shortCandidateId,
  shortJobId,
  slotCandidate,
} from "../../../jobs/ui/job-view-model";
import type { JobsContext } from "../../../jobs/ui/workspace/types";
import { clipErrorMessage, clipQuery } from "../clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "../clip-editor/use-clip-document";
import { clipReference } from "../clip-reference";
import { ReskinInspector } from "./reskin-inspector";
import type { CandidateTarget, Reskin } from "./reskin-inspector";
import { ReskinPlayback, useReskinPlayback } from "./reskin-playback";

import "../clip-review.css";
import "./reskin-review.css";

interface ReviewProps {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
  resultId: string;
  reskin: Reskin;
  back: () => void;
  notices?: ReactNode;
}

function ReskinHeader({
  job,
  back,
  children,
}: Pick<ReviewProps, "job" | "back"> & { children?: ReactNode }) {
  const size = job.request.settings?.targetSize;
  return (
    <header className="clip-header reskin-header">
      <div>
        <p>
          {shortJobId(job)} · Animation{size && ` · ${dimensions(size)}`}
        </p>
        <h2>{jobTitle(job)}</h2>
      </div>
      <p className="clip-header-facts">
        {children}
        <Button
          type="button"
          variant="ghost"
          className="clip-header-link"
          onClick={back}
        >
          ‹ Jobs
        </Button>
      </p>
    </header>
  );
}

function OpenReview({
  ctx,
  clips,
  job,
  slot,
  target,
  candidate,
  source,
  reskin,
  back,
  notices,
}: Omit<ReviewProps, "resultId"> & {
  clips: ClipsQueryUtils;
  target: CandidateTarget;
  candidate: OpenedClip;
  source: OpenedClip;
}) {
  const result = slotCandidate(slot);
  const candidateLabel = result ? shortCandidateId(result) : "Candidate";
  const revisionId = job.request.referenceRevisionId;
  const character =
    revisionId === undefined
      ? null
      : clipReference(ctx.generationRecords, revisionId);
  const originalCharacter = clipReference(
    ctx.generationRecords,
    source.document.origin.referenceRevisionId
  );
  const sourceRevision = source.document.base.revision;
  const playback = useReskinPlayback(
    {
      opened: source,
      track: source.document.base,
      name: originalCharacter?.name ?? source.document.name,
      revision: sourceRevision
        ? `${shortId("A", reskin.frame.assetId)}/R${sourceRevision.number}`
        : undefined,
    },
    {
      opened: candidate,
      track:
        candidate.document.target.kind === "asset"
          ? candidate.document.base
          : candidate.document.edit,
      name: character?.name ?? candidate.document.name,
      revision: candidateLabel,
    }
  );

  return (
    <div className="clip-layout">
      <div className="clip-main">
        {notices}
        <ReskinHeader job={job} back={back}>
          <span>
            {playback.result.line.playing.length} frames,{" "}
            {playback.result.line.lengthMs} ms
          </span>
        </ReskinHeader>
        <ReskinPlayback {...playback} />
      </div>
      <ReskinInspector
        ctx={ctx}
        clips={clips}
        job={job}
        slot={slot}
        target={target}
        character={character}
        candidateLabel={candidateLabel}
        reskin={reskin}
        source={playback.source}
        result={playback.result}
      />
    </div>
  );
}

function LoadReview({
  clips,
  ...props
}: ReviewProps & { clips: ClipsQueryUtils }) {
  const { ctx, job, resultId, reskin, notices, back } = props;
  const target = { kind: "candidate", jobId: job.id, resultId } as const;
  const candidate = useQuery(clipQuery(clips, ctx.projectId, target));
  const source = useQuery(
    clipQuery(
      clips,
      ctx.projectId,
      { kind: "asset", assetId: reskin.frame.assetId },
      reskin.frame.revisionId
    )
  );
  if (candidate.data && source.data) {
    return (
      <OpenReview
        {...props}
        clips={clips}
        target={target}
        candidate={candidate.data}
        source={source.data}
      />
    );
  }
  const error = candidate.error ?? source.error;
  return (
    <div className="clip-main">
      {notices}
      <ReskinHeader job={job} back={back} />
      {error ? (
        <p role="alert" className="jobs-alert">
          {clipErrorMessage(
            error,
            source.isError
              ? "Source clip Revision unavailable."
              : "Clip preview unavailable."
          )}
        </p>
      ) : (
        <output>Loading both clips…</output>
      )}
    </div>
  );
}

export function ReskinReview(props: ReviewProps) {
  const { ctx, job, back } = props;
  return (
    <section
      className="jobs-focus clip-review-focus clip-workspace"
      aria-label="Reskin comparison"
    >
      {ctx.clips ? (
        <LoadReview {...props} clips={ctx.clips} />
      ) : (
        <div className="clip-main">
          <ReskinHeader job={job} back={back} />
          <p role="alert">Clip preview unavailable.</p>
        </div>
      )}
    </section>
  );
}
