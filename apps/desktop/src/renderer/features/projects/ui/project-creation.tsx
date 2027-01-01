import { MAX_LIBRARY_SEARCH_LENGTH } from "@gameartcraft/contracts";
import type {
  AppCommand,
  ClipAsset,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@gameartcraft/ui/components/alert-dialog";
import { Button } from "@gameartcraft/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import { Input } from "@gameartcraft/ui/components/input";
import { Kbd } from "@gameartcraft/ui/components/kbd";
import { Toaster, toast } from "@gameartcraft/ui/components/sonner";
import { Tabs, TabsList, TabsTrigger } from "@gameartcraft/ui/components/tabs";
import { formatPath, plainPath } from "@gameartcraft/ui/lib/data-format";
import {
  useFormatForDisplay,
  useHotkey,
  useHotkeys,
} from "@tanstack/react-hotkeys";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import {
  ChevronsUpDown,
  FolderIcon,
  Search,
  FolderOpenIcon,
  FolderPlusIcon,
  LogOutIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import type { ReactElement, ReactNode, RefObject } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import {
  acceptsShortcuts,
  ariaShortcut,
  workspaceShortcuts,
  useSaveShortcut,
} from "../../../shortcuts";
import type { ConnectionStatus } from "../../ai-connection/ui/connection-status";
import { useOnline } from "../../ai-connection/ui/use-online";
import { joinLabels } from "../../animations/store/join-labels";
import { clipListQuery } from "../../animations/ui/clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "../../animations/ui/clip-editor/use-clip-document";
import { isRedrawn } from "../../characters/ui/clips/clip-direction";
import { useDraftBoundary } from "../../editor/ui/workspace/draft-guard";
import { jobListOptions } from "../../jobs/ui/job-queries";
import {
  jobCounts,
  jobTitle,
  openFailures,
} from "../../jobs/ui/job-view-model";
import type { JobOpenRequest } from "../../jobs/ui/job-view-model";
import {
  showGallery,
  useProjectLibraryStore,
} from "../../library/ui/library-state";
import type { LibraryStore } from "../../library/ui/library-state";
import { useSetAsideIds } from "../../library/ui/set-aside";
import type { LibraryNotes } from "../../library/ui/set-aside";
import { ResultCover } from "../../tilesets/ui/components/set-cover";
import {
  reviewDecisions,
  isPlatformJob,
  tilesetRequest,
} from "../../tilesets/ui/tileset-entries";
import type { TilesetOpenRequest } from "../../tilesets/ui/tileset-entries";
import { EffectCover } from "../../vfx/ui/effect-cover";
import {
  projectError,
  ProjectLauncher,
  useProjectLauncher,
} from "./forms/create-project-form";
import { KeyboardShortcuts } from "./keyboard-shortcuts";
import { PngDrop } from "./png-drop";
import { RecentProjectList, useRecentProjects } from "./recent-projects";
import type { RecentProjects } from "./recent-projects";
import type { ProjectsQueryUtils } from "./use-set-current-project";
import { useSetCurrentProject } from "./use-set-current-project";

const views = [
  "library",
  "generate",
  "tilesets",
  "jobs",
  "art-direction",
] as const;
export type WorkspaceView = (typeof views)[number];

type OpenRequest = JobOpenRequest | TilesetOpenRequest;
export type Navigate = (view: WorkspaceView, request?: OpenRequest) => void;

const viewLabels: Record<WorkspaceView, string> = {
  library: "Library",
  generate: "Generate",
  tilesets: "Tilesets",
  jobs: "Jobs",
  "art-direction": "Art Direction",
};

interface Props {
  projects: ProjectsQueryUtils;
  chooseFolder: () => Promise<string | null>;
  recents?: RecentProjects;
  /** Native menu items; returns the unsubscribe function. */
  subscribeToCommands?: (run: (command: AppCommand) => void) => () => void;
  codexStatus?: ConnectionStatus;
  /** Said beside the Codex status in place of the connection link. */
  offlineNote?: string;
  godotStatus?: ReactNode;
  renderConnection?: (
    project: Project | null,
    backLabel: string,
    close: () => void
  ) => ReactNode;
  version?: { appVersion: string; coreVersion: string };
  coreStatus?: "reconnecting" | "failed";
  /** The latest change of the open Project missed the disk. */
  writeFailed?: boolean;
  jobs?: Pick<CoreQueryUtils["jobs"], "list" | "preview">;
  clips?: ClipsQueryUtils;
  tilesets?: CoreQueryUtils["tilesets"];
  vfx?: CoreQueryUtils["vfx"];
  libraryNotes?: LibraryNotes;
  renderWorkspace?: (
    project: Project,
    view: WorkspaceView,
    library: LibraryStore,
    navigate: Navigate,
    openConnection: () => void,
    reviewRequest?: JobOpenRequest,
    tilesetRequest?: TilesetOpenRequest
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
  closing: boolean
) {
  return renderWorkspace !== undefined && !closing;
}

/** A stopped Job the user still has to act on. A picture that arrived is for
 * the review, whatever its turn did afterwards. */
function needsAttention(job: GenerationJob) {
  return (
    !job.canCancel &&
    (job.persistenceFailure !== null ||
      job.slots.some(
        (slot) =>
          slot.retryEligible &&
          slot.status !== "cancelled" &&
          slot.status !== "candidateTurnIncomplete"
      ))
  );
}

function titlebarJobs(
  jobs: GenerationJob[],
  /** Jobs whose failures are behind them. */
  decided: ReadonlySet<string>
) {
  const activeJobs = jobs.filter((job) => job.canCancel);
  return {
    activeJobs,
    pillJobs: [
      ...activeJobs.filter(({ paused }) => !paused),
      ...activeJobs.filter(({ paused }) => paused),
      ...jobs.filter(
        (job) =>
          needsAttention(job) && !decided.has(job.id) && !isRedrawn(job, jobs)
      ),
    ],
  };
}

function activitySummary(
  job: GenerationJob,
  attention: boolean,
  reviewCount: number,
  onlyClips: boolean
) {
  if (reviewCount > 0) {
    const noun = reviewCount === 1 ? "clip " : "clips ";
    return `${reviewCount} ${onlyClips ? noun : ""}to review`;
  }
  let suffix = "";
  if (attention) {
    const failures = job.slots.filter(
      (slot) => slot.status === "failed"
    ).length;
    if (failures > 0) {
      // Short form so the failure count fits the pill next to the title.
      return `${job.verifiedCount}/${job.slots.length} · ${failures} failed`;
    }
    suffix = " · Check job";
  }
  return `${job.verifiedCount}/${job.slots.length} ready${suffix}`;
}

/** A small picture of the first result; `children` stand in without one. */
function ActivityIcon({
  job,
  resultId,
  jobQueries,
  tilesets,
  vfx,
  children,
}: {
  job: GenerationJob;
  resultId: string;
  jobQueries?: Pick<CoreQueryUtils["jobs"], "preview">;
  tilesets?: CoreQueryUtils["tilesets"];
  vfx?: CoreQueryUtils["vfx"];
  children: ReactElement;
}) {
  const { projectId } = job.request;
  const platform = isPlatformJob(job);
  const effect = job.request.vfx && vfx;
  const preview = useQuery(
    jobQueries && !platform && !effect
      ? jobQueries.preview.queryOptions({
          input: { projectId, jobId: job.id, resultId },
          networkMode: "always",
          retry: false,
        })
      : { queryKey: ["project-titlebar", "no-candidate"], queryFn: skipToken }
  );
  if (preview.isSuccess) {
    return <img src={preview.data} alt="" />;
  }
  if (effect) {
    return (
      <EffectCover
        vfx={effect}
        projectId={projectId}
        jobId={job.id}
        resultId={resultId}
      >
        {children}
      </EffectCover>
    );
  }
  return platform && tilesets ? (
    <ResultCover
      tilesets={tilesets}
      projectId={projectId}
      resultId={resultId}
      size={18}
    >
      {children}
    </ResultCover>
  ) : (
    children
  );
}

function JobActivity({
  jobs,
  jobQueries,
  tilesets,
  vfx,
  onClick,
  reviewCount,
  onlyClips,
}: {
  jobs: GenerationJob[];
  jobQueries?: Pick<CoreQueryUtils["jobs"], "preview">;
  tilesets?: CoreQueryUtils["tilesets"];
  vfx?: CoreQueryUtils["vfx"];
  onClick: () => void;
  reviewCount: number;
  /** Everything to review is a clip. */
  onlyClips: boolean;
}) {
  const job = jobs.at(0);
  const review = reviewCount > 0;
  const attention = !review && job !== undefined && needsAttention(job);
  const summary = job
    ? activitySummary(job, attention, reviewCount, onlyClips)
    : "";
  let tone = "";
  if (job) {
    tone = attention ? "warning" : "success";
  }
  const candidate = job?.slots
    .flatMap((slot) => slot.attempts)
    .find(
      (attempt) => attempt.candidate !== null && !attempt.artifactInvalid
    )?.candidate;
  const dot = <span className={`status-dot ${tone}`} />;
  return (
    <button
      type="button"
      className="workbench-activity"
      data-review={review}
      data-attention={attention}
      data-idle={job === undefined}
      title={
        job === undefined ? undefined : `${job.request.prompt} · ${summary}`
      }
      onClick={onClick}
      aria-label={
        job
          ? `${job.request.prompt} ${summary} · ${review ? "Review candidates" : "Open Jobs"}`
          : "No active jobs · Open Jobs"
      }
    >
      <span className="workbench-activity-icon" aria-hidden="true">
        {job && candidate ? (
          <ActivityIcon
            job={job}
            resultId={candidate.resultId}
            jobQueries={jobQueries}
            tilesets={tilesets}
            vfx={vfx}
          >
            {dot}
          </ActivityIcon>
        ) : (
          dot
        )}
      </span>
      {job ? (
        <>
          <span className="workbench-activity-title" title={job.request.prompt}>
            {jobTitle(job)}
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
  tilesets,
  vfx,
  library,
  onNavigate,
  view,
  reviewCount,
  onlyClips,
}: {
  jobs: GenerationJob[];
  reviewCount: number;
  onlyClips: boolean;
  jobQueries?: Pick<CoreQueryUtils["jobs"], "preview">;
  tilesets?: CoreQueryUtils["tilesets"];
  vfx?: CoreQueryUtils["vfx"];
  library: LibraryStore;
  onNavigate: Navigate;
  view: WorkspaceView;
}) {
  const drafts = useDraftBoundary();
  const state = useSelector(library, (value) => value);
  const input = useRef<HTMLInputElement>(null);
  const display = useFormatForDisplay();
  useHotkey(
    workspaceShortcuts.search,
    () => {
      input.current?.focus();
      input.current?.select();
    },
    { enabled: () => acceptsShortcuts(input.current) }
  );
  const candidates = view === "library" && state.filter === "candidates";
  return (
    <div className="workbench-titlebar-tools">
      <JobActivity
        jobs={jobs}
        jobQueries={jobQueries}
        tilesets={tilesets}
        vfx={vfx}
        reviewCount={reviewCount}
        onlyClips={onlyClips}
        onClick={() => {
          const [job] = jobs;
          onNavigate(
            "jobs",
            job === undefined
              ? undefined
              : { jobId: job.id, mode: reviewCount > 0 ? "review" : "detail" }
          );
        }}
      />
      <search>
        <form
          className="workbench-search"
          data-filled={state.search !== ""}
          onSubmit={(event) => {
            event.preventDefault();
            drafts.request(() => {
              library.actions.submitSearch(view === "library");
              onNavigate("library");
            }, "library");
          }}
        >
          <Search size={14} aria-hidden="true" />
          <Input
            id="library-search"
            aria-label="Search assets"
            aria-keyshortcuts={ariaShortcut(workspaceShortcuts.search)}
            ref={input}
            placeholder={candidates ? "Name or ID…" : "Search assets…"}
            maxLength={MAX_LIBRARY_SEARCH_LENGTH}
            value={state.search}
            onChange={(event) => {
              library.actions.search(event.target.value);
            }}
            onKeyDown={(event) => {
              if (
                event.key === "Escape" &&
                !event.nativeEvent.isComposing &&
                state.search !== ""
              ) {
                event.preventDefault();
                event.stopPropagation();
                library.actions.search("");
              }
            }}
          />
          {state.search === "" && (
            <Kbd aria-hidden="true">{display(workspaceShortcuts.search)}</Kbd>
          )}
        </form>
      </search>
    </div>
  );
}

function projectJobIndicators(
  jobs: GenerationJob[],
  project: Project | null,
  setAside: ReadonlySet<string>,
  approvedClips: readonly ClipAsset[] | undefined
) {
  const decisions = reviewDecisions(
    jobs,
    project?.generationRecords ?? [],
    setAside,
    approvedClips
  );
  const decided = new Set<string>();
  const results = jobs.map((job) => {
    const counts = jobCounts(job, decisions.approved, decisions.setAside);
    const { candidates, unapproved, failed } = counts;
    if (failed.length > 0 && openFailures(counts).length === 0) {
      decided.add(job.id);
    }
    const clip = job.request.motion !== undefined && candidates.length > 0;
    // Until the approved clips are known, a clip's review may be over.
    const known = !clip || approvedClips !== undefined;
    return { job, count: known ? unapproved.length : 0, clip };
  });
  const { activeJobs, pillJobs } = titlebarJobs(jobs, decided);
  const reviewable = results.filter(({ count }) => count > 0);
  const newest = reviewable[0]?.job;
  // The Jobs tab keeps the review count, so work in progress goes first here.
  const drawing = activeJobs.some(({ paused }) => !paused);
  const showsReview = newest !== undefined && !drawing;
  return {
    row: showsReview ? [newest] : pillJobs,
    showsReview,
    announced: results.filter(
      ({ job, count, clip }) => !job.canCancel && (clip || count > 0)
    ),
    reviewCount: reviewable.reduce((total, { count }) => total + count, 0),
    onlyClips: reviewable.every(({ clip }) => clip),
    activeCount: activeJobs.length,
  };
}

function JobCompletion({
  announced,
  jobs,
}: {
  announced: { job: GenerationJob; count: number }[];
  jobs: GenerationJob[] | undefined;
}) {
  const output = useRef<HTMLOutputElement>(null);
  const previous = useRef<Set<string> | undefined>(undefined);
  useEffect(() => {
    if (jobs === undefined) {
      return;
    }
    const before = previous.current;
    previous.current = new Set(
      jobs.filter((job) => !job.canCancel).map((job) => job.id)
    );
    if (before === undefined) {
      return;
    }
    const finished = announced.filter(({ job }) => !before.has(job.id));
    if (output.current !== null && finished.length > 0) {
      output.current.textContent = finished
        .map(({ job, count }) =>
          count > 0
            ? `${jobTitle(job)} finished. ${count} to review.`
            : `${jobTitle(job)} finished.`
        )
        .join(" ");
    }
  }, [jobs, announced]);
  return (
    <output ref={output} aria-label="Job completion" className="sr-only" />
  );
}

const clearOfRailAndStatusBar = { right: 356, bottom: 46 };

/** Messages of the open project, shown over AI Connection too. */
function ProjectMessages({ project }: { project: Project | null }) {
  return project && <Toaster offset={clearOfRailAndStatusBar} />;
}

/** What closing stops, in the words of the jobs it stops. */
function closeImpact(jobs: GenerationJob[] | null | undefined) {
  const stop =
    "Closing stops the request that is running. Checked PNGs stay. Candidates that were not sent yet wait until you reopen the project and choose Continue.";
  if (jobs === null || jobs === undefined) {
    return `The current job status could not be verified. ${stop}`;
  }
  const names =
    jobs.length > 3
      ? `${jobs.length} jobs`
      : joinLabels(jobs.map((job) => jobTitle(job)));
  return `${names} ${jobs.length === 1 ? "is" : "are"} still active. ${stop}`;
}

function CloseProjectDialog({
  project,
  jobs,
  focus,
  opensNext = false,
  onDismiss,
  onClose,
}: {
  project: Project | null;
  jobs?: GenerationJob[] | null;
  focus: RefObject<HTMLButtonElement | null>;
  /** The next screen takes the focus itself. */
  opensNext?: boolean;
  onDismiss: () => void;
  onClose: () => void;
}) {
  const goesOn = useRef(false);
  const handleClose = () => {
    goesOn.current = opensNext;
    onDismiss();
    onClose();
  };
  const text = closeImpact(jobs);
  return (
    <AlertDialog
      open={jobs !== undefined}
      onOpenChange={(open) => {
        if (!open) {
          goesOn.current = false;
          onDismiss();
        }
      }}
    >
      <AlertDialogContent
        finalFocus={() => (goesOn.current ? false : focus.current)}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">
            Close {project?.name ?? "current project"}?
          </AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            {text}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-wrap">
          <AlertDialogCancel className="px-4">
            Keep project open
          </AlertDialogCancel>
          <AlertDialogAction className="px-4" onClick={handleClose}>
            Stop jobs and close
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Every way out of the open project: closing it, or closing it to open
 * another one. Active jobs ask first, then unsaved edits. */
function useLeaveProject({
  project,
  unavailable,
  readActiveJobs,
  onClose,
}: {
  project: Project | null;
  unavailable: boolean;
  readActiveJobs: () => Promise<GenerationJob[] | null>;
  onClose: (next?: () => void) => void;
}) {
  const [stop, setStop] = useState<{
    jobs: GenerationJob[] | null;
    next?: () => void;
  }>();
  const check = useMutation({
    networkMode: "always",
    mutationFn: async (_next?: () => void) => await readActiveJobs(),
    onSuccess: (jobs, next) => {
      if (jobs === null || jobs.length > 0) {
        setStop({ jobs, next });
      } else {
        onClose(next);
      }
    },
  });
  return {
    checking: check.isPending,
    stop,
    leave: (next?: () => void) => {
      if (project === null && !unavailable) {
        next?.();
        return;
      }
      if (!check.isPending) {
        check.mutate(next);
      }
    },
    dismiss: () => {
      setStop(undefined);
    },
  };
}

function ProjectSwitcher({
  project,
  busy,
  unavailable,
  launcher,
  chooseFolder,
  recent,
  subscribeToCommands,
  readActiveJobs,
  onClose,
}: {
  project: Project | null;
  busy: boolean;
  unavailable: boolean;
  launcher: ReturnType<typeof useProjectLauncher>;
  chooseFolder: () => Promise<string | null>;
  recent: ReturnType<typeof useRecentProjects>;
  subscribeToCommands: Props["subscribeToCommands"];
  readActiveJobs: () => Promise<GenerationJob[] | null>;
  onClose: (next?: () => void) => void;
}) {
  const switcher = useRef<HTMLButtonElement>(null);
  const display = useFormatForDisplay();
  const { checking, stop, leave, dismiss } = useLeaveProject({
    project,
    unavailable,
    readActiveJobs,
    onClose,
  });
  // The other project is found and read while this one is still open, so a
  // cancelled dialog or a moved folder changes nothing.
  const change = useMutation({
    networkMode: "always",
    mutationFn: async (known?: string) => {
      const folder = known ?? (await chooseFolder());
      if (folder === null || folder === project?.folder) {
        return null;
      }
      const found = await launcher.findProject(folder);
      if (found === null) {
        throw new Error("No readable project in this folder.");
      }
      // A link to the open project is the open project.
      return found === project?.folder ? null : folder;
    },
    onSuccess: (folder) => {
      if (folder !== null) {
        leave(() => {
          launcher.handleOpenKnown(folder);
        });
      }
    },
    onError: () => {
      toast.error("No project found in that folder", {
        description: `It may have moved, or its project file is damaged or from a newer version. ${project?.name ?? "Your project"} stays open.`,
      });
      recent.refresh();
    },
  });
  const locked = busy || checking || change.isPending;
  const handleCreate = () => {
    leave(launcher.handleStartCreate);
  };
  const handleOpen = () => {
    if (project === null) {
      launcher.handleStartOpen();
    } else {
      change.mutate(undefined);
    }
  };
  const handleOpenRecent = (folder: string) => {
    if (project === null && !unavailable) {
      launcher.handleOpenKnown(folder);
    } else {
      change.mutate(folder);
    }
  };
  const handleClose = () => {
    leave();
  };
  const enabled = () => !locked && acceptsShortcuts(switcher.current);
  useHotkeys(
    [
      { hotkey: workspaceShortcuts.createProject, callback: handleCreate },
      { hotkey: workspaceShortcuts.openProject, callback: handleOpen },
      {
        hotkey: workspaceShortcuts.closeProject,
        callback: handleClose,
        options: { enabled: () => project !== null && enabled() },
      },
    ],
    { enabled }
  );
  const run = useEffectEvent((command: AppCommand) => {
    if (!enabled()) {
      return;
    }
    if (command.type === "project:create") {
      handleCreate();
    } else if (command.type === "project:open") {
      handleOpen();
    } else if (command.type === "project:open-recent") {
      handleOpenRecent(command.folder);
    } else if (command.type === "project:close" && project !== null) {
      handleClose();
    }
  });
  useEffect(
    () =>
      subscribeToCommands?.((command) => {
        run(command);
      }),
    [subscribeToCommands]
  );
  const available = recent.projects.filter((entry) => entry.available);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={switcher}
          className="project-switcher"
          title={
            project
              ? `${project.name} · ${plainPath(project.folder)}`
              : undefined
          }
          render={
            <Button
              variant="ghost"
              size={null}
              disabled={locked}
              focusableWhenDisabled
            />
          }
        >
          <span className="project-folder-icon">
            {project ? (
              <span className="project-pixel-icon" aria-hidden="true" />
            ) : (
              <FolderIcon size={15} aria-hidden="true" />
            )}
          </span>
          <span className="project-switcher-text">
            <strong title={project?.name}>
              {project?.name ?? "No project"}
            </strong>
            <span title={project ? plainPath(project.folder) : undefined}>
              {project
                ? formatPath(project.folder, 20)
                : "Choose a folder to start"}
            </span>
            <span className="sr-only">Project switcher</span>
          </span>
          <ChevronsUpDown
            size={14}
            aria-hidden="true"
            className="project-switcher-chevron"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="min-w-[264px]">
          {project && (
            <>
              <DropdownMenuGroup>
                <DropdownMenuLabel className="h-auto max-w-[320px] flex-col items-start gap-0.5 py-2">
                  <span className="text-workbench-text break-words">
                    {project.name}
                  </span>
                  <span
                    className="text-caption font-mono font-normal [overflow-wrap:anywhere]"
                    title={plainPath(project.folder)}
                  >
                    {formatPath(project.folder, 60)}
                  </span>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
            </>
          )}
          {!unavailable && available.length > 0 && (
            <>
              <DropdownMenuGroup>
                <DropdownMenuLabel>Recent projects</DropdownMenuLabel>
                {available.slice(0, 5).map(({ name, folder }) => (
                  <DropdownMenuItem
                    key={folder}
                    title={plainPath(folder)}
                    onClick={() => {
                      handleOpenRecent(folder);
                    }}
                  >
                    <FolderIcon />
                    <span className="flex max-w-[240px] flex-col">
                      <span className="truncate">{name}</span>
                      {(name === project?.name ||
                        available.some(
                          (other) =>
                            other.folder !== folder && other.name === name
                        )) && (
                        <span className="text-caption truncate font-mono">
                          {formatPath(folder, 28)}
                        </span>
                      )}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
            </>
          )}
          {!unavailable && (
            <>
              <DropdownMenuItem
                aria-keyshortcuts={ariaShortcut(
                  workspaceShortcuts.createProject
                )}
                onClick={handleCreate}
              >
                <FolderPlusIcon />
                Create project
                <DropdownMenuShortcut aria-hidden="true">
                  {display(workspaceShortcuts.createProject)}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem
                aria-keyshortcuts={ariaShortcut(workspaceShortcuts.openProject)}
                onClick={handleOpen}
              >
                <FolderOpenIcon />
                Open project…
                <DropdownMenuShortcut aria-hidden="true">
                  {display(workspaceShortcuts.openProject)}
                </DropdownMenuShortcut>
              </DropdownMenuItem>
            </>
          )}
          {(project !== null || unavailable) && (
            <DropdownMenuItem
              aria-keyshortcuts={ariaShortcut(workspaceShortcuts.closeProject)}
              onClick={handleClose}
            >
              <LogOutIcon />
              Close project
              <DropdownMenuShortcut aria-hidden="true">
                {display(workspaceShortcuts.closeProject)}
              </DropdownMenuShortcut>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <CloseProjectDialog
        project={project}
        jobs={stop?.jobs}
        focus={switcher}
        opensNext={stop?.next !== undefined}
        onDismiss={dismiss}
        onClose={() => {
          onClose(stop?.next);
        }}
      />
    </>
  );
}

/** Tabs, shortcuts and native menu items share one way to change the view. */
function useWorkspaceCommands({
  open,
  projectId,
  connectionOpen,
  view,
  library,
  onNavigate,
  onShortcuts,
  subscribeToCommands,
}: {
  open: boolean;
  projectId: string | undefined;
  connectionOpen: boolean;
  view: WorkspaceView;
  library: LibraryStore;
  onNavigate: Navigate;
  onShortcuts: () => void;
  subscribeToCommands: Props["subscribeToCommands"];
}) {
  const titlebar = useRef<HTMLElement>(null);
  const drafts = useDraftBoundary();
  const openView = (next: WorkspaceView) => {
    if (next !== "library" || view !== "library" || connectionOpen) {
      onNavigate(next);
      return;
    }
    // The active Library tab leads back to the gallery from any depth.
    drafts.request(() => {
      onNavigate("library");
      showGallery(library);
    }, "library");
  };
  const importPng = (dropped?: File) => {
    drafts.request(() => {
      onNavigate("library");
      library.actions.requestImport(dropped);
    }, "library");
  };
  useSaveShortcut();
  const enabled = () => open && acceptsShortcuts(titlebar.current);
  useHotkeys(
    [
      ...views.map((next) => ({
        hotkey: workspaceShortcuts[next],
        callback: () => {
          openView(next);
        },
      })),
      {
        hotkey: workspaceShortcuts.importPng,
        callback: () => {
          importPng();
        },
      },
      {
        hotkey: workspaceShortcuts.help,
        callback: onShortcuts,
        options: { enabled: () => acceptsShortcuts(titlebar.current) },
      },
    ],
    { enabled }
  );
  // A clicked notification waits until the dialog it was clicked over closes.
  const [waitingJob, setWaitingJob] =
    useState<Extract<AppCommand, { type: "job:review" }>>();
  const openWaitingJob = useEffectEvent(
    (job: NonNullable<typeof waitingJob>) => {
      if (enabled()) {
        setWaitingJob(undefined);
        if (job.projectId === projectId) {
          onNavigate("jobs", { jobId: job.jobId, mode: "review" });
        } else {
          toast.info("That job belongs to another project", {
            description: "Open that project to review it.",
          });
        }
      } else if (!open) {
        setWaitingJob(undefined);
      }
    }
  );
  useEffect(() => {
    if (waitingJob === undefined) {
      return () => {
        /* Nothing to wait for. */
      };
    }
    const timer = setInterval(() => {
      openWaitingJob(waitingJob);
    }, 250);
    return () => {
      clearInterval(timer);
    };
  }, [waitingJob]);
  const run = useEffectEvent((command: AppCommand) => {
    if (command.type === "job:review") {
      setWaitingJob(command);
      return;
    }
    if (command.type === "help:shortcuts") {
      if (acceptsShortcuts(titlebar.current)) {
        onShortcuts();
      }
      return;
    }
    if (!enabled()) {
      return;
    }
    if (command.type === "import:png") {
      importPng();
    }
    const next = views.find((id) => command.type === `view:${id}`);
    if (next !== undefined) {
      openView(next);
    }
  });
  useEffect(
    () =>
      subscribeToCommands?.((command) => {
        run(command);
      }),
    [subscribeToCommands]
  );
  return { titlebar, openView, importPng, enabled };
}

function ProjectTitlebar({
  project,
  busy,
  unavailable,
  hasWorkspace,
  connectionOpen,
  view,
  launcher,
  chooseFolder,
  recent,
  subscribeToCommands,
  onClose,
  onNavigate,
  onShortcuts,
  jobs,
  clips,
  tilesets,
  vfx,
  libraryNotes,
  library,
}: {
  project: Project | null;
  busy: boolean;
  unavailable: boolean;
  hasWorkspace: boolean;
  connectionOpen: boolean;
  view: WorkspaceView;
  launcher: ReturnType<typeof useProjectLauncher>;
  chooseFolder: () => Promise<string | null>;
  recent: ReturnType<typeof useRecentProjects>;
  subscribeToCommands: Props["subscribeToCommands"];
  onClose: (next?: () => void) => void;
  onNavigate: Navigate;
  onShortcuts: () => void;
  jobs?: Pick<CoreQueryUtils["jobs"], "list" | "preview">;
  clips?: ClipsQueryUtils;
  tilesets?: CoreQueryUtils["tilesets"];
  vfx?: CoreQueryUtils["vfx"];
  libraryNotes?: LibraryNotes;
  library: LibraryStore;
}) {
  const listing = useQuery(
    jobs && project
      ? jobListOptions(jobs, project.id)
      : { queryKey: ["project-titlebar", "no-jobs"], queryFn: skipToken }
  );
  const setAside = useSetAsideIds(libraryNotes, project?.id);
  const readActiveJobs = async () => {
    if (!project) {
      return unavailable ? null : [];
    }
    if (!jobs) {
      return [];
    }
    const latest = await listing.refetch();
    // What was never sent waits for the next session, so closing stops nothing.
    return latest.isSuccess
      ? latest.data.filter((job) => job.canCancel && !job.paused)
      : null;
  };
  const approvedClips = useQuery(
    clips && project
      ? clipListQuery(clips, project.id)
      : { queryKey: ["project-titlebar", "no-clips"], queryFn: skipToken }
  );
  const { row, showsReview, announced, reviewCount, onlyClips, activeCount } =
    projectJobIndicators(
      listing.data ?? [],
      project,
      setAside,
      approvedClips.data?.clips
    );
  const reviewLabel = reviewCount > 0 ? `${reviewCount} to review` : undefined;
  const workspaceOpen = project !== null && hasWorkspace;
  const display = useFormatForDisplay();
  const { titlebar, openView, importPng, enabled } = useWorkspaceCommands({
    open: workspaceOpen,
    projectId: project?.id,
    connectionOpen,
    view,
    library,
    onNavigate,
    onShortcuts,
    subscribeToCommands,
  });
  return (
    <header
      ref={titlebar}
      className="workbench-titlebar"
      data-inset-window-controls={
        navigator.userAgent.includes("Macintosh") || undefined
      }
      data-open-project={workspaceOpen ? "true" : undefined}
    >
      <JobCompletion
        key={project?.id}
        announced={announced}
        jobs={listing.data}
      />
      <PngDrop accepts={enabled} onDrop={importPng} />
      <ProjectSwitcher
        project={project}
        busy={busy}
        unavailable={unavailable}
        launcher={launcher}
        chooseFolder={chooseFolder}
        recent={recent}
        subscribeToCommands={subscribeToCommands}
        readActiveJobs={readActiveJobs}
        onClose={onClose}
      />
      {workspaceOpen && (
        <Tabs
          className="workbench-navigation"
          value={view}
          onValueChange={(value: unknown) => {
            const next = views.find((id) => id === value);
            if (next !== undefined) {
              onNavigate(next);
            }
          }}
        >
          <TabsList aria-label="Project workspace">
            {views.map((id) => (
              <TabsTrigger
                key={id}
                value={id}
                aria-keyshortcuts={ariaShortcut(workspaceShortcuts[id])}
                title={[
                  viewLabels[id],
                  display(workspaceShortcuts[id]),
                  id === "jobs" ? reviewLabel : undefined,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                aria-description={id === "jobs" ? reviewLabel : undefined}
                onClick={() => {
                  // Reselecting the active tab fires no value change.
                  if (view === id) {
                    openView(id);
                  }
                }}
              >
                {viewLabels[id]}
                {id === "jobs" && (reviewCount > 0 || activeCount > 0) && (
                  <span
                    className="workbench-job-badge"
                    aria-hidden="true"
                    data-tone={reviewCount > 0 ? "review" : "active"}
                  >
                    {reviewCount || activeCount}
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
      {workspaceOpen && (
        <TitlebarTools
          jobs={row}
          view={view}
          reviewCount={showsReview ? reviewCount : 0}
          onlyClips={onlyClips}
          jobQueries={jobs}
          tilesets={tilesets}
          vfx={vfx}
          library={library}
          onNavigate={onNavigate}
        />
      )}
    </header>
  );
}

function ConnectionLink({
  note,
  connection,
  open,
  button,
}: {
  note?: string;
  connection?: () => void;
  open: boolean;
  button: RefObject<HTMLButtonElement | null>;
}) {
  if (note !== undefined && !open) {
    return <span className="workbench-offline-note">{note}</span>;
  }
  if (!connection) {
    return null;
  }
  return open ? (
    <span className="workbench-connection-current" aria-current="page">
      AI Connection
    </span>
  ) : (
    <Button
      ref={button}
      variant="ghost"
      className="workbench-connection-link"
      size="sm"
      onClick={connection}
    >
      AI Connection <span aria-hidden="true">→</span>
    </Button>
  );
}

function StatusBar({
  project,
  status,
  codex,
  offlineNote,
  godotStatus,
  connection,
  connectionOpen,
  connectionButton,
  version,
  blocked,
  closing,
  coreStatus,
  writeFailed,
  onShortcuts,
}: {
  onShortcuts: () => void;
  project: Project | null;
  status: string;
  codex: ConnectionStatus;
  offlineNote?: string;
  godotStatus?: ReactNode;
  connection?: () => void;
  connectionOpen: boolean;
  connectionButton: RefObject<HTMLButtonElement | null>;
  version?: Props["version"];
  blocked: boolean;
  closing: boolean;
  coreStatus?: Props["coreStatus"];
  writeFailed?: boolean;
}) {
  let projectTone = project && !closing ? "success" : "";
  let projectStatus = status;
  if (coreStatus === "reconnecting") {
    projectTone = "data";
    projectStatus = "Reconnecting";
  } else if (coreStatus === "failed") {
    projectTone = "warning";
    projectStatus = "Worker unavailable";
  } else if (blocked) {
    projectTone = "warning";
  } else if (writeFailed === true && project && !closing) {
    projectTone = "danger";
    projectStatus = "Can’t write";
  }

  return (
    <footer className="workbench-statusbar">
      <output
        className="workbench-status-item"
        title={
          project && coreStatus === undefined
            ? `${project.generationRecords.length} saved ${project.generationRecords.length === 1 ? "result" : "results"} recovered. This app holds write ownership of this project folder.`
            : undefined
        }
      >
        <span className={`status-dot ${projectTone}`} />
        <span>Project</span>{" "}
        <strong>
          {project && projectStatus.endsWith(" · Writable")
            ? "Writable"
            : projectStatus}
        </strong>
      </output>
      <div className="workbench-status-item" title={codex.detail}>
        <span
          className="status-dot connection-status-dot"
          data-tone={codex.tone}
        />
        <span>Codex</span> <strong>{codex.label}</strong>
        <ConnectionLink
          note={offlineNote}
          connection={connection}
          open={connectionOpen}
          button={connectionButton}
        />
      </div>
      {godotStatus}
      <Button
        variant="ghost"
        size="sm"
        className="workbench-shortcuts-link"
        aria-keyshortcuts={ariaShortcut(workspaceShortcuts.help)}
        onClick={onShortcuts}
      >
        Shortcuts
      </Button>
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
  const connectionButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const restoreFocus = useRef(false);
  const exitConnection = useCallback(() => {
    restoreFocus.current = true;
    setConnectionOpen(false);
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
    } else {
      const opener = returnFocus.current;
      returnFocus.current = null;
      if (restoreFocus.current) {
        restoreFocus.current = false;
        opener?.focus();
        if (document.activeElement !== opener) {
          connectionButton.current?.focus();
        }
      }
    }
    return () => {
      window.removeEventListener("keydown", onEscape);
    };
  }, [connectionOpen, exitConnection]);
  const openConnection = () => {
    returnFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setConnectionOpen(true);
  };
  return {
    connectionOpen,
    connectionRoot,
    connectionButton,
    exitConnection,
    openConnection,
    closeConnection: () => {
      setConnectionOpen(false);
    },
  };
}

function projectOpening(launcher: ReturnType<typeof useProjectLauncher>) {
  return (
    launcher.open.isPending ||
    launcher.create.isPending ||
    (!launcher.creating && launcher.inspect.isPending)
  );
}

function ProjectReadFailure({
  project,
  error,
  closing,
  onRetry,
  onClose,
}: {
  project: Project | null;
  error: unknown;
  closing: boolean;
  onRetry: () => void;
  onClose: () => void;
}) {
  const errorClose = useRef<HTMLButtonElement>(null);
  const [confirmErrorClose, setConfirmErrorClose] = useState(false);
  return (
    <div role="alert" className="space-y-3 p-6">
      <p>{projectError(error, "Project state unavailable.")}</p>
      <Button onClick={onRetry}>Retry</Button>{" "}
      <Button
        ref={errorClose}
        variant="secondary"
        disabled={closing}
        onClick={() => {
          setConfirmErrorClose(true);
        }}
      >
        Close project
      </Button>
      <CloseProjectDialog
        project={project}
        jobs={confirmErrorClose ? null : undefined}
        focus={errorClose}
        onDismiss={() => {
          setConfirmErrorClose(false);
        }}
        onClose={onClose}
      />
    </div>
  );
}

function useWorkspaceNavigation(
  project: Project | null,
  connectionOpen: boolean,
  closeConnection: () => void,
  jobs: Props["jobs"]
) {
  const [navigation, setNavigation] = useState<{
    view: WorkspaceView;
    job?: JobOpenRequest;
    tileset?: TilesetOpenRequest;
    projectId?: string;
  }>({ view: "library" });
  const drafts = useDraftBoundary();
  const queries = useQueryClient();
  // A tileset's job opens in the Tilesets tab, wherever it was clicked.
  const tilesetOf = ({ jobId, slotId }: JobOpenRequest) => {
    const job =
      jobs &&
      queries
        .getQueryData(jobListOptions(jobs, project?.id).queryKey)
        ?.find(({ id }) => id === jobId);
    return job && tilesetRequest(job, slotId);
  };
  const go = (target: Omit<typeof navigation, "projectId">) => {
    if (connectionOpen) {
      closeConnection();
    }
    setNavigation({ ...target, projectId: project?.id });
  };
  const navigate: Navigate = (view, request) => {
    if (request === undefined) {
      go({ view });
      return;
    }
    const tileset = "jobId" in request ? tilesetOf(request) : request;
    if (tileset !== undefined) {
      drafts.request(() => {
        go({ view: "tilesets", tileset });
      }, "tilesets");
    } else if ("jobId" in request) {
      drafts.request(() => {
        go({ view, job: request });
      }, "jobs");
    }
  };
  return {
    view: navigation.view,
    navigate,
    reviewRequest:
      navigation.projectId === project?.id ? navigation.job : undefined,
    tilesetRequest:
      navigation.projectId === project?.id ? navigation.tileset : undefined,
    resetNavigation: () => {
      setNavigation({ view: "library" });
    },
  };
}

export function ProjectCreation({
  projects,
  chooseFolder,
  recents,
  subscribeToCommands,
  codexStatus,
  offlineNote,
  godotStatus,
  renderConnection,
  version,
  renderWorkspace,
  jobs,
  clips,
  tilesets,
  vfx,
  libraryNotes,
  coreStatus,
  writeFailed,
}: Props) {
  const current = useQuery(
    projects.current.queryOptions({ retry: false, networkMode: "always" })
  );
  const setCurrent = useSetCurrentProject(projects);
  const launcher = useProjectLauncher(projects, chooseFolder, recents?.select);
  // Keep the open Project available if a refresh reports damaged saved media.
  const project = current.data ?? null;
  const recent = useRecentProjects(recents, project?.folder);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const library = useProjectLibraryStore(project?.id);
  const {
    connectionOpen,
    connectionRoot,
    connectionButton,
    exitConnection,
    openConnection,
    closeConnection,
  } = useConnectionNavigation();
  const navigation = useWorkspaceNavigation(
    project,
    connectionOpen,
    closeConnection,
    jobs
  );
  const { view, navigate, resetNavigation } = navigation;
  const online = useOnline();
  const close = useMutation(
    projects.close.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await setCurrent(null);
        launcher.handleReset();
        resetNavigation();
      },
      onError: async () => {
        const refreshed = await current.refetch();
        if (refreshed.isSuccess && refreshed.data === null) {
          launcher.handleReset();
          resetNavigation();
        }
      },
    })
  );
  const drafts = useDraftBoundary();
  const handleClose = (next?: () => void) => {
    drafts.request(() => {
      close.mutate(undefined, { onSuccess: next });
    });
  };
  const handleShortcuts = () => {
    setShortcutsOpen(true);
  };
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
        hasWorkspace={showWorkspaceNavigation(renderWorkspace, close.isPending)}
        connectionOpen={connectionOpen}
        view={view}
        launcher={launcher}
        chooseFolder={chooseFolder}
        recent={recent}
        subscribeToCommands={subscribeToCommands}
        onClose={handleClose}
        onNavigate={navigate}
        onShortcuts={handleShortcuts}
        jobs={jobs}
        clips={clips}
        tilesets={tilesets}
        vfx={vfx}
        libraryNotes={libraryNotes}
        library={library}
      />
      <div className="workbench-content" hidden={connectionOpen}>
        {current.isPending && (
          <output className="p-6">Checking project…</output>
        )}
        {current.isError && (
          <ProjectReadFailure
            project={project}
            error={current.error}
            closing={close.isPending}
            onClose={() => {
              handleClose();
            }}
            onRetry={() => {
              void current.refetch();
            }}
          />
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
                navigate,
                openConnection,
                navigation.reviewRequest,
                navigation.tilesetRequest
              ) ?? (
                <p className="p-4">
                  Project open · {project.generationRecords.length} saved
                  results recovered
                </p>
              )}
            </div>
          ) : (
            <ProjectLauncher
              launcher={launcher}
              offline={!online}
              recent={
                <RecentProjectList
                  projects={recent.projects}
                  disabled={busy}
                  onOpen={launcher.handleOpenKnown}
                  onForget={(folder) => {
                    launcher.openButton.current?.focus();
                    recent.handleForget(folder);
                  }}
                />
              }
            />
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
        coreStatus={coreStatus}
        writeFailed={writeFailed}
        codex={codex}
        offlineNote={offlineNote}
        godotStatus={godotStatus}
        connection={renderConnection === undefined ? undefined : openConnection}
        connectionOpen={connectionOpen}
        connectionButton={connectionButton}
        version={version}
        blocked={launcher.blocked}
        closing={close.isPending}
        onShortcuts={handleShortcuts}
      />
      <KeyboardShortcuts open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <ProjectMessages project={project} />
    </div>
  );
}
