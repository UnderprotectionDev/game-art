import type { GenerationJob } from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";

import { isRevisionEntry } from "../../../candidates/ui/import-session";
import type { RevisionEntry } from "../../../candidates/ui/import-session";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { jobPreviewErrorMessage } from "../job-queries";
import { ActualPreview } from "./job-stage";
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
}: {
  ctx: JobsContext;
  reference: RevisionEntry;
  zoom: number;
}) {
  const { assetId, revisionId } = reference.approvedRevision;
  const size = reference.revisionResult;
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
          {shortId("A", assetId)} · {shortId("R", revisionId)}
        </span>
        <span className="jobs-badge" data-tone="muted">
          {reference.activeRevision === true ? "Active" : "Previous"}
        </span>
      </div>
      <span className="jobs-compare-label">Reference</span>
      <div className="jobs-compare-source">
        {image.data !== undefined && (
          <img src={image.data} alt="Reference Revision" />
        )}
      </div>
      <span className="jobs-compare-label">
        Approved · {size.width} × {size.height}
      </span>
      <div className="jobs-compare-prepared">
        {image.data !== undefined && (
          <img
            src={image.data}
            alt=""
            width={size.width * zoom}
            height={size.height * zoom}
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
