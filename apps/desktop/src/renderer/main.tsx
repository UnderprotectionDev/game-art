import { Button } from "@gameartcraft/ui/components/button";
import { Card, CardContent } from "@gameartcraft/ui/components/card";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import {
  QueryClient,
  QueryClientProvider,
  skipToken,
  useQuery,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import { ConnectionDiagnostics } from "./features/ai-connection/ui/connection-diagnostics";
import { PngImport } from "./features/candidates/ui/png-import";
import { PaletteLock } from "./features/editor/ui/palette-lock";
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
} from "./ipc/system";

import "@gameartcraft/ui/styles.css";

const queryClient = new QueryClient();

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
  const openProject = project.data;
  return (
    <div
      className={
        project.data
          ? "grid items-start gap-4 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]"
          : "mx-auto max-w-[620px]"
      }
    >
      <aside aria-label="Project and connection" className="min-w-0 space-y-4">
        <ProjectCreation
          projects={orpc.projects}
          chooseFolder={chooseProjectFolder}
        />
        <ConnectionDiagnostics
          codex={orpc.codex}
          chooseExecutable={chooseCodexExecutable}
        />
      </aside>
      {openProject && (
        <div key={openProject.id} className="min-w-0 space-y-4">
          <SavedPalettes styles={orpc.styles} projectId={openProject.id} />
          <SavedStyleProfile
            styles={orpc.styles}
            jobs={orpc.jobs}
            projectId={openProject.id}
            generationRecords={openProject.generationRecords}
          />
          <PngImport
            assets={orpc.assets}
            projectId={openProject.id}
            choosePng={chooseImportPng}
            renderCandidateTools={(candidate) => (
              <PaletteLock
                editing={orpc.editing}
                styles={orpc.styles}
                projectId={openProject.id}
                candidate={candidate}
              />
            )}
          />
          <JobQueue
            jobs={orpc.jobs}
            styles={orpc.styles}
            projectId={openProject.id}
            generationRecords={openProject.generationRecords}
            diagnosis={
              diagnosis.isError ? undefined : (diagnosis.data ?? undefined)
            }
          />
        </div>
      )}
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
