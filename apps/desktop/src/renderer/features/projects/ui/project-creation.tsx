import type { CodexDiagnosis, Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@gameartcraft/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@gameartcraft/ui/components/tabs";
import { onlineManager, useMutation, useQuery } from "@tanstack/react-query";
import {
  FolderIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  LogOutIcon,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

import {
  projectError,
  ProjectLauncher,
  useProjectLauncher,
} from "./forms/create-project-form";
import type { ProjectsQueryUtils } from "./use-set-current-project";
import { useSetCurrentProject } from "./use-set-current-project";

export type WorkspaceView = "library" | "generate" | "jobs" | "art-direction";

interface Props {
  projects: ProjectsQueryUtils;
  chooseFolder: () => Promise<string | null>;
  diagnosis?: CodexDiagnosis;
  connection?: ReactNode;
  version?: { appVersion: string; coreVersion: string };
  renderWorkspace?: (project: Project, view: WorkspaceView) => ReactNode;
}

const subscribeOnline = (listener: () => void) =>
  onlineManager.subscribe(listener);
const isOnline = () => onlineManager.isOnline();

function localStatus(
  project: Project | null,
  checking: boolean,
  unavailable: boolean,
  opening: boolean,
  blocked: boolean,
  closing: boolean
) {
  if (closing) {
    return "Closing…";
  }
  if (unavailable) {
    return "Unavailable";
  }
  if (checking) {
    return "Checking…";
  }
  if (blocked) {
    return "Blocked";
  }
  if (opening) {
    return "Opening…";
  }
  return project ? `${project.name} · Writable` : "None open";
}

function codexStatus(online: boolean, diagnosis?: CodexDiagnosis) {
  if (!online) {
    return "Offline";
  }
  if (diagnosis?.status === "chatgptSession") {
    return "Connected";
  }
  return diagnosis ? "Needs attention" : "Not checked";
}

function ProjectTitlebar({
  project,
  busy,
  unavailable,
  hasWorkspace,
  view,
  launcher,
  onClose,
  onNavigate,
}: {
  project: Project | null;
  busy: boolean;
  unavailable: boolean;
  hasWorkspace: boolean;
  view: WorkspaceView;
  launcher: ReturnType<typeof useProjectLauncher>;
  onClose: () => void;
  onNavigate: (view: WorkspaceView) => void;
}) {
  return (
    <header className="workbench-titlebar">
      <DropdownMenu>
        <DropdownMenuTrigger className="project-switcher" disabled={busy}>
          <span className="project-folder-icon">
            <FolderIcon size={15} aria-hidden="true" />
          </span>
          <span className="project-switcher-text">
            <strong>{project?.name ?? "No project"}</strong>
            <span title={project?.folder}>
              {project?.folder ?? "Choose a folder to start"}
            </span>
            <span className="sr-only">Project switcher</span>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="min-w-[220px]">
          {!project && !unavailable && (
            <>
              <DropdownMenuItem onClick={launcher.handleStartCreate}>
                <FolderPlusIcon />
                Create project
              </DropdownMenuItem>
              <DropdownMenuItem onClick={launcher.handleStartOpen}>
                <FolderOpenIcon />
                Open project…
              </DropdownMenuItem>
            </>
          )}
          {(project !== null || unavailable) && (
            <DropdownMenuItem
              onClick={() => {
                onClose();
              }}
            >
              <LogOutIcon />
              Close Project
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {project && hasWorkspace && (
        <Tabs
          className="workbench-navigation"
          value={view}
          onValueChange={(value: unknown) => {
            if (
              value === "library" ||
              value === "generate" ||
              value === "jobs" ||
              value === "art-direction"
            ) {
              onNavigate(value);
            }
          }}
        >
          <TabsList aria-label="Project workspace">
            <TabsTrigger value="library">Library</TabsTrigger>
            <TabsTrigger value="generate">Generate</TabsTrigger>
            <TabsTrigger value="jobs">Jobs</TabsTrigger>
            <TabsTrigger value="art-direction">Art Direction</TabsTrigger>
          </TabsList>
        </Tabs>
      )}
    </header>
  );
}

function StatusBar({
  project,
  status,
  codex,
  connection,
  version,
  blocked,
  closing,
}: {
  project: Project | null;
  status: string;
  codex: string;
  connection?: ReactNode;
  version?: Props["version"];
  blocked: boolean;
  closing: boolean;
}) {
  let projectTone = project && !closing ? "success" : "";
  if (blocked) {
    projectTone = "warning";
  }
  let codexTone = codex === "Not checked" ? "" : "warning";
  if (codex === "Connected") {
    codexTone = "success";
  }
  return (
    <footer className="workbench-statusbar">
      <output
        className="workbench-status-item"
        title={
          project
            ? `${project.generationRecords.length} saved ${project.generationRecords.length === 1 ? "result" : "results"} recovered. This app holds write ownership of this project folder.`
            : undefined
        }
      >
        <span className={`status-dot ${projectTone}`} />
        <span>Project</span> <strong>{status}</strong>
      </output>
      <div className="workbench-status-item">
        <span className={`status-dot ${codexTone}`} />
        <span>Codex</span> <strong>{codex}</strong>
        {connection !== undefined && (
          <Dialog>
            <DialogTrigger
              render={
                <Button
                  variant="ghost"
                  className="workbench-connection-link"
                  size="sm"
                />
              }
            >
              AI Connection →
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] w-[640px] overflow-y-auto">
              <DialogTitle className="sr-only">AI Connection</DialogTitle>
              <DialogDescription>
                Local projects and editing remain available without Codex.
              </DialogDescription>
              {connection}
              {version && (
                <p className="text-caption font-mono">
                  Application: {version.appVersion} · Core:{" "}
                  {version.coreVersion}
                </p>
              )}
            </DialogContent>
          </Dialog>
        )}
      </div>
      {version && (
        <span
          className="workbench-version"
          title={`Application: ${version.appVersion} · Core: ${version.coreVersion}`}
        >
          v{version.appVersion}
        </span>
      )}
    </footer>
  );
}

export function ProjectCreation({
  projects,
  chooseFolder,
  diagnosis,
  connection,
  version,
  renderWorkspace,
}: Props) {
  const current = useQuery(
    projects.current.queryOptions({ retry: false, networkMode: "always" })
  );
  const setCurrent = useSetCurrentProject(projects);
  const launcher = useProjectLauncher(projects, chooseFolder);
  const [view, setView] = useState<WorkspaceView>("library");
  const online = useSyncExternalStore(subscribeOnline, isOnline);
  const close = useMutation(
    projects.close.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await setCurrent(null);
        launcher.handleReset();
        setView("library");
      },
      onError: async () => {
        const refreshed = await current.refetch();
        if (refreshed.isSuccess && refreshed.data === null) {
          launcher.handleReset();
          setView("library");
        }
      },
    })
  );
  const project = current.isSuccess ? current.data : null;
  const opening =
    launcher.open.isPending ||
    launcher.create.isPending ||
    (!launcher.creating && launcher.inspect.isPending);
  const busy = close.isPending || launcher.pending || current.isPending;
  const status = localStatus(
    project,
    current.isPending,
    current.isError,
    opening,
    launcher.blocked,
    close.isPending
  );
  const codex = codexStatus(online, diagnosis);
  return (
    <div className="workbench-shell">
      <ProjectTitlebar
        project={project}
        busy={busy}
        unavailable={current.isError}
        hasWorkspace={renderWorkspace !== undefined && !close.isPending}
        view={view}
        launcher={launcher}
        onClose={() => {
          close.mutate();
        }}
        onNavigate={setView}
      />
      <div className="workbench-content">
        {current.isPending && (
          <output className="p-6">Checking project…</output>
        )}
        {current.isError && (
          <div role="alert" className="space-y-3 p-6">
            <p>{projectError(current.error, "Project state unavailable.")}</p>
            <Button
              onClick={() => {
                void current.refetch();
              }}
            >
              Retry
            </Button>{" "}
            <Button
              variant="secondary"
              disabled={close.isPending}
              onClick={() => {
                close.mutate();
              }}
            >
              Close Project
            </Button>
          </div>
        )}
        {close.isError && (
          <div role="alert" className="border-workbench-divider border-b p-3">
            {projectError(
              close.error,
              "Could not confirm project close. Retry."
            )}{" "}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                close.reset();
              }}
            >
              Dismiss
            </Button>
          </div>
        )}
        {current.isSuccess &&
          (project ? (
            <div
              key={project.id}
              className="workbench-project"
              inert={close.isPending}
            >
              {renderWorkspace?.(project, view) ?? (
                <p className="p-4">
                  Project open · {project.generationRecords.length} saved
                  results recovered
                </p>
              )}
            </div>
          ) : (
            <ProjectLauncher launcher={launcher} offline={!online} />
          ))}
      </div>
      <StatusBar
        project={project}
        status={status}
        codex={codex}
        connection={connection}
        version={version}
        blocked={launcher.blocked}
        closing={close.isPending}
      />
    </div>
  );
}
