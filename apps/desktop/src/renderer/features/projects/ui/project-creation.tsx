import { MAX_LIBRARY_SEARCH_LENGTH } from "@gameartcraft/contracts";
import type { GenerationJob, Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import { Input } from "@gameartcraft/ui/components/input";
import { Kbd } from "@gameartcraft/ui/components/kbd";
import { Tabs, TabsList, TabsTrigger } from "@gameartcraft/ui/components/tabs";
import {
  useFormatForAria,
  useFormatForDisplay,
  useHotkey,
} from "@tanstack/react-hotkeys";
import { skipToken, useMutation, useQuery } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import {
  ChevronsUpDown,
  FolderIcon,
  Search,
  FolderOpenIcon,
  FolderPlusIcon,
  LogOutIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import type { ConnectionStatus } from "../../ai-connection/ui/connection-status";
import { useOnline } from "../../ai-connection/ui/use-online";
import { useProjectLibraryStore } from "../../library/ui/library-state";
import type { LibraryStore } from "../../library/ui/library-state";
import {
  projectError,
  ProjectLauncher,
  useProjectLauncher,
} from "./forms/create-project-form";
import type { ProjectsQueryUtils } from "./use-set-current-project";
import { useSetCurrentProject } from "./use-set-current-project";

export type WorkspaceView = "library" | "generate" | "jobs" | "art-direction";

const viewLabels: Record<WorkspaceView, string> = {
  library: "Library",
  generate: "Generate",
  jobs: "Jobs",
  "art-direction": "Art Direction",
};

interface Props {
  projects: ProjectsQueryUtils;
  chooseFolder: () => Promise<string | null>;
  codexStatus?: ConnectionStatus;
  renderConnection?: (
    project: Project | null,
    backLabel: string,
    close: () => void
  ) => ReactNode;
  version?: { appVersion: string; coreVersion: string };
  jobs?: Pick<CoreQueryUtils["jobs"], "list" | "preview">;
  renderWorkspace?: (
    project: Project,
    view: WorkspaceView,
    library: LibraryStore,
    navigate: (view: WorkspaceView) => void,
    openConnection: () => void
  ) => ReactNode;
}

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

function showWorkspaceNavigation(
  renderWorkspace: Props["renderWorkspace"],
  connectionOpen: boolean,
  closing: boolean
) {
  return renderWorkspace !== undefined && !connectionOpen && !closing;
}

/** A stopped Job the user still has to act on. */
function needsAttention(job: GenerationJob) {
  return (
    !job.canCancel &&
    (job.persistenceFailure !== null ||
      job.slots.some(
        (slot) => slot.retryEligible && slot.status !== "cancelled"
      ))
  );
}

/** Running jobs first: they feed the pill, the badge only counts them. */
function titlebarJobs(jobs: GenerationJob[]) {
  const activeJobs = jobs.filter((job) => job.canCancel);
  return {
    activeJobs,
    pillJobs: [...activeJobs, ...jobs.filter(needsAttention)],
  };
}

function readyForReview(
  job: GenerationJob,
  approvedResults: ReadonlySet<string>
) {
  return job.slots.filter((slot) =>
    slot.attempts.some(
      ({ candidate, artifactInvalid, preparation }) =>
        candidate !== null &&
        !artifactInvalid &&
        (preparation === undefined || preparation === "locked") &&
        !approvedResults.has(candidate.resultId)
    )
  ).length;
}

function activitySummary(
  job: GenerationJob,
  attention: boolean,
  review: boolean
) {
  let suffix = "";
  if (attention) {
    const failures = job.slots.filter(
      (slot) => slot.status === "failed"
    ).length;
    suffix = failures > 0 ? ` · ${failures} failed` : " · Check job";
  } else if (review) {
    suffix = " · to review";
  }
  return `${job.verifiedCount}/${job.slots.length} ready${suffix}`;
}

function JobActivity({
  jobs,
  jobQueries,
  onClick,
  reviewCount,
}: {
  jobs: GenerationJob[];
  jobQueries?: Pick<CoreQueryUtils["jobs"], "preview">;
  onClick: () => void;
  reviewCount: number;
}) {
  const job = jobs.at(0);
  const attention = job !== undefined && needsAttention(job);
  const review = job !== undefined && !job.canCancel && reviewCount > 0;
  const summary = job ? activitySummary(job, attention, review) : "";
  let tone = "";
  if (job) {
    tone = attention ? "warning" : "success";
  }
  const candidate = job?.slots
    .flatMap((slot) => slot.attempts)
    .find(
      (attempt) => attempt.candidate !== null && !attempt.artifactInvalid
    )?.candidate;
  const preview = useQuery(
    jobQueries && job && candidate
      ? jobQueries.preview.queryOptions({
          input: {
            projectId: job.request.projectId,
            jobId: job.id,
            resultId: candidate.resultId,
          },
          networkMode: "always",
          retry: false,
        })
      : { queryKey: ["project-titlebar", "no-candidate"], queryFn: skipToken }
  );
  return (
    <button
      type="button"
      className="workbench-activity"
      data-review={review && !attention}
      data-attention={attention}
      data-idle={job === undefined}
      title={
        job === undefined ? undefined : `${job.request.prompt} · ${summary}`
      }
      onClick={onClick}
      aria-label={
        job
          ? `${job.request.prompt} ${summary} · Open Jobs`
          : "No active jobs · Open Jobs"
      }
    >
      <span className="workbench-activity-icon" aria-hidden="true">
        {preview.isSuccess ? (
          <img src={preview.data} alt="" />
        ) : (
          <span className={`status-dot ${tone}`} />
        )}
      </span>
      {job ? (
        <>
          <span className="workbench-activity-title" title={job.request.prompt}>
            {job.request.prompt}
          </span>
          <span className="workbench-activity-bars" aria-hidden="true">
            {job.slots.map((slot, index) => (
              <i key={slot.id} data-ready={index < job.verifiedCount} />
            ))}
          </span>
          <span className="workbench-activity-count">{summary}</span>
        </>
      ) : (
        <span className="workbench-activity-title">No active jobs</span>
      )}
    </button>
  );
}

function TitlebarTools({
  jobs,
  jobQueries,
  library,
  onNavigate,
  view,
  reviewCount,
}: {
  jobs: GenerationJob[];
  reviewCount: number;
  jobQueries?: Pick<CoreQueryUtils["jobs"], "preview">;
  library: LibraryStore;
  onNavigate: (view: WorkspaceView) => void;
  view: WorkspaceView;
}) {
  const state = useSelector(library, (value) => value);
  const input = useRef<HTMLInputElement>(null);
  const displayShortcut = useFormatForDisplay();
  const ariaShortcut = useFormatForAria();
  useHotkey(
    "Mod+K",
    () => {
      input.current?.focus();
    },
    {
      enabled: view !== "library" || state.detail !== undefined,
      ignoreInputs: true,
    }
  );
  return (
    <div className="workbench-titlebar-tools">
      <JobActivity
        jobs={jobs}
        jobQueries={jobQueries}
        reviewCount={reviewCount}
        onClick={() => {
          onNavigate("jobs");
        }}
      />
      <search>
        <form
          className="workbench-search"
          onSubmit={(event) => {
            event.preventDefault();
            library.actions.submitSearch();
            onNavigate("library");
          }}
        >
          <Search size={14} aria-hidden="true" />
          <Input
            aria-label="Search assets"
            aria-keyshortcuts={ariaShortcut("Mod+K")}
            ref={input}
            placeholder="Search assets…"
            maxLength={MAX_LIBRARY_SEARCH_LENGTH}
            value={state.search}
            onChange={(event) => {
              library.actions.searchAll(event.target.value);
            }}
          />
          <Kbd aria-hidden="true">{displayShortcut("Mod+K")}</Kbd>
        </form>
      </search>
    </div>
  );
}

function latestReviewJob(jobs: GenerationJob[], project: Project | null) {
  const results = new Set(
    project?.generationRecords.flatMap((entry) =>
      entry.approvedCandidateResultId === undefined
        ? []
        : [entry.approvedCandidateResultId]
    )
  );
  for (const job of jobs) {
    if (!job.canCancel && !needsAttention(job)) {
      const count = readyForReview(job, results);
      if (count > 0) {
        return { job, count };
      }
    }
  }
  return null;
}

function projectJobIndicators(
  jobs: GenerationJob[],
  project: Project | null,
  view: WorkspaceView
) {
  const { activeJobs, pillJobs } = titlebarJobs(jobs);
  const reviewing =
    view === "generate" && pillJobs.length === 0
      ? latestReviewJob(jobs, project)
      : null;
  const reviewCount = reviewing?.count ?? 0;
  return {
    row: reviewing ? [reviewing.job] : pillJobs,
    reviewCount,
    badge: activeJobs.length || reviewCount,
  };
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
  jobs,
  library,
}: {
  project: Project | null;
  busy: boolean;
  unavailable: boolean;
  hasWorkspace: boolean;
  view: WorkspaceView;
  launcher: ReturnType<typeof useProjectLauncher>;
  onClose: () => void;
  onNavigate: (view: WorkspaceView) => void;
  jobs?: Pick<CoreQueryUtils["jobs"], "list" | "preview">;
  library: LibraryStore;
}) {
  const listing = useQuery(
    jobs && project
      ? jobs.list.queryOptions({
          input: { projectId: project.id },
          networkMode: "always",
          retry: false,
          refetchInterval: 500,
        })
      : { queryKey: ["project-titlebar", "no-jobs"], queryFn: skipToken }
  );
  const { row, reviewCount, badge } = projectJobIndicators(
    listing.data ?? [],
    project,
    view
  );
  const workspaceOpen = project !== null && hasWorkspace;
  return (
    <header
      className="workbench-titlebar"
      data-open-project={workspaceOpen ? "true" : undefined}
    >
      <DropdownMenu>
        <DropdownMenuTrigger className="project-switcher" disabled={busy}>
          <span className="project-folder-icon">
            {project ? (
              <span className="project-pixel-icon" aria-hidden="true" />
            ) : (
              <FolderIcon size={15} aria-hidden="true" />
            )}
          </span>
          <span className="project-switcher-text">
            <strong>{project?.name ?? "No project"}</strong>
            <span title={project?.folder}>
              {project?.folder ?? "Choose a folder to start"}
            </span>
            <span className="sr-only">Project switcher</span>
          </span>
          {project && (
            <ChevronsUpDown
              size={14}
              aria-hidden="true"
              className="project-switcher-chevron"
            />
          )}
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
      {workspaceOpen && (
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
            <TabsTrigger value="jobs">
              Jobs
              {badge > 0 && (
                <span className="workbench-job-badge" aria-hidden="true">
                  {badge}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="art-direction">Art Direction</TabsTrigger>
          </TabsList>
        </Tabs>
      )}
      {workspaceOpen && (
        <TitlebarTools
          jobs={row}
          view={view}
          reviewCount={reviewCount}
          jobQueries={jobs}
          library={library}
          onNavigate={onNavigate}
        />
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
  codex: ConnectionStatus;
  connection?: () => void;
  version?: Props["version"];
  blocked: boolean;
  closing: boolean;
}) {
  let projectTone = project && !closing ? "success" : "";
  if (blocked) {
    projectTone = "warning";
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
        <span>Project</span>{" "}
        <strong>
          {project && status.endsWith(" · Writable") ? "Writable" : status}
        </strong>
      </output>
      <div className="workbench-status-item">
        <span
          className="status-dot connection-status-dot"
          data-tone={codex.tone}
        />
        <span>Codex</span> <strong>{codex.label}</strong>
        {connection && (
          <Button
            variant="ghost"
            className="workbench-connection-link"
            size="sm"
            onClick={connection}
            aria-label="AI Connection →"
          >
            AI Connection →
          </Button>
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

function useConnectionNavigation() {
  const [connectionOpen, setConnectionOpen] = useState(false);
  const connectionRoot = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const exitConnection = useCallback(() => {
    setConnectionOpen(false);
    returnFocus.current?.focus();
  }, []);
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        exitConnection();
      }
    };
    if (connectionOpen) {
      connectionRoot.current?.querySelector("button")?.focus();
      window.addEventListener("keydown", onEscape);
    }
    return () => {
      window.removeEventListener("keydown", onEscape);
    };
  }, [connectionOpen, exitConnection]);
  const toggleConnection = () => {
    if (connectionOpen) {
      exitConnection();
    } else {
      returnFocus.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setConnectionOpen(true);
    }
  };
  return { connectionOpen, connectionRoot, exitConnection, toggleConnection };
}

function projectOpening(launcher: ReturnType<typeof useProjectLauncher>) {
  return (
    launcher.open.isPending ||
    launcher.create.isPending ||
    (!launcher.creating && launcher.inspect.isPending)
  );
}

export function ProjectCreation({
  projects,
  chooseFolder,
  codexStatus,
  renderConnection,
  version,
  renderWorkspace,
  jobs,
}: Props) {
  const current = useQuery(
    projects.current.queryOptions({ retry: false, networkMode: "always" })
  );
  const setCurrent = useSetCurrentProject(projects);
  const launcher = useProjectLauncher(projects, chooseFolder);
  const [view, setView] = useState<WorkspaceView>("library");
  // Keep the open Project available if a refresh reports damaged saved media.
  const project = current.data ?? null;
  const library = useProjectLibraryStore(project?.id);
  const { connectionOpen, connectionRoot, exitConnection, toggleConnection } =
    useConnectionNavigation();
  const online = useOnline();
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
  const opening = projectOpening(launcher);
  const busy = close.isPending || launcher.pending || current.isPending;
  const status = localStatus(
    project,
    current.isPending,
    current.isError,
    opening,
    launcher.blocked,
    close.isPending
  );
  const codex = codexStatus ?? {
    label: online ? "Not checked" : "Offline",
    tone: "neutral",
  };
  return (
    <div className="workbench-shell">
      <ProjectTitlebar
        project={project}
        busy={busy}
        unavailable={current.isError}
        hasWorkspace={showWorkspaceNavigation(
          renderWorkspace,
          connectionOpen,
          close.isPending
        )}
        view={view}
        launcher={launcher}
        onClose={() => {
          close.mutate();
        }}
        onNavigate={setView}
        jobs={jobs}
        library={library}
      />
      <div className="workbench-content" hidden={connectionOpen}>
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
        {current.data !== undefined &&
          (project ? (
            <div
              key={project.id}
              className="workbench-project"
              inert={close.isPending}
            >
              {renderWorkspace?.(
                project,
                view,
                library,
                setView,
                toggleConnection
              ) ?? (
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
      {connectionOpen && renderConnection && (
        <div ref={connectionRoot} className="workbench-connection-surface">
          {renderConnection(
            project,
            project ? viewLabels[view] : "Projects",
            exitConnection
          )}
        </div>
      )}
      <StatusBar
        project={project}
        status={status}
        codex={codex}
        connection={
          renderConnection === undefined ? undefined : toggleConnection
        }
        version={version}
        blocked={launcher.blocked}
        closing={close.isPending}
      />
    </div>
  );
}
