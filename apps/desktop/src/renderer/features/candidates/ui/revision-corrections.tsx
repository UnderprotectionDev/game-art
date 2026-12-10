import type { Project } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@gameartcraft/ui/components/card";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import { useQuery } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";
import { BackgroundRemoval } from "../../editor/ui/background";
import { PixelGridEditor } from "../../editor/ui/pixel-grid";
import { findApprovedRevision } from "./approved-revision";
import { CandidateApproval } from "./candidate-approval";

type Entry = Project["generationRecords"][number];

function RevisionCorrection({
  orpc,
  project,
  entry,
  approvedCandidateIds,
}: {
  orpc: CoreQueryUtils;
  project: Project;
  entry: Entry & Required<Pick<Entry, "approvedRevision" | "revisionResult">>;
  approvedCandidateIds: ReadonlySet<string>;
}) {
  const identity = entry.approvedRevision;
  const revision = entry.revisionResult;
  const preview = useQuery(
    orpc.jobs.referencePreview.queryOptions({
      input: { projectId: project.id, revisionId: identity.revisionId },
      retry: false,
      networkMode: "always",
    })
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
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <>
          <PreviewWell src={preview.data} alt="Approved Revision preview" />
          <p>
            {revision.width} × {revision.height} px
          </p>
          {entry.activeRevision === true && (
            <>
              <BackgroundRemoval
                editing={orpc.editing}
                projectId={project.id}
                candidate={revision}
                revision
                renderResult={(correction, png, result) => (
                  <>
                    {result.requiresGridPreparation !== true &&
                      correction.width === revision.width &&
                      correction.height === revision.height && (
                        <CandidateApproval
                          assets={orpc.assets}
                          projects={orpc.projects}
                          projectId={project.id}
                          candidate={correction}
                          png={png}
                          correctionParent={{ identity, png: preview.data }}
                          approvedRevision={findApprovedRevision(
                            project,
                            correction.resultId
                          )}
                        />
                      )}
                    {result.settings.profile === "singleObject" && (
                      <PixelGridEditor
                        editing={orpc.editing}
                        styles={orpc.styles}
                        projectId={project.id}
                        input={correction}
                        initialTarget={
                          revision.width <= 128 && revision.height <= 128
                            ? { width: revision.width, height: revision.height }
                            : undefined
                        }
                        approvedCandidateIds={approvedCandidateIds}
                        renderApproval={(saved, resultPng) => (
                          <CandidateApproval
                            assets={orpc.assets}
                            projects={orpc.projects}
                            projectId={project.id}
                            candidate={saved}
                            png={resultPng}
                            correctionParent={{ identity, png: preview.data }}
                            approvedRevision={findApprovedRevision(
                              project,
                              saved.resultId
                            )}
                          />
                        )}
                      />
                    )}
                  </>
                )}
              />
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
                openLabel="Edit locally"
                approvedCandidateIds={approvedCandidateIds}
                renderApproval={(correction, png) => (
                  <CandidateApproval
                    assets={orpc.assets}
                    projects={orpc.projects}
                    projectId={project.id}
                    candidate={correction}
                    png={png}
                    correctionParent={{ identity, png: preview.data }}
                    approvedRevision={findApprovedRevision(
                      project,
                      correction.resultId
                    )}
                  />
                )}
              />
            </>
          )}
        </>
      )}
    </article>
  );
}

export function RevisionCorrections({
  orpc,
  project,
  approvedCandidateIds,
}: {
  orpc: CoreQueryUtils;
  project: Project;
  approvedCandidateIds: ReadonlySet<string>;
}) {
  const revisions = project.generationRecords.filter(
    (
      entry
    ): entry is Entry &
      Required<Pick<Entry, "approvedRevision" | "revisionResult">> =>
      entry.approvedRevision !== undefined && entry.revisionResult !== undefined
  );
  if (revisions.length === 0) {
    return null;
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Approved revisions</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {revisions.map((entry) => (
          <RevisionCorrection
            key={entry.resultId}
            orpc={orpc}
            project={project}
            entry={entry}
            approvedCandidateIds={approvedCandidateIds}
          />
        ))}
      </CardContent>
    </Card>
  );
}
