import type { Candidate, Project } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useId } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { SavedVariants } from "../../editor/ui/color-variant";
import { hdDeliveryOf } from "../../image-viewer/ui/hd-delivery-summary";
import type { HdDelivery } from "../../image-viewer/ui/hd-delivery-summary";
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
  const approveVariant = (saved: Candidate, png: string) => (
    <CandidateApproval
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
      className="border-workbench-divider rounded-card space-y-3 border p-3"
    >
      <Badge variant={entry.activeRevision === true ? "success" : "default"}>
        {entry.activeRevision === true
          ? "Active Revision"
          : "Previous Revision"}
      </Badge>
      <p className="font-mono break-all">Asset {identity.assetId}</p>
      <p className="font-mono break-all">Revision {identity.revisionId}</p>
      {preview.isFetchedAfterMount && preview.isError && (
        <p role="alert">Approved Revision preview unavailable.</p>
      )}
      {entry.activeRevision !== true && onViewActive && (
        <Button className="w-full" variant="secondary" onClick={onViewActive}>
          View active Revision
        </Button>
      )}
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <>
          <PreviewWell
            src={preview.data}
            alt="Approved Revision preview"
            pixelated={
              hdDelivery === undefined &&
              revision.width <= 128 &&
              revision.height <= 128
            }
            showTransparency
          />
          <p>
            {revision.width} × {revision.height} px
          </p>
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
              <p>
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
