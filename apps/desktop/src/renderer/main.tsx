import type {
  Candidate,
  Project,
  CodexDiagnosis,
} from "@gameartcraft/contracts";
import { targetSizeSchema } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Card, CardContent } from "@gameartcraft/ui/components/card";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { TabsList, TabsTrigger } from "@gameartcraft/ui/components/tabs";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  skipToken,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

import { ConnectionDiagnostics } from "./features/ai-connection/ui/connection-diagnostics";
import { connectionStatus } from "./features/ai-connection/ui/connection-status";
import { useConnection } from "./features/ai-connection/ui/use-connection";
import { findApprovedRevision } from "./features/candidates/ui/approved-revision";
import { RecordedCandidateApproval } from "./features/candidates/ui/candidate-approval";
import { awaitsTargetSize } from "./features/candidates/ui/import-session";
import { PngImport } from "./features/candidates/ui/png-import";
import { RevisionCorrection } from "./features/candidates/ui/revision-corrections";
import { BackgroundRemoval } from "./features/editor/ui/background";
import { ColorVariant } from "./features/editor/ui/color-variant";
import {
  EditorToolPanel,
  EditorToolTabs,
} from "./features/editor/ui/editor-tool-tabs";
import { HdCandidateTools } from "./features/editor/ui/hd-candidate-tools";
import {
  ApprovalWithCleanup,
  ManualCleanup,
} from "./features/editor/ui/manual-cleanup";
import { PaletteLock } from "./features/editor/ui/palette-lock";
import { PaletteRemap } from "./features/editor/ui/palette-remap";
import { PixelGridEditor } from "./features/editor/ui/pixel-grid";
import { ExportInspection } from "./features/exports/ui/export-inspection";
import { RevisionExport } from "./features/exports/ui/revision-export";
import { sessionMessages } from "./features/generation/ui/components/generation-capabilities";
import {
  allowsGeneration,
  generationAvailability,
} from "./features/generation/ui/generation-availability";
import { JobQueue } from "./features/jobs/ui/job-queue";
import type { LibraryStore } from "./features/library/ui/library-state";
import { ProjectCreation } from "./features/projects/ui/project-creation";
import type { WorkspaceView } from "./features/projects/ui/project-creation";
import { ArtDirection } from "./features/styles/ui/art-direction";
import { subscribeToCore } from "./ipc/client";
import type { CoreQueryUtils } from "./ipc/client";
import {
  chooseCodexExecutable,
  chooseProjectFolder,
  chooseImportPng,
  chooseExportPng,
  chooseExportDestination,
  showProjectFolder,
  showExportInFolder,
} from "./ipc/system";

import "@ui-sdk/core/layer.css";
import "@gameartcraft/ui/styles.css";
import "./workbench.css";
import "./features/ai-connection/ui/connection.css";
import "./features/styles/ui/art-direction.css";
import "./features/generation/ui/generation-composer.css";
import "./features/jobs/ui/workspace/jobs.css";

// The first renderer may mount after the network has already gone offline.
onlineManager.setOnline(navigator.onLine);
const queryClient = new QueryClient();

function OpenWorkspace({
  orpc,
  openProject,
  view,
  diagnosis,
  aiEditUnavailableReason,
  library,
  onNavigate,
  openConnection,
}: {
  orpc: CoreQueryUtils;
  openProject: Project;
  view: WorkspaceView;
  diagnosis?: CodexDiagnosis;
  aiEditUnavailableReason?: string;
  library: LibraryStore;
  onNavigate: (view: WorkspaceView) => void;
  openConnection: () => void;
}) {
  const queries = useQueryClient();
  const catalog = useMemo(() => orpc.library, [orpc]);
  const [reviewRequest, setReviewRequest] = useState<{ jobId: string }>();
  const [editLaunch, setEditLaunch] = useState<{
    revisionId: string;
  }>();
  const approvedCandidateIds = new Set(
    openProject.generationRecords.flatMap((entry) =>
      entry.approvedCandidateResultId === undefined
        ? []
        : [entry.approvedCandidateResultId]
    )
  );
  const renderSavedApproval = (
    candidate: Candidate,
    png: string,
    variantReferenceRevisionId?: string,
    triggerLabel?: string
  ) => (
    <RecordedCandidateApproval
      jobs={orpc.jobs}
      records={orpc.library}
      assets={orpc.assets}
      projects={orpc.projects}
      catalog={catalog}
      projectId={openProject.id}
      candidate={candidate}
      png={png}
      variantReferenceRevisionId={variantReferenceRevisionId}
      triggerLabel={triggerLabel}
      approvedRevision={findApprovedRevision(openProject, candidate.resultId)}
    />
  );
  const renderEditableApproval = (
    candidate: Candidate,
    png: string,
    variantReferenceRevisionId?: string
  ) => (
    <ApprovalWithCleanup
      editing={orpc.editing}
      projectId={openProject.id}
      candidate={candidate}
      png={png}
      renderApproval={(saved, resultPng) =>
        renderSavedApproval(saved, resultPng, variantReferenceRevisionId)
      }
    />
  );
  return (
    <div className="workspace-surfaces">
      <div hidden={view !== "library"} className="library-surface">
        <PngImport
          library={library}
          assets={orpc.assets}
          catalog={catalog}
          active={view === "library"}
          project={openProject}
          projectId={openProject.id}
          choosePng={chooseImportPng}
          onImported={async () => {
            await queries.invalidateQueries({
              queryKey: orpc.projects.current.queryOptions().queryKey,
            });
          }}
          showFolder={showProjectFolder}
          renderCandidateApproval={(candidate, png) =>
            renderSavedApproval(candidate, png, undefined, "Review original")
          }
          approvedCandidateIds={approvedCandidateIds}
          renderRevision={(entry, editing, onEdit, onViewActive) => (
            <RevisionCorrection
              orpc={orpc}
              project={openProject}
              entry={entry}
              editing={editing}
              onEdit={onEdit}
              onViewActive={onViewActive}
              aiEditUnavailableReason={aiEditUnavailableReason}
              onAiEdit={() => {
                setEditLaunch({
                  revisionId: entry.approvedRevision.revisionId,
                });
                onNavigate("generate");
              }}
              renderExport={(hdDelivery) => (
                <RevisionExport
                  key={entry.approvedRevision.revisionId}
                  exports={orpc.exports}
                  revision={{
                    projectId: openProject.id,
                    revisionId: entry.approvedRevision.revisionId,
                  }}
                  assetId={entry.approvedRevision.assetId}
                  size={entry.revisionResult}
                  hdDelivery={hdDelivery}
                  chooseDestination={chooseExportDestination}
                  showInFolder={showExportInFolder}
                />
              )}
              approvedCandidateIds={approvedCandidateIds}
            />
          )}
          exportInspection={
            <ExportInspection
              exports={orpc.exports}
              projectId={openProject.id}
              choosePng={chooseExportPng}
            />
          }
          renderCandidateTools={(candidate, settings) => {
            if (settings?.artType === "hd") {
              return (
                <HdCandidateTools
                  key={candidate.resultId}
                  editing={orpc.editing}
                  records={catalog}
                  projectId={openProject.id}
                  candidate={candidate}
                  target={settings.targetSize}
                  renderApproval={renderSavedApproval}
                />
              );
            }
            const target = targetSizeSchema.safeParse(
              settings?.targetSize
            ).data;
            const resize = awaitsTargetSize(candidate, settings);
            const approveColorResult = (saved: Candidate, png: string) =>
              awaitsTargetSize(saved, settings) ? (
                <p className="text-caption text-workbench-muted-text">
                  Prepare the target size before approval.
                </p>
              ) : (
                renderEditableApproval(saved, png)
              );
            return (
              <EditorToolTabs defaultValue={resize ? "grid" : "background"}>
                <TabsList
                  aria-label="Candidate editor tools"
                  className="max-w-full flex-wrap"
                >
                  <TabsTrigger value="background">
                    Background & alpha
                  </TabsTrigger>
                  <TabsTrigger value="grid">Pixel grid</TabsTrigger>
                  <TabsTrigger value="palette">Palette & color</TabsTrigger>
                  {!resize && (
                    <TabsTrigger value="cleanup">Cleanup</TabsTrigger>
                  )}
                </TabsList>
                <EditorToolPanel value="background">
                  <BackgroundRemoval
                    editing={orpc.editing}
                    projectId={openProject.id}
                    candidate={candidate}
                    focused
                    renderResult={(saved, png, result) => (
                      <>
                        {result.requiresGridPreparation === true || resize ? (
                          <p className="text-caption text-workbench-muted-text">
                            Prepare the target size before approval.
                          </p>
                        ) : (
                          renderEditableApproval(saved, png)
                        )}
                        <PixelGridEditor
                          editing={orpc.editing}
                          styles={orpc.styles}
                          projectId={openProject.id}
                          input={saved}
                          initialTarget={target}
                          renderApproval={renderEditableApproval}
                          approvedCandidateIds={approvedCandidateIds}
                        />
                      </>
                    )}
                  />
                </EditorToolPanel>
                <EditorToolPanel value="grid">
                  <PixelGridEditor
                    editing={orpc.editing}
                    styles={orpc.styles}
                    projectId={openProject.id}
                    input={candidate}
                    initialTarget={target}
                    initiallyOpen={resize}
                    renderApproval={renderEditableApproval}
                    approvedCandidateIds={approvedCandidateIds}
                  />
                </EditorToolPanel>
                {!resize && (
                  <EditorToolPanel value="cleanup">
                    <ManualCleanup
                      editing={orpc.editing}
                      projectId={openProject.id}
                      candidate={candidate}
                      renderApproval={renderSavedApproval}
                    />
                  </EditorToolPanel>
                )}
                <EditorToolPanel value="palette">
                  <PaletteRemap
                    editing={orpc.editing}
                    styles={orpc.styles}
                    projectId={openProject.id}
                    candidate={candidate}
                    renderApproval={approveColorResult}
                  />
                  <ColorVariant
                    editing={orpc.editing}
                    projectId={openProject.id}
                    candidate={candidate}
                    renderApproval={approveColorResult}
                    approvedCandidateIds={approvedCandidateIds}
                  />
                  <PaletteLock
                    editing={orpc.editing}
                    styles={orpc.styles}
                    projectId={openProject.id}
                    candidate={candidate}
                    renderApproval={approveColorResult}
                  />
                </EditorToolPanel>
              </EditorToolTabs>
            );
          }}
        />
      </div>
      <div hidden={view !== "art-direction"} className="art-direction-surface">
        <ArtDirection
          styles={orpc.styles}
          jobs={orpc.jobs}
          project={openProject}
        />
      </div>
      <div
        hidden={view !== "generate" && view !== "jobs"}
        className="generation-workspace"
      >
        <JobQueue
          catalog={catalog}
          view={view === "jobs" ? "jobs" : "generate"}
          reviewRequest={reviewRequest}
          editLaunch={editLaunch}
          openJob={(jobId) => {
            setReviewRequest({ jobId });
            onNavigate("jobs");
          }}
          openConnection={openConnection}
          openComposer={() => {
            onNavigate("generate");
          }}
          projectName={openProject.name}
          jobs={orpc.jobs}
          editing={orpc.editing}
          styles={orpc.styles}
          projectId={openProject.id}
          generationRecords={openProject.generationRecords}
          renderCandidateApproval={(
            candidate,
            selection,
            incompleteTurn,
            png,
            variantReferenceRevisionId,
            trigger
          ) => (
            <RecordedCandidateApproval
              jobs={orpc.jobs}
              records={orpc.library}
              assets={orpc.assets}
              projects={orpc.projects}
              catalog={catalog}
              projectId={openProject.id}
              candidate={candidate}
              selection={selection}
              png={png}
              incompleteTurn={incompleteTurn}
              variantReferenceRevisionId={variantReferenceRevisionId}
              approvedRevision={findApprovedRevision(
                openProject,
                candidate.resultId
              )}
              triggerLabel={trigger?.label}
              triggerVariant={trigger?.variant}
              triggerClassName={trigger?.className}
            />
          )}
          renderCandidateTools={(
            candidate,
            target,
            selection,
            variantReferenceRevisionId,
            hd
          ) =>
            hd === true ? (
              <HdCandidateTools
                key={candidate.resultId}
                editing={orpc.editing}
                records={catalog}
                projectId={openProject.id}
                candidate={candidate}
                target={target}
                renderApproval={(saved, png) =>
                  renderSavedApproval(saved, png, variantReferenceRevisionId)
                }
              />
            ) : (
              <>
                <PixelGridEditor
                  editing={orpc.editing}
                  styles={orpc.styles}
                  projectId={openProject.id}
                  input={candidate}
                  initialTarget={target}
                  reviewed={selection}
                  initiallyOpen
                  renderApproval={(saved, png) =>
                    renderEditableApproval(
                      saved,
                      png,
                      variantReferenceRevisionId
                    )
                  }
                  approvedCandidateIds={approvedCandidateIds}
                />
                <BackgroundRemoval
                  editing={orpc.editing}
                  projectId={openProject.id}
                  candidate={candidate}
                  renderResult={(saved, png, result) =>
                    result.requiresGridPreparation === true ? (
                      <PixelGridEditor
                        editing={orpc.editing}
                        styles={orpc.styles}
                        projectId={openProject.id}
                        input={saved}
                        initialTarget={target}
                        renderApproval={(corrected, preview) =>
                          renderEditableApproval(
                            corrected,
                            preview,
                            variantReferenceRevisionId
                          )
                        }
                        approvedCandidateIds={approvedCandidateIds}
                      />
                    ) : (
                      renderEditableApproval(
                        saved,
                        png,
                        variantReferenceRevisionId
                      )
                    )
                  }
                />
              </>
            )
          }
          diagnosis={diagnosis}
        />
      </div>
    </div>
  );
}

function ProjectWorkspace({
  orpc,
  version,
}: {
  orpc: CoreQueryUtils;
  version?: { appVersion: string; coreVersion: string };
}) {
  const connection = useConnection(orpc.codex, chooseCodexExecutable);
  const usage = useQuery(
    orpc.jobs.usageLimit.queryOptions({
      retry: false,
      networkMode: "always",
      refetchInterval: 500,
    })
  );
  const { checked } = connection;
  const usageStatus = usage.isError ? undefined : usage.data;
  const codexStatus = connectionStatus(connection, usageStatus);
  const aiAvailability = generationAvailability(checked, connection.online);
  const aiEditUnavailableReason = allowsGeneration(checked, connection.online)
    ? undefined
    : sessionMessages[aiAvailability];
  return (
    <ProjectCreation
      projects={orpc.projects}
      jobs={orpc.jobs}
      chooseFolder={chooseProjectFolder}
      codexStatus={codexStatus}
      version={version}
      renderConnection={(project, backLabel, onBack) => (
        <ConnectionDiagnostics
          state={connection}
          jobs={orpc.jobs}
          usage={usageStatus}
          usageError={usage.isError}
          project={project}
          backLabel={backLabel}
          onBack={onBack}
        />
      )}
      renderWorkspace={(project, view, library, navigate, openConnection) => (
        <OpenWorkspace
          key={project.id}
          orpc={orpc}
          openProject={project}
          view={view}
          diagnosis={checked}
          aiEditUnavailableReason={aiEditUnavailableReason}
          library={library}
          onNavigate={navigate}
          openConnection={openConnection}
        />
      )}
    />
  );
}

function App() {
  const [orpc, setOrpc] = useState<CoreQueryUtils>();
  useEffect(
    () =>
      subscribeToCore((next) => {
        setOrpc(() => next);
      }),
    []
  );

  const { data: version, isError } = useQuery(
    orpc
      ? orpc.version.queryOptions({ retry: false, networkMode: "always" })
      : { queryKey: ["core", "connecting"], queryFn: skipToken }
  );
  let message = "Connecting to core…";
  if (isError) {
    message = "Core unavailable";
  }
  return (
    <main className="app-root">
      {!version && (
        <Card className="m-3">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <output className="flex items-center gap-2">
              {!isError && <Spinner aria-hidden="true" />}
              {message}
            </output>
            <Button
              variant="secondary"
              size="compact"
              onClick={() => {
                window.postMessage("core:connect", "*");
              }}
            >
              Retry connection
            </Button>
          </CardContent>
        </Card>
      )}
      {orpc && version && (
        <ProjectWorkspace
          key={orpc.projects.current.queryOptions().queryKey.join("/")}
          orpc={orpc}
          version={version}
        />
      )}
    </main>
  );
}

const root = document.querySelector("#root");
if (!root) {
  throw new Error("Missing application root");
}
createRoot(root).render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>
);
