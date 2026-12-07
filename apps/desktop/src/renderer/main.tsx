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
import { JobQueue } from "./features/jobs/ui/job-queue";
import { ProjectCreation } from "./features/projects/ui/project-creation";
import { subscribeToCore } from "./ipc/client";
import type { CoreQueryUtils } from "./ipc/client";
import { chooseCodexExecutable, chooseProjectFolder } from "./ipc/system";

import "@gameartcraft/ui/styles.css";

const queryClient = new QueryClient();

function ProjectJobs({ orpc }: { orpc: CoreQueryUtils }) {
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
  const result = diagnosis.data;
  const canGenerate =
    result?.status === "chatgptSession" &&
    result.imageGenerationCapability === true &&
    result.imageToolStatus !== "unavailable";
  return project.data ? (
    <JobQueue
      key={project.data.id}
      jobs={orpc.jobs}
      projectId={project.data.id}
      canGenerate={canGenerate}
    />
  ) : null;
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
      ? orpc.version.queryOptions({ retry: false })
      : { queryKey: ["core", "connecting"], queryFn: skipToken }
  );
  let message = "Connecting to core…";
  if (isError) {
    message = "Core unavailable";
  }
  return (
    <main className="bg-workbench-background text-workbench-text flex min-h-screen flex-col">
      <header className="border-workbench-divider flex items-center justify-between gap-2 border-b px-6 py-3">
        <p className="text-subhead font-semibold">GameArtCraft</p>
        {version && (
          <div className="text-caption text-workbench-muted-text flex flex-wrap gap-x-3 gap-y-1 font-mono">
            <span>Application: {version.appVersion}</span>
            <span>Core: {version.coreVersion}</span>
          </div>
        )}
      </header>
      <div className="mx-auto w-full max-w-[620px] flex-1 px-6 py-6">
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
        {orpc && (
          <ProjectCreation
            projects={orpc.projects}
            chooseFolder={chooseProjectFolder}
          />
        )}
        {orpc && (
          <ConnectionDiagnostics
            codex={orpc.codex}
            chooseExecutable={chooseCodexExecutable}
          />
        )}
        {orpc && <ProjectJobs orpc={orpc} />}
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
