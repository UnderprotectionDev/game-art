import type { Candidate, Project } from "@gameartcraft/contracts";
import { targetSizeSchema } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@gameartcraft/ui/components/card";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import { TabsList, TabsTrigger } from "@gameartcraft/ui/components/tabs";
import { useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { ArrowLeftIcon } from "lucide-react";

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
import { revealDetail } from "./reveal-detail";

type Entry = Project["generationRecords"][number];

function RevisionCorrection({
  orpc,
  project,
  entry,
  approvedCandidateIds,
  selected = false,
  onOpen,
  onBack,
  onViewActive,
}: {
  orpc: CoreQueryUtils;
  project: Project;
  entry: Entry & Required<Pick<Entry, "approvedRevision" | "revisionResult">>;
  approvedCandidateIds: ReadonlySet<string>;
  selected?: boolean;
  onOpen?: () => void;
  onBack?: () => void;
  onViewActive?: () => void;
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
  const status = (
    <Badge variant={entry.activeRevision === true ? "success" : "default"}>
      {entry.activeRevision === true ? "Active Revision" : "Previous Revision"}
    </Badge>
  );
  const image = (
    <>
      {!preview.isFetchedAfterMount && (
        <output>Loading Revision preview…</output>
      )}
      {preview.isFetchedAfterMount && preview.isError && (
        <p role="alert">Approved Revision preview unavailable.</p>
      )}
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <PreviewWell
          src={preview.data}
          alt={selected ? "Approved Revision preview" : "Revision thumbnail"}
          size={selected ? "large" : "default"}
          pixelated={revision.width <= 128 && revision.height <= 128}
          showTransparency
        />
      )}
    </>
  );
  const approveCorrection = (
    candidate: Candidate,
    png: string,
    parentPng: string
  ) => (
    <CandidateApproval
      assets={orpc.assets}
      projects={orpc.projects}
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
      projectId={project.id}
      candidate={saved}
      png={png}
      variantReferenceRevisionId={identity.revisionId}
      approvedRevision={findApprovedRevision(project, saved.resultId)}
    />
  );
  if (!selected) {
    return (
      <article
        aria-label={`Revision ${identity.revisionId}`}
        className="border-workbench-divider rounded-card min-w-0 space-y-2 border p-3"
      >
        {image}
        {status}
        <p className="text-caption">
          {revision.width} × {revision.height} px
        </p>
        <p className="text-caption text-workbench-muted-text">
          Asset {identity.assetId.slice(0, 8)} · Revision{" "}
          {identity.revisionId.slice(0, 8)}
        </p>
        <Button variant="secondary" className="w-full" onClick={onOpen}>
          Open Revision
        </Button>
      </article>
    );
  }
  return (
    <article
      aria-label={`Revision ${identity.revisionId}`}
      className="min-w-0 space-y-3"
    >
      <header className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" size="compact" onClick={onBack}>
          <ArrowLeftIcon aria-hidden="true" /> Back to revisions
        </Button>
        <h2
          ref={revealDetail}
          tabIndex={-1}
          className="text-heading-compact scroll-mt-36 font-semibold outline-none"
        >
          Revision detail
        </h2>
        {status}
        {onViewActive && (
          <Button variant="secondary" size="compact" onClick={onViewActive}>
            View active Revision
          </Button>
        )}
      </header>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="border-workbench-divider rounded-card min-w-0 space-y-2 border p-3 lg:sticky lg:top-32">
          {image}
          <p>
            {revision.width} × {revision.height} px
          </p>
          <details className="text-caption space-y-2">
            <summary className="cursor-pointer">Revision details</summary>
            <p className="font-mono break-all">Asset {identity.assetId}</p>
            <p className="font-mono break-all">
              Revision {identity.revisionId}
            </p>
          </details>
        </div>
        {preview.isFetchedAfterMount &&
        preview.isSuccess &&
        entry.activeRevision === true ? (
          <div className="border-workbench-divider rounded-card min-w-0 p-3">
            <EditorToolTabs defaultValue="background">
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
                  openLabel="Edit locally"
                  approvedCandidateIds={approvedCandidateIds}
                  renderApproval={(correction, png) =>
                    editableCorrection(correction, png, preview.data)
                  }
                />
              </EditorToolPanel>
            </EditorToolTabs>
          </div>
        ) : (
          <div className="border-workbench-divider rounded-card p-4">
            <p>
              {entry.activeRevision === true
                ? "Loading editor…"
                : "Previous Revisions are read-only. Open the active Revision to edit."}
            </p>
            {entry.activeRevision !== true && (
              <SavedVariants
                editing={orpc.editing}
                projectId={project.id}
                candidate={revision}
                approvedCandidateIds={approvedCandidateIds}
                renderApproval={approveVariant}
              />
            )}
          </div>
        )}
      </div>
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
  const selection = useCreateStore<{ resultId: string | null }>({
    resultId: null,
  });
  const selectedId = useSelector(selection, (state) => state.resultId);
  const select = (resultId: string | null) => {
    selection.setState(() => ({ resultId }));
  };
  const revisions = project.generationRecords.filter(
    (
      entry
    ): entry is Entry &
      Required<Pick<Entry, "approvedRevision" | "revisionResult">> =>
      entry.approvedRevision !== undefined && entry.revisionResult !== undefined
  );
  const active = revisions.filter((entry) => entry.activeRevision === true);
  const previous = revisions.filter((entry) => entry.activeRevision !== true);
  const selected = revisions.find((entry) => entry.resultId === selectedId);
  const current =
    selected &&
    active.find(
      (entry) =>
        entry.approvedRevision.assetId === selected.approvedRevision.assetId
    );
  const renderRevision = (entry: (typeof revisions)[number]) => (
    <RevisionCorrection
      key={entry.resultId}
      orpc={orpc}
      project={project}
      entry={entry}
      approvedCandidateIds={approvedCandidateIds}
      onOpen={() => {
        select(entry.resultId);
      }}
    />
  );
  if (selected) {
    return (
      <Card className="overflow-visible">
        <CardContent>
          <RevisionCorrection
            key={selected.resultId}
            orpc={orpc}
            project={project}
            entry={selected}
            approvedCandidateIds={approvedCandidateIds}
            selected
            onBack={() => {
              select(null);
            }}
            onViewActive={
              current && current.resultId !== selected.resultId
                ? () => {
                    select(current.resultId);
                  }
                : undefined
            }
          />
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Approved revisions</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {revisions.length === 0 && (
          <p className="text-caption text-workbench-muted-text">
            No approved revisions yet. Import or generate a Candidate to start.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {active.map(renderRevision)}
        </div>
        {previous.length > 0 && (
          <section aria-label="Previous revisions" className="space-y-2">
            <h3 className="text-label text-workbench-muted-text font-semibold">
              Revision history · {previous.length}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {previous.map(renderRevision)}
            </div>
          </section>
        )}
      </CardContent>
    </Card>
  );
}
