import type { Candidate } from "@gameartcraft/contracts";
import { Button, buttonVariants } from "@gameartcraft/ui/components/button";
import { Card, CardContent } from "@gameartcraft/ui/components/card";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@gameartcraft/ui/components/tabs";
import {
  QueryClient,
  QueryClientProvider,
  skipToken,
  useQuery,
} from "@tanstack/react-query";
import {
  FolderOpenIcon,
  PaletteIcon,
  SparklesIcon,
  WifiIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import { ConnectionDiagnostics } from "./features/ai-connection/ui/connection-diagnostics";
import { findApprovedRevision } from "./features/candidates/ui/approved-revision";
import { CandidateApproval } from "./features/candidates/ui/candidate-approval";
import { PngImport } from "./features/candidates/ui/png-import";
import { RevisionCorrections } from "./features/candidates/ui/revision-corrections";
import { BackgroundRemoval } from "./features/editor/ui/background";
import { PaletteLock } from "./features/editor/ui/palette-lock";
import { PixelGridEditor } from "./features/editor/ui/pixel-grid";
import { ExportInspection } from "./features/exports/ui/export-inspection";
import { JobQueue } from "./features/jobs/ui/job-queue";
import { ProjectCreation } from "./features/projects/ui/project-creation";
import { SavedPalettes } from "./features/styles/ui/saved-palettes";
import { SavedStyleProfile } from "./features/styles/ui/saved-style-profile";
import { subscribeToCore } from "./ipc/client";
import type { CoreQueryUtils } from "./ipc/client";
import {
  chooseCodexExecutable,
  chooseProjectFolder,
  chooseImportPng,
  chooseExportPng,
} from "./ipc/system";

import "@gameartcraft/ui/styles.css";

const queryClient = new QueryClient();

function WorkspaceHeading({
  id,
  title,
  description,
}: {
  id: string;
  title: string;
  description: string;
}) {
  return (
    <header className="space-y-1">
      <h1 id={id} className="text-heading-compact font-semibold">
        {title}
      </h1>
      <p className="text-label text-workbench-muted-text">{description}</p>
    </header>
  );
}

function ProjectWorkspace({ orpc }: { orpc: CoreQueryUtils }) {
  const project = useQuery(
    orpc.projects.current.queryOptions({ retry: false, networkMode: "always" })
  );
  const diagnosis = useQuery(
    orpc.codex.currentDiagnosis.queryOptions({
      retry: false,
      networkMode: "always",
      refetchInterval: 500,
    })
  );
  const openProject = project.isSuccess ? project.data : null;
  const projectControls = (
    <ProjectCreation
      projects={orpc.projects}
      chooseFolder={chooseProjectFolder}
    />
  );
  const connection = (
    <ConnectionDiagnostics
      codex={orpc.codex}
      chooseExecutable={chooseCodexExecutable}
    />
  );
  if (!openProject) {
    return (
      <div className="mx-auto grid max-w-[1000px] items-start gap-5 md:grid-cols-2">
        {projectControls}
        {connection}
      </div>
    );
  }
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
    variantReferenceRevisionId?: string
  ) => (
    <CandidateApproval
      assets={orpc.assets}
      projects={orpc.projects}
      projectId={openProject.id}
      candidate={candidate}
      png={png}
      variantReferenceRevisionId={variantReferenceRevisionId}
      approvedRevision={findApprovedRevision(openProject, candidate.resultId)}
    />
  );
  return (
    <div key={openProject.id} className="min-w-0 space-y-4">
      {projectControls}
      <Tabs defaultValue="library" className="min-w-0 gap-4">
        <div className="border-workbench-divider bg-workbench-background sticky top-0 z-10 overflow-x-auto border-b py-2">
          <TabsList aria-label="Project workspace" variant="line">
            <TabsTrigger value="library">
              <FolderOpenIcon aria-hidden="true" />
              Library
            </TabsTrigger>
            <TabsTrigger value="art-direction">
              <PaletteIcon aria-hidden="true" />
              Art Direction
            </TabsTrigger>
            <TabsTrigger value="generation">
              <SparklesIcon aria-hidden="true" />
              Generate & Jobs
            </TabsTrigger>
            <TabsTrigger value="connection">
              <WifiIcon aria-hidden="true" />
              AI Connection
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="library" keepMounted className="min-w-0">
          <section
            className="mx-auto max-w-[1100px] space-y-3"
            aria-labelledby="library-heading"
          >
            <WorkspaceHeading
              id="library-heading"
              title="Library"
              description="Import PNGs and review your local candidates. No AI connection required."
            />
            <PngImport
              assets={orpc.assets}
              projectId={openProject.id}
              choosePng={chooseImportPng}
              renderCandidateApproval={renderSavedApproval}
              approvedCandidateIds={approvedCandidateIds}
              onImported={() => {
                document.querySelector("#library-candidates")?.scrollIntoView({
                  block: "start",
                });
              }}
              renderLayout={(action, candidates) => (
                <>
                  <div className="border-workbench-divider bg-workbench-background sticky top-14 z-10 flex flex-wrap items-center justify-between gap-2 border-b py-2">
                    {action}
                    <nav
                      aria-label="Library sections"
                      className="flex flex-wrap items-center gap-2"
                    >
                      <a
                        href="#library-candidates"
                        className={buttonVariants({
                          variant: "secondary",
                          size: "compact",
                        })}
                      >
                        Candidates
                      </a>
                      <a
                        href="#library-revisions"
                        className={buttonVariants({
                          variant: "secondary",
                          size: "compact",
                        })}
                      >
                        Revisions
                      </a>
                      <a
                        href="#library-inspection"
                        className={buttonVariants({
                          variant: "secondary",
                          size: "compact",
                        })}
                      >
                        Inspect PNG
                      </a>
                    </nav>
                  </div>
                  <div id="library-candidates" className="scroll-mt-40">
                    {candidates}
                  </div>
                  <div id="library-revisions" className="scroll-mt-40">
                    <RevisionCorrections
                      orpc={orpc}
                      project={openProject}
                      approvedCandidateIds={approvedCandidateIds}
                    />
                  </div>
                  <div id="library-inspection" className="scroll-mt-40">
                    <ExportInspection
                      exports={orpc.exports}
                      projectId={openProject.id}
                      choosePng={chooseExportPng}
                    />
                  </div>
                </>
              )}
              renderCandidateTools={(candidate) => (
                <>
                  <PixelGridEditor
                    editing={orpc.editing}
                    styles={orpc.styles}
                    projectId={openProject.id}
                    input={candidate}
                    renderApproval={renderSavedApproval}
                    approvedCandidateIds={approvedCandidateIds}
                  />
                  <BackgroundRemoval
                    editing={orpc.editing}
                    projectId={openProject.id}
                    candidate={candidate}
                    renderResult={(saved, png, result) => (
                      <>
                        {result.requiresGridPreparation !== true &&
                          renderSavedApproval(saved, png)}
                        <PixelGridEditor
                          editing={orpc.editing}
                          styles={orpc.styles}
                          projectId={openProject.id}
                          input={saved}
                          renderApproval={renderSavedApproval}
                          approvedCandidateIds={approvedCandidateIds}
                        />
                      </>
                    )}
                  />
                  <PaletteLock
                    editing={orpc.editing}
                    styles={orpc.styles}
                    projectId={openProject.id}
                    candidate={candidate}
                    renderApproval={renderSavedApproval}
                  />
                </>
              )}
            />
          </section>
        </TabsContent>
        <TabsContent value="art-direction" keepMounted className="min-w-0">
          <section
            className="mx-auto max-w-[1100px] space-y-4"
            aria-labelledby="art-direction-heading"
          >
            <WorkspaceHeading
              id="art-direction-heading"
              title="Art Direction"
              description="Define the visual style of your project. Save a palette, then create an optional Style Profile to reuse when generating."
            />
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <SavedStyleProfile
                styles={orpc.styles}
                jobs={orpc.jobs}
                projectId={openProject.id}
                generationRecords={openProject.generationRecords}
              />
              <SavedPalettes styles={orpc.styles} projectId={openProject.id} />
            </div>
          </section>
        </TabsContent>
        <TabsContent value="generation" keepMounted className="min-w-0">
          <section aria-labelledby="generation-heading" className="space-y-4">
            <WorkspaceHeading
              id="generation-heading"
              title="Generation workspace"
              description="Choose the style for this job, generate candidates, and track their progress."
            />
            <JobQueue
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
                variantReferenceRevisionId
              ) => (
                <CandidateApproval
                  assets={orpc.assets}
                  projects={orpc.projects}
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
                />
              )}
              renderCandidateTools={(
                candidate,
                target,
                selection,
                variantReferenceRevisionId,
                hd
              ) => (
                <>
                  {hd !== true && (
                    <PixelGridEditor
                      editing={orpc.editing}
                      styles={orpc.styles}
                      projectId={openProject.id}
                      input={candidate}
                      initialTarget={target}
                      reviewed={selection}
                      renderApproval={(saved, png) =>
                        renderSavedApproval(
                          saved,
                          png,
                          variantReferenceRevisionId
                        )
                      }
                      approvedCandidateIds={approvedCandidateIds}
                    />
                  )}
                  <BackgroundRemoval
                    editing={orpc.editing}
                    projectId={openProject.id}
                    candidate={candidate}
                    preserveGradients={hd}
                    renderResult={(saved, png, result) =>
                      result.requiresGridPreparation === true ? (
                        <PixelGridEditor
                          editing={orpc.editing}
                          styles={orpc.styles}
                          projectId={openProject.id}
                          input={saved}
                          initialTarget={target}
                          renderApproval={(corrected, preview) =>
                            renderSavedApproval(
                              corrected,
                              preview,
                              variantReferenceRevisionId
                            )
                          }
                          approvedCandidateIds={approvedCandidateIds}
                        />
                      ) : (
                        renderSavedApproval(
                          saved,
                          png,
                          variantReferenceRevisionId
                        )
                      )
                    }
                  />
                </>
              )}
              diagnosis={
                diagnosis.isError ? undefined : (diagnosis.data ?? undefined)
              }
            />
          </section>
        </TabsContent>
        <TabsContent value="connection" keepMounted className="min-w-0">
          <div className="mx-auto max-w-[640px]">{connection}</div>
        </TabsContent>
      </Tabs>
    </div>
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
    <main className="bg-workbench-background text-workbench-text flex min-h-screen flex-col">
      <header className="border-workbench-divider bg-workbench-sidebar flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-6">
        <p className="text-subhead font-semibold">GameArtCraft</p>
        {version && (
          <div className="text-caption text-workbench-muted-text flex flex-wrap gap-x-3 gap-y-1 font-mono">
            <span>Application: {version.appVersion}</span>
            <span>Core: {version.coreVersion}</span>
          </div>
        )}
      </header>
      <div className="mx-auto w-full max-w-[1800px] flex-1 px-4 py-4 sm:px-6 sm:py-6">
        {!version && (
          <Card className="mb-3">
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
        {orpc && <ProjectWorkspace orpc={orpc} />}
      </div>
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
