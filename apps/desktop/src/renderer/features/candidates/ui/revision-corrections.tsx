import type { Candidate, Project } from "@gameartcraft/contracts";
import { targetSizeSchema } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import { TabsList, TabsTrigger } from "@gameartcraft/ui/components/tabs";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { BackgroundRemoval } from "../../editor/ui/background";
import { ColorVariant, SavedVariants } from "../../editor/ui/color-variant";
import {
  EditorToolPanel,
  EditorToolTabs,
} from "../../editor/ui/editor-tool-tabs";
import {
  ApprovalWithCleanup,
  ManualCleanup,
} from "../../editor/ui/manual-cleanup";
import { PixelGridEditor } from "../../editor/ui/pixel-grid";
import { findApprovedRevision } from "./approved-revision";
import { CandidateApproval } from "./candidate-approval";

type Entry = Project["generationRecords"][number];

export function RevisionCorrection({
  orpc,
  project,
  entry,
  approvedCandidateIds,
  editing,
  onEdit,
  onViewActive,
  onAiEdit,
  exportAction,
}: {
  orpc: CoreQueryUtils;
  project: Project;
  entry: Entry & Required<Pick<Entry, "approvedRevision" | "revisionResult">>;
  approvedCandidateIds: ReadonlySet<string>;
  editing: boolean;
  onEdit?: () => void;
  onViewActive?: () => void;
  onAiEdit?: () => void;
  exportAction?: ReactNode;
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
  const approveCorrection = (
    candidate: Candidate,
    png: string,
    parentPng: string
  ) => (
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
  const editableCorrection = (
    candidate: Candidate,
    png: string,
    parentPng: string
  ) => (
    <ApprovalWithCleanup
      editing={orpc.editing}
      projectId={project.id}
      candidate={candidate}
      png={png}
      renderApproval={(saved, resultPng) =>
        approveCorrection(saved, resultPng, parentPng)
      }
    />
  );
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
            pixelated={revision.width <= 128 && revision.height <= 128}
            showTransparency
          />
          <p>
            {revision.width} × {revision.height} px
          </p>
          {exportAction}
          {onAiEdit && entry.activeRevision === true && !editing && (
            <Button className="w-full" variant="secondary" onClick={onAiEdit}>
              AI Edit
            </Button>
          )}
          {entry.activeRevision === true && !editing && (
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
                        editableCorrection(correction, png, preview.data)}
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
                            editableCorrection(saved, resultPng, preview.data)
                          }
                        />
                      )}
                    </>
                  )}
                />
              </EditorToolPanel>
              <EditorToolPanel value="color-variant">
                <ColorVariant
                  editing={orpc.editing}
                  projectId={project.id}
                  candidate={revision}
                  approvedCandidateIds={approvedCandidateIds}
                  renderApproval={approveVariant}
                />
              </EditorToolPanel>
              <EditorToolPanel value="cleanup">
                <ManualCleanup
                  editing={orpc.editing}
                  projectId={project.id}
                  candidate={revision}
                  renderApproval={(saved, png) =>
                    approveCorrection(saved, png, preview.data)
                  }
                />
              </EditorToolPanel>
              <EditorToolPanel value="grid">
                <PixelGridEditor
                  editing={orpc.editing}
                  styles={orpc.styles}
                  projectId={project.id}
                  input={revision}
                  startingRevisionPng={preview.data}
                  initialTarget={{
                    width: revision.width,
                    height: revision.height,
                  }}
                  initiallyOpen
                  approvedCandidateIds={approvedCandidateIds}
                  renderApproval={(correction, png) =>
                    editableCorrection(correction, png, preview.data)
                  }
                />
              </EditorToolPanel>
            </EditorToolTabs>
          )}
        </>
      )}
    </article>
  );
}
