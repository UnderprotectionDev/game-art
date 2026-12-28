import type { Candidate, Project } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useId } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { SavedVariants } from "../../editor/ui/color-variant";
import type { EditorApprovalOptions } from "../../editor/ui/workspace/editor-env";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { hdDeliveryOf } from "../../image-viewer/ui/hd-delivery-summary";
import type { HdDelivery } from "../../image-viewer/ui/hd-delivery-summary";
import { usePixelRatio } from "../../image-viewer/ui/preview-scale";
import { findApprovedRevision } from "./approved-revision";
import { CandidateApproval } from "./candidate-approval";

type Entry = Project["generationRecords"][number];

function AiEditAction({
  onClick,
  unavailableReason,
}: {
  onClick: () => void;
  unavailableReason?: string;
}) {
  const reasonId = useId();
  const unavailable = unavailableReason !== undefined;
  return (
    <>
      <Button
        aria-describedby={unavailable ? reasonId : undefined}
        className="w-full"
        variant="secondary"
        disabled={unavailable}
        onClick={onClick}
      >
        AI Edit
      </Button>
      {unavailable && (
        <p id={reasonId} className="text-caption text-workbench-muted-text">
          {unavailableReason}
        </p>
      )}
    </>
  );
}

export function RevisionCorrection({
  orpc,
  project,
  entry,
  approvedCandidateIds,
  onEdit,
  onViewActive,
  onAiEdit,
  aiEditUnavailableReason,
  renderExport,
}: {
  orpc: CoreQueryUtils;
  project: Project;
  entry: Entry & Required<Pick<Entry, "approvedRevision" | "revisionResult">>;
  approvedCandidateIds: ReadonlySet<string>;
  onEdit?: () => void;
  onViewActive?: () => void;
  onAiEdit?: () => void;
  aiEditUnavailableReason?: string;
  renderExport?: (hdDelivery?: HdDelivery) => ReactNode;
}) {
  const identity = entry.approvedRevision;
  const revision = entry.revisionResult;
  const preview = useQuery(
    orpc.library.preview.queryOptions({
      input: { projectId: project.id, resultId: revision.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  const record = useQuery(
    orpc.library.record.queryOptions({
      input: { projectId: project.id, resultId: revision.resultId },
      enabled: renderExport !== undefined,
      networkMode: "always",
      retry: false,
    })
  );
  const hdDelivery = hdDeliveryOf(record.data);
  const dpr = usePixelRatio();
  const pixel =
    hdDelivery === undefined && revision.width <= 128 && revision.height <= 128;
  const approveVariant = (
    saved: Candidate,
    png: string,
    _origin?: "edit" | "variant",
    options?: EditorApprovalOptions
  ) => (
    <CandidateApproval
      {...options}
      assets={orpc.assets}
      projects={orpc.projects}
      catalog={orpc.library}
      projectId={project.id}
      candidate={saved}
      png={png}
      variantReferenceRevisionId={identity.revisionId}
      approvedRevision={findApprovedRevision(project, saved.resultId)}
    />
  );
  return (
    <article
      aria-label={`Revision ${identity.revisionId}`}
      className="library-revision-preview"
    >
      {preview.isFetchedAfterMount && preview.isError && (
        <div className="library-inspector-recovery" role="alert">
          <p>Approved Revision preview unavailable.</p>
          <Button
            size="sm"
            onClick={() => {
              void preview.refetch();
            }}
          >
            Retry image
          </Button>
        </div>
      )}
      <Badge
        className="library-revision-status"
        variant={entry.activeRevision === true ? "success" : "default"}
      >
        {entry.activeRevision === true
          ? "Active Revision"
          : "Previous Revision"}
      </Badge>
      {entry.activeRevision !== true && onViewActive && (
        <Button className="w-full" variant="secondary" onClick={onViewActive}>
          View active Revision
        </Button>
      )}
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <>
          <div className="library-inspector-preview">
            <span className="library-inspector-stage">
              <img
                src={preview.data}
                alt="Approved Revision preview"
                data-fit="true"
                data-pixel={pixel}
              />
            </span>
            {revision.width <= 64 && revision.height <= 64 && (
              <span className="library-inspector-inset" aria-hidden="true">
                <img
                  src={preview.data}
                  alt=""
                  data-pixel={pixel}
                  style={{
                    width: revision.width / dpr,
                    height: revision.height / dpr,
                  }}
                />
                <small>1×</small>
              </span>
            )}
          </div>
          <section>
            <h3 className="library-inspector-heading">Details</h3>
            <dl className="library-details">
              <dt>Actual</dt>
              <dd>
                {revision.width} × {revision.height} px
              </dd>
              <dt>Asset</dt>
              <dd title={identity.assetId}>{shortId("A", identity.assetId)}</dd>
              <dt>Revision</dt>
              <dd title={identity.revisionId}>
                {shortId("R", identity.revisionId)}
              </dd>
            </dl>
          </section>
          {renderExport?.(hdDelivery)}
          {onAiEdit && entry.activeRevision === true && (
            <AiEditAction
              onClick={onAiEdit}
              unavailableReason={aiEditUnavailableReason}
            />
          )}
          {entry.activeRevision === true && (
            <Button className="w-full" variant="secondary" onClick={onEdit}>
              Edit locally
            </Button>
          )}
          {entry.activeRevision !== true && (
            <>
              <p className="text-caption text-workbench-muted-text">
                Previous Revisions are read-only. Open the active Revision to
                edit.
              </p>
              <SavedVariants
                editing={orpc.editing}
                projectId={project.id}
                candidate={revision}
                approvedCandidateIds={approvedCandidateIds}
                renderApproval={approveVariant}
              />
            </>
          )}
        </>
      )}
    </article>
  );
}
