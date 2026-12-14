import type { Candidate, Project } from "@gameartcraft/contracts";
import { targetSizeSchema } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import { TabsList, TabsTrigger } from "@gameartcraft/ui/components/tabs";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useId } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { BackgroundRemoval } from "../../editor/ui/background";
import { ColorVariant, SavedVariants } from "../../editor/ui/color-variant";
import {
  EditorToolPanel,
  EditorToolTabs,
} from "../../editor/ui/editor-tool-tabs";
import { HdCandidateTools } from "../../editor/ui/hd-candidate-tools";
import {
  ApprovalWithCleanup,
  ManualCleanup,
} from "../../editor/ui/manual-cleanup";
import { PixelGridEditor } from "../../editor/ui/pixel-grid";
import { hdDeliveryOf } from "../../image-viewer/ui/hd-delivery-summary";
import type { HdDelivery } from "../../image-viewer/ui/hd-delivery-summary";
import { findApprovedRevision } from "./approved-revision";
import { CandidateApproval } from "./candidate-approval";

type Entry = Project["generationRecords"][number];

function RevisionEditingTools({
  orpc,
  project,
  entry,
  parentPng,
  approvedCandidateIds,
  renderVariantApproval,
  hdDelivery,
  recordStatus,
}: {
  orpc: CoreQueryUtils;
  project: Project;
  entry: Entry & Required<Pick<Entry, "approvedRevision" | "revisionResult">>;
  parentPng: string;
  approvedCandidateIds: ReadonlySet<string>;
  renderVariantApproval: (candidate: Candidate, png: string) => ReactNode;
  hdDelivery?: HdDelivery;
  recordStatus: "pending" | "error" | "success";
}) {
  if (recordStatus === "error") {
    return <p role="alert">Could not verify Revision lineage for editing.</p>;
  }
  if (recordStatus === "pending") {
    return <output>Checking Revision lineage…</output>;
  }
  const revision = entry.revisionResult;
  const identity = entry.approvedRevision;
  const approveCorrection = (candidate: Candidate, png: string) => (
    <CandidateApproval
      assets={orpc.assets}
      projects={orpc.projects}
      catalog={orpc.library}
      projectId={project.id}
      candidate={candidate}
      png={png}
      correctionParent={{ identity, png: parentPng }}
      approvedRevision={findApprovedRevision(project, candidate.resultId)}
    />
  );
  const editableCorrection = (candidate: Candidate, png: string) => (
    <ApprovalWithCleanup
      editing={orpc.editing}
      projectId={project.id}
      candidate={candidate}
      png={png}
      renderApproval={(saved, resultPng) => approveCorrection(saved, resultPng)}
    />
  );

  const colorVariant = (
    <ColorVariant
      editing={orpc.editing}
      projectId={project.id}
      candidate={revision}
      approvedCandidateIds={approvedCandidateIds}
      renderApproval={renderVariantApproval}
    />
  );
  const pixelGrid = (
    <PixelGridEditor
      editing={orpc.editing}
      styles={orpc.styles}
      projectId={project.id}
      input={revision}
      startingRevisionPng={parentPng}
      initialTarget={{
        width: revision.width,
        height: revision.height,
      }}
      initiallyOpen
      approvedCandidateIds={approvedCandidateIds}
      renderApproval={(correction, png) => editableCorrection(correction, png)}
    />
  );

  if (hdDelivery) {
    return (
      <HdCandidateTools
        editing={orpc.editing}
        records={orpc.library}
        projectId={project.id}
        candidate={revision}
        target={hdDelivery.targetSize}
        renderApproval={approveCorrection}
        revision
        optionalTools={[
          { value: "grid", label: "Pixel grid", panel: pixelGrid },
          {
            value: "color-variant",
            label: "Color variant",
            panel: colorVariant,
          },
        ]}
      />
    );
  }
  return (
    <EditorToolTabs defaultValue="grid">
      <h2 className="text-subhead font-semibold">Revision editor</h2>
      <TabsList
        aria-label="Revision editor tools"
        className="max-w-full flex-wrap"
      >
        <TabsTrigger value="background">Background & alpha</TabsTrigger>
        <TabsTrigger value="grid">Pixel grid</TabsTrigger>
        <TabsTrigger value="color-variant">Color variant</TabsTrigger>
        <TabsTrigger value="cleanup">Cleanup</TabsTrigger>
      </TabsList>
      <EditorToolPanel value="background">
        <BackgroundRemoval
          editing={orpc.editing}
          projectId={project.id}
          candidate={revision}
          revision
          focused
          renderResult={(correction, png, result) => (
            <>
              {result.requiresGridPreparation !== true &&
                editableCorrection(correction, png)}
              {result.settings.profile === "singleObject" && (
                <PixelGridEditor
                  editing={orpc.editing}
                  styles={orpc.styles}
                  projectId={project.id}
                  input={correction}
                  initialTarget={
                    targetSizeSchema.safeParse({
                      width: revision.width,
                      height: revision.height,
                    }).data
                  }
                  approvedCandidateIds={approvedCandidateIds}
                  renderApproval={(saved, resultPng) =>
                    editableCorrection(saved, resultPng)
                  }
                />
              )}
            </>
          )}
        />
      </EditorToolPanel>
      <EditorToolPanel value="color-variant">{colorVariant}</EditorToolPanel>
      <EditorToolPanel value="cleanup">
        <ManualCleanup
          editing={orpc.editing}
          projectId={project.id}
          candidate={revision}
          renderApproval={approveCorrection}
        />
      </EditorToolPanel>
      <EditorToolPanel value="grid">{pixelGrid}</EditorToolPanel>
    </EditorToolTabs>
  );
}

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
  editing,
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
  editing: boolean;
  onEdit?: () => void;
  onViewActive?: () => void;
  onAiEdit?: () => void;
  aiEditUnavailableReason?: string;
  renderExport?: (hdDelivery?: HdDelivery) => ReactNode;
}) {
  const identity = entry.approvedRevision;
  const revision = entry.revisionResult;
  const preview = useQuery(
    editing
      ? orpc.assets.approvedRevisionPreview.queryOptions({
          input: { projectId: project.id, revisionId: identity.revisionId },
          gcTime: 0,
          retry: false,
          networkMode: "always",
        })
      : orpc.library.preview.queryOptions({
          input: { projectId: project.id, resultId: revision.resultId },
          retry: false,
          networkMode: "always",
        })
  );
  const record = useQuery(
    orpc.library.record.queryOptions({
      input: { projectId: project.id, resultId: revision.resultId },
      enabled: editing || renderExport !== undefined,
      networkMode: "always",
      retry: false,
    })
  );
  const hdDelivery = hdDeliveryOf(record.data);
  const viewingActive = entry.activeRevision === true && !editing;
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
              Math.max(revision.width, revision.height) <= 128
            }
            showTransparency
          />
          <p>
            {revision.width} × {revision.height} px
          </p>
          {renderExport?.(hdDelivery)}
          {onAiEdit && viewingActive && (
            <AiEditAction
              onClick={onAiEdit}
              unavailableReason={aiEditUnavailableReason}
            />
          )}
          {viewingActive && (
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
          {entry.activeRevision === true && editing && (
            <RevisionEditingTools
              orpc={orpc}
              project={project}
              entry={entry}
              parentPng={preview.data}
              approvedCandidateIds={approvedCandidateIds}
              renderVariantApproval={approveVariant}
              hdDelivery={hdDelivery}
              recordStatus={record.status}
            />
          )}
        </>
      )}
    </article>
  );
}
