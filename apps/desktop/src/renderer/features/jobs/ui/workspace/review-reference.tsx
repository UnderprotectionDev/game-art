import type { GenerationJob } from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import type { RefCallback } from "react";

import { isRevisionEntry } from "../../../candidates/ui/import-session";
import type { RevisionEntry } from "../../../candidates/ui/import-session";
import {
  ActualPreview,
  fitScale,
  ScaledImage,
  scaleLabel,
  usePreviewBox,
} from "../../../image-viewer/ui/preview-scale";
import { referenceDisplayName } from "../../../styles/ui/profile-reference";
import { jobPreviewErrorMessage } from "../job-queries";
import type { JobsContext } from "./types";

export function comparisonReference(ctx: JobsContext, job: GenerationJob) {
  const id = job.request.editRevisionId ?? job.request.referenceRevisionId;
  return id === undefined
    ? undefined
    : ctx.generationRecords
        ?.filter(isRevisionEntry)
        .find((entry) => entry.approvedRevision.revisionId === id);
}

/** The two-card Compare page that holds a slot, counting the reference card
 * that leads the list when the job has one. */
export function comparePage(
  ctx: JobsContext,
  job: GenerationJob,
  slotId: string
) {
  const index = job.slots.findIndex((slot) => slot.id === slotId);
  const offset = Number(comparisonReference(ctx, job) !== undefined);
  return Math.floor((Math.max(index, 0) + offset) / 2);
}

export function reviewComparisonLabels(
  reference: RevisionEntry | undefined,
  correction: boolean
) {
  if (reference === undefined) {
    return { title: "Compare candidates", section: "Source / Prepared" };
  }
  return correction
    ? { title: "Compare with current", section: "Current / Candidates" }
    : { title: "Compare with reference", section: "Reference / Candidate" };
}

export function ReferenceCard({
  ctx,
  reference,
  zoom,
  attach,
  box,
  dpr,
}: {
  ctx: JobsContext;
  reference: RevisionEntry;
  zoom: number;
  attach: RefCallback<HTMLElement>;
  box: { width: number; height: number };
  dpr: number;
}) {
  const { assetId, revisionId } = reference.approvedRevision;
  const size = reference.revisionResult;
  const source = usePreviewBox();
  const scale = Math.min(zoom, fitScale(box, size, dpr));
  const sourceScale = fitScale(source.box, size, source.dpr);
  const image = useQuery(
    ctx.jobs.referencePreview.queryOptions({
      input: { projectId: ctx.projectId, revisionId },
      retry: false,
      networkMode: "always",
    })
  );
  return (
    <div className="jobs-compare-card" data-reference>
      <div className="jobs-compare-head">
        <span title={`${assetId} / ${revisionId}`}>
          {referenceDisplayName(reference)}
        </span>
        <span className="jobs-badge" data-tone="muted">
          {reference.activeRevision === true ? "Active" : "Previous"}
        </span>
      </div>
      <span className="jobs-compare-label">
        Reference · {size.width} × {size.height}
        {image.data !== undefined && (
          <span className="jobs-compare-source-scale">
            {" "}
            · {scaleLabel(sourceScale)}
          </span>
        )}
      </span>
      <div className="jobs-compare-source" ref={source.attach}>
        {image.data !== undefined && (
          <ScaledImage
            src={image.data}
            alt="Reference Revision"
            size={size}
            scale={sourceScale}
            dpr={source.dpr}
          />
        )}
      </div>
      <span className="jobs-compare-label">
        Approved · {size.width} × {size.height} · {scaleLabel(scale)}
      </span>
      <div className="jobs-compare-prepared" ref={attach}>
        {image.data !== undefined && (
          <ScaledImage
            src={image.data}
            alt="Approved reference"
            size={size}
            scale={scale}
            dpr={dpr}
          />
        )}
        {image.isError && (
          <span role="alert">
            {jobPreviewErrorMessage(
              image.error,
              "Reference preview unavailable."
            )}
          </span>
        )}
        {image.isPending && <output>Reading Revision…</output>}
      </div>
      <div className="jobs-compare-actual">
        {image.data !== undefined && (
          <ActualPreview src={image.data} {...size} />
        )}
        <span>1:1</span>
      </div>
      <span className="jobs-compare-status">Approved Revision</span>
    </div>
  );
}
