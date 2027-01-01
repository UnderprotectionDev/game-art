import type {
  Candidate,
  GenerationJob,
  Project,
  CodexDiagnosis,
  UsageLimit,
} from "@gameartcraft/contracts";
import { targetSizeSchema } from "@gameartcraft/contracts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@gameartcraft/ui/components/alert";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@gameartcraft/ui/components/dialog";
import { ErrorBoundary } from "@gameartcraft/ui/components/error-boundary";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import { RefreshCwIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

import { StatesGate } from "#ux-audit";

import { ConnectionDiagnostics } from "./features/ai-connection/ui/connection-diagnostics";
import { connectionStatus } from "./features/ai-connection/ui/connection-status";
import { useConnection } from "./features/ai-connection/ui/use-connection";
import { useOnline } from "./features/ai-connection/ui/use-online";
import { ClipSurface } from "./features/animations/ui/clip-editor/clip-surface";
import type {
  ClipRequest,
  ClipView,
} from "./features/animations/ui/clip-editor/clip-surface";
import {
  clipListQuery,
  useClipWriteFailed,
} from "./features/animations/ui/clip-editor/use-clip-document";
import { AssetClips } from "./features/animations/ui/saved-clips";
import type {
  PrepareResult,
  SavedApproval,
} from "./features/candidates/ui/approval-panel";
import { findApprovedRevision } from "./features/candidates/ui/approved-revision";
import {
  CandidateApproval,
  RecordedCandidateApproval,
} from "./features/candidates/ui/candidate-approval";
import { sizeBlock } from "./features/candidates/ui/candidate-size";
import {
  activeRevisionOf,
  awaitsTargetSize,
  isRevisionEntry,
  previewUnreadable,
} from "./features/candidates/ui/import-session";
import type { EditorSelection } from "./features/candidates/ui/import-session";
import { PngImport, revisionIds } from "./features/candidates/ui/png-import";
import { RevisionCorrection } from "./features/candidates/ui/revision-corrections";
import { CharacterCardSurface } from "./features/characters/ui/character-card";
import type { SectionId } from "./features/characters/ui/character-model";
import {
  cardOf,
  useCharacterPlace,
} from "./features/characters/ui/character-place";
import type { ClipLaunch } from "./features/characters/ui/clips/clip-launch";
import { ViewApprovalGate } from "./features/characters/ui/views/view-approval-gate";
import type { ViewLaunch } from "./features/characters/ui/views/view-launch";
import { viewsCharacter } from "./features/characters/ui/views/views-character";
import type { ViewsPage } from "./features/characters/ui/views/views-character";
import { ViewsEntry } from "./features/characters/ui/views/views-entry";
import type { EditorTool } from "./features/editor/store/editor-store";
import {
  createDraftBoundary,
  DraftBoundary,
  useDraftBoundary,
} from "./features/editor/ui/workspace/draft-guard";
import type { EditorApprovalOptions } from "./features/editor/ui/workspace/editor-env";
import { shortId } from "./features/editor/ui/workspace/editor-env";
import { BlockedApprove } from "./features/editor/ui/workspace/editor-frame";
import { EditorWorkspace } from "./features/editor/ui/workspace/editor-workspace";
import type { EditorWorkspaceProps } from "./features/editor/ui/workspace/editor-workspace";
import {
  assetRevisions,
  revisionLabel,
} from "./features/exports/ui/export-data";
import type { ExportIntent } from "./features/exports/ui/export-data";
import { ExportInspection } from "./features/exports/ui/export-inspection";
import { ExportWorkspace } from "./features/exports/ui/export-workspace";
import { GodotClipDelivery } from "./features/exports/ui/godot/godot-clip-delivery";
import { GodotClipSetDelivery } from "./features/exports/ui/godot/godot-clip-set-delivery";
import { GodotTargetStatus } from "./features/exports/ui/godot/godot-target-status";
import { GodotTilesetDelivery } from "./features/exports/ui/godot/godot-tileset-delivery";
import { GodotUiKitDelivery } from "./features/exports/ui/godot/godot-ui-kit-delivery";
import { godotTargetQuery } from "./features/exports/ui/godot/use-godot-delivery";
import {
  ExportAgainButton,
  QuickExportButton,
  useQuickExport,
} from "./features/exports/ui/quick-export";
import { RevisionExportBinding } from "./features/exports/ui/revision-export-binding";
import { sessionMessages } from "./features/generation/ui/components/generation-capabilities";
import type { GenerationType } from "./features/generation/ui/components/generation-types";
import {
  allowsGeneration,
  generationAvailability,
} from "./features/generation/ui/generation-availability";
import { useJobFinish } from "./features/jobs/ui/job-finish";
import {
  hasActiveJobs,
  idleJobPollMs,
  jobListOptions,
  usageLimitOptions,
} from "./features/jobs/ui/job-queries";
import { JobQueue } from "./features/jobs/ui/job-queue";
import type { JobOpenRequest } from "./features/jobs/ui/job-view-model";
import { assetDisplayName } from "./features/library/ui/asset-name";
import { RenameAssetDialog } from "./features/library/ui/asset-rename";
import type { RenameTarget } from "./features/library/ui/asset-rename";
import type { LibraryDetailActions } from "./features/library/ui/library-detail";
import type { LibraryStore } from "./features/library/ui/library-state";
import {
  useChangeSetAside,
  useSetAsideIds,
} from "./features/library/ui/set-aside";
import { ProjectCreation } from "./features/projects/ui/project-creation";
import type {
  Navigate,
  WorkspaceView,
} from "./features/projects/ui/project-creation";
import { QuitConfirmation } from "./features/projects/ui/quit-confirmation";
import { ArtDirection } from "./features/styles/ui/art-direction";
import type { PaletteSeed } from "./features/styles/ui/palette-from-image";
import {
  BackToTileset,
  useCheckInTilesets,
  useTilesetOf,
} from "./features/tilesets/ui/back-to-tileset";
import { reviewDecisions } from "./features/tilesets/ui/tileset-entries";
import type { TilesetOpenRequest } from "./features/tilesets/ui/tileset-entries";
import { TilesetsWorkspace } from "./features/tilesets/ui/tilesets-workspace";
import type { SlicePiece } from "./features/ui-kits/store/nine-slice-store";
import { UiKitGenerate } from "./features/ui-kits/ui/kit-generate";
import type { KitTarget } from "./features/ui-kits/ui/kit-generate";
import {
  savedUiKits,
  UiKitLibrarySurface,
  UiKitLibraryLinks,
} from "./features/ui-kits/ui/kit-library";
import { slicePieceOf } from "./features/ui-kits/ui/nine-slice/kit-margins";
import { NineSliceSurface } from "./features/ui-kits/ui/nine-slice/nine-slice";
import { EffectLibraryLinks } from "./features/vfx/ui/effect-library";
import { EffectGenerate } from "./features/vfx/ui/generate/effect-generate";
import { useEffectForm } from "./features/vfx/ui/generate/use-effect-form";
import { subscribeToCore } from "./ipc/client";
import type { CoreQueryUtils } from "./ipc/client";
import {
  chooseCodexExecutable,
  chooseProjectFolder,
  chooseImportPng,
  chooseExportPng,
  chooseExportDestination,
  chooseGodotRoot,
  forgetRecentProject,
  recentProjects,
  selectProjectFolder,
  showProjectFolder,
  showExportInFolder,
  showGodotDelivery,
  notifyJobFinished,
  openGodotUiKitPicture,
  subscribeToAppCommands,
} from "./ipc/system";
import { useFocusRecovery } from "./shortcuts";

import "@ui-sdk/core/layer.css";
import "@gameartcraft/ui/styles.css";
import "./workbench.css";
import "./features/library/ui/library.css";
import "./features/library/ui/library-gallery.css";
import "./features/ai-connection/ui/connection.css";
import "./features/styles/ui/art-direction.css";
import "./features/generation/ui/generation-composer.css";
import "./features/jobs/ui/workspace/jobs.css";
import "./features/candidates/ui/approval.css";
import "./features/exports/ui/export-workspace.css";
import "./features/tilesets/ui/tilesets.css";
import "./features/tilesets/ui/terrain/new-terrain.css";

// The first renderer may mount after the network has already gone offline.
onlineManager.setOnline(navigator.onLine);
const queryClient = new QueryClient();
const recents = {
  list: recentProjects,
  forget: forgetRecentProject,
  select: selectProjectFolder,
};

function keepLabel(result: Candidate) {
  return `Keep ${shortId("C", result.resultId)}`;
}

/** The editor's identity and its back action, read from the opening surface. */
function originProps<
  O extends { onBack: () => void; onEditOriginal?: () => void },
  K extends string,
>(origin: O, kind: K) {
  const { onBack, onEditOriginal } = origin;
  return { identity: { ...origin, kind }, onBack, onEditOriginal };
}

type RevisionEntry = Parameters<
  NonNullable<Parameters<typeof PngImport>[0]["renderRevisionEditor"]>
>[0];
type ApprovalActions = Pick<
  Parameters<typeof CandidateApproval>[0],
  "renderSavedActions" | "renderParentExport"
>;

/** A free name for a recolor, after the Asset it came from. */
function variantName(
  records: readonly { assetName?: string }[],
  source: string | undefined
): string | undefined {
  if (source === undefined) {
    return undefined;
  }
  const base = `${source.slice(0, 60).trimEnd()} variant`;
  const taken = new Set(records.map(({ assetName }) => assetName));
  let name = base;
  for (let count = 2; taken.has(name); count += 1) {
    name = `${base} ${count}`;
  }
  return name;
}

/** The Library's approved Revision in the image editor: local edits become
 * corrections of it, or separate Assets once a newer Revision replaced it.
 * Color variants reference it. */
function RevisionEditorSurface({
  orpc,
  project,
  entry,
  origin,
  editorProps,
  initialTool,
  onAiEdit,
  onNineSlice,
  onOpenActive,
  onOpenTileset,
  approvalActions,
}: {
  orpc: CoreQueryUtils;
  project: Project;
  entry: RevisionEntry;
  origin: Parameters<
    NonNullable<Parameters<typeof PngImport>[0]["renderRevisionEditor"]>
  >[1];
  editorProps: Omit<
    EditorWorkspaceProps,
    "input" | "identity" | "onBack" | "hd" | "renderApproval" | "surface"
  >;
  initialTool?: EditorTool;
  onAiEdit: () => void;
  onNineSlice?: () => void;
  onOpenActive: (entry: RevisionEntry) => void;
  onOpenTileset: (request: TilesetOpenRequest) => void;
  approvalActions: ApprovalActions;
}) {
  const identity = entry.approvedRevision;
  const parent = useQuery(
    orpc.assets.approvedRevisionPreview.queryOptions({
      input: { projectId: project.id, revisionId: identity.revisionId },
      gcTime: 0,
      retry: false,
      networkMode: "always",
    })
  );
  const checkInTilesets = useCheckInTilesets(
    orpc.tilesets,
    project.id,
    identity.revisionId,
    onOpenTileset
  );
  const revision = entry.revisionResult;
  const records = project.generationRecords;
  const active = activeRevisionOf(records, entry);
  const revisions = assetRevisions(records, identity.assetId);
  const label = revisionLabel(revisions, identity.revisionId);
  const unreadable = previewUnreadable(parent);
  let correctionUnavailable: EditorWorkspaceProps["correctionUnavailable"];
  if (active) {
    correctionUnavailable = {
      kind: "replaced",
      revision: label,
      active: revisionLabel(revisions, active.approvedRevision.revisionId),
      onOpenActive: () => {
        onOpenActive(active);
      },
    };
  } else if (unreadable) {
    correctionUnavailable = {
      kind: "unreadable",
      revision: label,
      retrying: parent.isFetching,
      onRetry: () => {
        void parent.refetch();
      },
    };
  }
  return (
    <EditorWorkspace
      key={identity.revisionId}
      surface="library"
      {...editorProps}
      input={revision}
      initialTool={initialTool}
      tileset={entry.tileset}
      {...originProps(origin, "revision")}
      onAiEdit={entry.activeRevision === true ? onAiEdit : undefined}
      onNineSlice={onNineSlice}
      correctionUnavailable={correctionUnavailable}
      renderApproval={(result, png, kind, options) => {
        if (checkInTilesets !== undefined) {
          return checkInTilesets;
        }
        const approvedRevision = findApprovedRevision(project, result.resultId);
        const variant = kind === "variant";
        const separate =
          !variant &&
          active !== undefined &&
          approvedRevision?.assetId !== identity.assetId;
        if (!variant && !separate && !parent.isSuccess) {
          return unreadable ? (
            <BlockedApprove
              label={keepLabel(result)}
              reason={`${label} couldn’t be read. Retry ${label} to approve this edit.`}
            />
          ) : (
            <Button size="compact" disabled>
              {keepLabel(result)}
            </Button>
          );
        }
        return (
          <CandidateApproval
            key={separate ? "separate" : undefined}
            {...approvalActions}
            {...options}
            assets={orpc.assets}
            projects={orpc.projects}
            catalog={orpc.library}
            projectId={project.id}
            candidate={result}
            png={png}
            correctionParent={
              !variant && !separate && parent.isSuccess
                ? { identity, png: parent.data, size: revision }
                : undefined
            }
            variantReferenceRevisionId={
              variant ? identity.revisionId : undefined
            }
            approvedRevision={approvedRevision}
            defaultName={
              variant ? variantName(records, entry.assetName) : undefined
            }
            location={variant ? "local recolor" : "local edit"}
            triggerLabel={keepLabel(result)}
            triggerVariant="default"
            triggerClassName="editor-approve"
          />
        );
      }}
    />
  );
}

/** An unsettled size opens on the tool that settles it. */
function openingTool(
  candidate: Candidate,
  settings: Parameters<typeof awaitsTargetSize>[1]
): EditorTool {
  if (!awaitsTargetSize(candidate, settings)) {
    return "inspect";
  }
  return settings?.artType === "hd" ? "hd" : "grid";
}

/** A tool result still at the opened input's size has not applied the
 * Target Size; a deliberate resize, e.g. an integer scale, may differ. */
function sameSize(
  a: { width: number; height: number },
  b: { width: number; height: number }
) {
  return a.width === b.width && a.height === b.height;
}

interface EditLaunch {
  revisionId: string;
  mode?: "reference" | "motion";
  reskin?: boolean;
}
/** The request that Generate shows in place of its own form. */
type DirectionLaunch = (
  | { form: "views"; with: ViewLaunch }
  | { form: "clips"; with: ClipLaunch }
) & { sent?: boolean };
const launches = (launch: DirectionLaunch | undefined) => ({
  viewLaunch: launch?.form === "views" ? launch.with : undefined,
  clipLaunch: launch?.form === "clips" ? launch.with : undefined,
});
/** Generate comes back with its own form once the request is on its way. */
function useDirectionLaunch(view: WorkspaceView) {
  const [launch, setLaunch] = useState<DirectionLaunch>();
  if (launch?.sent === true && view !== "generate") {
    setLaunch(undefined);
  }
  return { launch, setLaunch };
}
/** The action of a character that is delivered to Godot in one file. */
type GodotSetPage = ViewsPage & { action: string };

function godotSetPlace(
  records: Project["generationRecords"],
  page: GodotSetPage | undefined,
  browseVersion: number
) {
  const character = viewsCharacter(records, page, browseVersion);
  return (
    page &&
    character && {
      characterAssetId: page.assetId,
      characterName: character.name,
      action: page.action,
    }
  );
}

function GodotSetSurface({
  orpc,
  project,
  set,
  hidden,
  onLeave,
  onBack,
}: {
  orpc: CoreQueryUtils;
  project: Project;
  set: ReturnType<typeof godotSetPlace>;
  hidden: boolean;
  onLeave: () => void;
  onBack: () => void;
}) {
  return (
    set && (
      <div className="library-surface" hidden={hidden}>
        <GodotClipSetDelivery
          key={`${set.characterAssetId} ${set.action}`}
          {...{ orpc, project, chooseGodotRoot }}
          place={{ ...set, from: "Library", onLeave, onBack }}
          showDelivery={showGodotDelivery}
        />
      </div>
    )
  );
}

/** The Library tab shows one page at a time, the newest detour on top. */
function libraryPage(open: {
  exporting: boolean;
  kit: boolean;
  clip: boolean;
  godotSet: boolean;
  card: boolean;
}) {
  if (open.kit) {
    return "kit";
  }
  if (open.exporting) {
    return "export";
  }
  if (open.clip) {
    return "clip";
  }
  if (open.godotSet) {
    return "godotSet";
  }
  return open.card ? "card" : "gallery";
}

/** The form that covers the single image one in Generate. */
type OpenComposer = { type: "effect" } | { type: "kit"; target?: KitTarget };

function useUiKitPlace(project: Project, browseVersion: number) {
  const [composer, setComposer] = useState<OpenComposer>();
  const [kitPage, setKitPage] = useState<{
    id: string;
    browseVersion: number;
    /** Shows the margins of this piece instead of the kit. */
    slice?: SlicePiece;
    /** The kit's Godot delivery is open. */
    godot?: boolean;
  }>();
  const kits = useMemo(
    () => savedUiKits(project.generationRecords),
    [project.generationRecords]
  );
  const openKit =
    kitPage?.browseVersion === browseVersion ? kits.get(kitPage.id) : undefined;
  return {
    composer,
    otherFormat: composer?.type,
    setComposer,
    setKitPage,
    kits,
    openKit,
    slice: openKit && kitPage?.slice,
    kitGodot: kitPage?.godot === true,
  };
}

/** A tileset and a UI kit reach Godot as a whole, never picture by picture. */
function useGodotAction(
  orpc: CoreQueryUtils,
  projectId: string,
  open: {
    openKit: (entry: RevisionEntry) => (() => void) | undefined;
    openTileset: (tilesetId: string) => void;
    openImage: (revisionId: string) => void;
  }
): LibraryDetailActions["godot"] {
  const { data: target } = useQuery(godotTargetQuery(orpc.exports, projectId));
  const tilesetOf = useTilesetOf(orpc.tilesets, projectId);
  const destination = (entry: RevisionEntry) => {
    const { revisionId } = entry.approvedRevision;
    const openKit = open.openKit(entry);
    if (entry.uiKit) {
      return { label: "Deliver kit to Godot…", open: openKit };
    }
    const tileset = tilesetOf(revisionId);
    if (entry.tileset && tileset === undefined) {
      return { label: "Deliver tileset to Godot…", open: undefined };
    }
    // A texture is one picture, and Godot repeats it by itself.
    return tileset === undefined || tileset.content.kind === "texture"
      ? {
          label: "Deliver to Godot…",
          open: () => {
            open.openImage(revisionId);
          },
        }
      : {
          label: "Deliver tileset to Godot…",
          open: () => {
            open.openTileset(tileset.id);
          },
        };
  };
  return {
    connected: target?.status === "ready",
    label: (entry) => destination(entry).label,
    available: (entry) => destination(entry).open !== undefined,
    onDeliver: (entry) => {
      destination(entry).open?.();
    },
  };
}

function useSlicingShown(
  slice: SlicePiece | undefined,
  kitShown: boolean,
  onSlicing: (shown: boolean) => void
) {
  const slicing = slice !== undefined && kitShown;
  useEffect(() => {
    onSlicing(slicing);
    return () => {
      onSlicing(false);
    };
  }, [onSlicing, slicing]);
}

function OpenWorkspace({
  orpc,
  openProject,
  view,
  diagnosis,
  codexEnabled,
  codexChecking,
  aiEditUnavailableReason,
  library,
  onNavigate,
  openConnection,
  reviewRequest,
  tilesetRequest,
  onSlicing,
}: {
  orpc: CoreQueryUtils;
  openProject: Project;
  view: WorkspaceView;
  diagnosis?: CodexDiagnosis;
  codexEnabled?: boolean;
  codexChecking?: boolean;
  aiEditUnavailableReason?: string;
  library: LibraryStore;
  onNavigate: Navigate;
  openConnection: () => void;
  reviewRequest?: JobOpenRequest;
  tilesetRequest?: TilesetOpenRequest;
  /** Told whether the Nine-slice page is the one on screen. */
  onSlicing: (shown: boolean) => void;
}) {
  const queries = useQueryClient();
  const drafts = useDraftBoundary();
  const catalog = useMemo(() => orpc.library, [orpc]);
  const browseVersion = useSelector(library, (state) => state.browseVersion);
  const [exportRequest, setExportRequest] = useState<{
    id: number;
    browseVersion: number;
    revisionId: string;
    intent: ExportIntent;
  }>();
  const [referenceLaunch, setReferenceLaunch] = useState<{
    referenceSetId: string;
  }>();
  const [textLaunch, setTextLaunch] = useState<object>();
  const [revisionEditorRequest, setRevisionEditorRequest] = useState<{
    editor: EditorSelection;
    browseVersion: number;
  }>();
  const [formatLaunch, setFormatLaunch] = useState<{
    type: "single" | "animation";
  }>();
  const [clipView, setClipView] = useState<ClipView>();
  const character = useCharacterPlace(library);
  const [godotSet, setGodotSet] = useState<GodotSetPage>();
  /** Outlives a request for directions, since the draft behind it does too. */
  const [editLaunch, setEditLaunch] = useState<EditLaunch>();
  const { launch, setLaunch } = useDirectionLaunch(view);
  const {
    composer,
    otherFormat,
    setComposer,
    setKitPage,
    kits,
    openKit,
    slice,
    kitGodot,
  } = useUiKitPlace(openProject, browseVersion);
  /** From one of its pictures to the delivery of the whole kit. */
  const kitLink = ({ uiKit }: RevisionEntry) => {
    const kit = uiKit && kits.get(uiKit.kitId);
    return (
      kit && {
        name: kit.name,
        handleOpen: () => {
          setExportRequest(undefined);
          setKitPage({
            id: kit.id,
            browseVersion: library.state.browseVersion,
            godot: true,
          });
        },
      }
    );
  };
  const { viewLaunch, clipLaunch } = launches(launch);
  const setAside = useSetAsideIds(orpc.libraryNotes, openProject.id);
  const changeSetAside = useChangeSetAside(orpc.libraryNotes, openProject.id);
  const { data: jobList } = useQuery(jobListOptions(orpc.jobs, openProject.id));
  const { data: approvedClips } = useQuery(
    clipListQuery(orpc.clips, openProject.id)
  );
  const [renaming, setRenaming] = useState<RenameTarget>();
  const online = useOnline();
  // The palette an editor asked for, and the view that editor is in.
  const [paletteRequest, setPaletteRequest] = useState<{
    id: number;
    from?: WorkspaceView;
    seed?: PaletteSeed;
  }>();
  if (paletteRequest?.from !== undefined && view !== "art-direction") {
    setPaletteRequest({ id: paletteRequest.id });
  }
  const approvedCandidateIds = new Set(
    openProject.generationRecords.flatMap((entry) =>
      entry.approvedCandidateResultId === undefined
        ? []
        : [entry.approvedCandidateResultId]
    )
  );
  const decisions = reviewDecisions(
    jobList ?? [],
    openProject.generationRecords,
    setAside,
    approvedClips?.clips
  );
  useJobFinish(
    openProject.id,
    jobList,
    decisions.approved,
    decisions.setAside,
    (notice) => {
      void notifyJobFinished(notice);
    }
  );
  const openApproved = (
    entry: RevisionEntry,
    destination: "selection" | "editor" | "page",
    onOpen?: () => void,
    initialTool?: EditorTool
  ) => {
    drafts.request(() => {
      const nextBrowseVersion = library.state.browseVersion + 1;
      library.setState((state) => ({
        ...state,
        browseVersion: nextBrowseVersion,
        filter: entry.activeRevision === true ? "all" : "previous",
        search: "",
        tag: undefined,
        shelf: undefined,
        pinned: undefined,
        clipId: undefined,
        selectedId: entry.revisionResult.resultId,
        detail:
          destination === "page"
            ? { resultId: entry.revisionResult.resultId }
            : undefined,
      }));
      setRevisionEditorRequest(
        destination === "editor"
          ? {
              browseVersion: nextBrowseVersion,
              editor: {
                candidate: entry.revisionResult,
                revisionId: entry.approvedRevision.revisionId,
                name: assetDisplayName(entry),
                initialTool,
                knownRevisionIds: revisionIds(
                  openProject.generationRecords.filter(isRevisionEntry)
                ),
              },
            }
          : undefined
      );
      onNavigate("library");
      onOpen?.();
    }, "library");
  };
  /** Only the active picture of a kit piece with corners has margins. */
  const nineSliceOf = (entry: RevisionEntry) => {
    const piece = entry.uiKit && slicePieceOf(entry.uiKit.piece);
    const kit = entry.uiKit && kits.get(entry.uiKit.kitId);
    const active =
      entry.activeRevision === true &&
      [...(kit?.approved.values() ?? [])].some(
        ({ approvedRevision }) =>
          approvedRevision.revisionId === entry.approvedRevision.revisionId
      );
    return piece && kit && active
      ? () => {
          drafts.request(() => {
            // A new browse version closes the editor behind the kit.
            const nextBrowseVersion = library.state.browseVersion + 1;
            library.setState((state) => ({
              ...state,
              browseVersion: nextBrowseVersion,
            }));
            setKitPage({
              id: kit.id,
              browseVersion: nextBrowseVersion,
              slice: piece,
            });
          }, "library");
        }
      : undefined;
  };
  const openExportPage = (revisionId: string, intent: ExportIntent) => {
    setExportRequest((previous) => ({
      id: (previous?.id ?? 0) + 1,
      browseVersion: library.state.browseVersion,
      revisionId,
      intent,
    }));
    setKitPage(undefined);
    onNavigate("library");
  };
  const tilesetOf = useTilesetOf(orpc.tilesets, openProject.id);
  const godot = useGodotAction(orpc, openProject.id, {
    openKit: (entry) => kitLink(entry)?.handleOpen,
    openTileset: (tilesetId) => {
      onNavigate("tilesets", { tilesetId, screen: "review" });
    },
    openImage: (revisionId) => {
      openExportPage(revisionId, { kind: "godot" });
    },
  });
  const quickExport = useQuickExport({
    exports: orpc.exports,
    project: openProject,
    chooseDestination: chooseExportDestination,
    showInFolder: showExportInFolder,
    onOpenPage: openExportPage,
    view,
  });
  const requestedRevision = openProject.generationRecords
    .filter(isRevisionEntry)
    .find(
      (entry) => entry.approvedRevision.revisionId === exportRequest?.revisionId
    );
  const exportSelection =
    exportRequest?.browseVersion === browseVersion &&
    requestedRevision !== undefined
      ? { request: exportRequest, entry: requestedRevision }
      : undefined;
  /** Library shows one page, so opening one closes whatever covers it. */
  const closeLibraryPages = () => {
    setGodotSet(undefined);
    setClipView(undefined);
    setExportRequest(undefined);
    setKitPage(undefined);
  };
  const openClipView = (next: ClipRequest) => {
    drafts.request(() => {
      closeLibraryPages();
      setClipView({
        ...next,
        from: view === "jobs" ? "jobs" : "library",
        browseVersion: library.state.browseVersion,
      });
      onNavigate("library");
    }, "library");
  };
  const chooseComposer = (type: GenerationType) => {
    setLaunch(undefined);
    if (type === "single" || type === "animation") {
      setComposer(undefined);
      setFormatLaunch({ type });
    } else {
      setComposer({ type });
    }
  };
  const generateKitPiece = (target: KitTarget) => {
    setLaunch(undefined);
    setComposer({ type: "kit", target });
    onNavigate("generate");
  };
  const openComposedJob = (jobId: string) => {
    setComposer(undefined);
    onNavigate("jobs", { jobId, mode: "review" });
  };
  const effectForm = useEffectForm(orpc.jobs, openProject.id, openComposedJob);
  const drawEffectAgain = (job: GenerationJob) => {
    effectForm.fillFrom(job);
    setLaunch(undefined);
    setComposer({ type: "effect" });
    onNavigate("generate");
  };
  const launchEdit = (edit: EditLaunch) => {
    setComposer(undefined);
    setEditLaunch(edit);
    setLaunch(undefined);
    onNavigate("generate");
  };
  const makeViews = (views: ViewLaunch) => {
    setComposer(undefined);
    setLaunch({ form: "views", with: views });
    onNavigate("generate");
  };
  const makeClips = (clips: ClipLaunch) => {
    setComposer(undefined);
    setLaunch({ form: "clips", with: clips });
    onNavigate("generate");
  };
  /** An open card stays where the user left it, unless a section is named. */
  const openCharacter = (assetId: string, section?: SectionId) => {
    drafts.request(() => {
      const entry = openProject.generationRecords
        .filter(isRevisionEntry)
        .find(
          ({ activeRevision, approvedRevision }) =>
            activeRevision === true && approvedRevision.assetId === assetId
        );
      if (
        entry &&
        (section !== undefined || character.place?.assetId !== assetId)
      ) {
        character.open(entry, section ?? "animations");
      }
      closeLibraryPages();
      onNavigate("library");
    }, "library");
  };
  const openViews = (assetId: string) => {
    openCharacter(assetId, "views");
  };
  const closeClipView = () => {
    void queries.invalidateQueries({
      queryKey: clipListQuery(orpc.clips, openProject.id).queryKey,
    });
    setClipView(undefined);
    if (clipView?.from === "jobs") {
      onNavigate("jobs");
    }
  };
  const openedClip =
    clipView?.browseVersion === browseVersion ? clipView : undefined;
  const openedGodotSet = godotSetPlace(
    openProject.generationRecords,
    godotSet,
    browseVersion
  );
  const page = libraryPage({
    kit: openKit !== undefined,
    exporting: exportSelection !== undefined,
    clip: openedClip !== undefined,
    card: character.place?.away === false,
    godotSet: openedGodotSet !== undefined,
  });
  const showsPage = (shown: typeof page) =>
    view === "library" && page === shown;
  useSlicingShown(slice, showsPage("kit"), onSlicing);
  const approvalActions: ApprovalActions = {
    renderSavedActions: (saved, secondary) => {
      const entry = openProject.generationRecords
        .filter(isRevisionEntry)
        .find(
          (result) => result.approvedRevision.revisionId === saved.revisionId
        );
      if (entry === undefined) {
        return null;
      }
      // Godot leads once connected, as in the Library.
      const delivery = godot?.connected === true ? godot : undefined;
      return (
        <div className="approval-saved-actions">
          {delivery && (
            <DialogClose
              render={
                <Button
                  type="button"
                  variant={secondary ? "secondary" : "default"}
                  onClick={() => {
                    openApproved(entry, "selection", () => {
                      delivery.onDeliver(entry);
                    });
                  }}
                />
              }
            >
              {delivery.label(entry)}
            </DialogClose>
          )}
          <DialogClose
            render={
              <Button
                type="button"
                variant={secondary || delivery ? "secondary" : "default"}
                onClick={() => {
                  openApproved(entry, "selection");
                }}
              />
            }
          >
            Open Asset
          </DialogClose>
          <div className="approval-saved-secondary">
            <DialogClose
              render={
                <Button
                  type="button"
                  variant="secondary"
                  disabled={entry.activeRevision !== true}
                  onClick={() => {
                    openApproved(entry, "editor");
                  }}
                />
              }
            >
              Edit locally
            </DialogClose>
            <DialogClose
              render={
                <Button
                  type="button"
                  variant="secondary"
                  disabled={quickExport.pending}
                  focusableWhenDisabled
                  onClick={() => {
                    quickExport.exportPng(entry);
                  }}
                />
              }
            >
              Export PNG
            </DialogClose>
          </div>
        </div>
      );
    },
    renderParentExport: (parent: SavedApproval) => (
      <RevisionExportBinding
        exports={orpc.exports}
        projectId={openProject.id}
        assetId={parent.assetId}
        revisionId={parent.revisionId}
      />
    ),
  };
  const renderSavedApproval = (
    candidate: Candidate,
    png: string,
    triggerLabel?: string,
    onPrepare?: () => Promise<PrepareResult>,
    request?: EditorApprovalOptions
  ) => (
    <ViewApprovalGate
      catalog={orpc.library}
      projectId={openProject.id}
      resultId={candidate.resultId}
      onOpenViews={openViews}
    >
      <RecordedCandidateApproval
        {...approvalActions}
        jobs={orpc.jobs}
        records={orpc.library}
        references={orpc.references}
        assets={orpc.assets}
        projects={orpc.projects}
        catalog={catalog}
        projectId={openProject.id}
        candidate={candidate}
        png={png}
        {...request}
        onPrepare={onPrepare}
        triggerLabel={triggerLabel}
        triggerVariant={triggerLabel === undefined ? undefined : "default"}
        triggerClassName={
          triggerLabel === undefined ? undefined : "editor-approve"
        }
        approvedRevision={findApprovedRevision(openProject, candidate.resultId)}
      />
    </ViewApprovalGate>
  );
  const editorProps = {
    editing: orpc.editing,
    styles: orpc.styles,
    assets: orpc.assets,
    catalog,
    projectId: openProject.id,
    online,
    aiUnavailableReason: aiEditUnavailableReason,
    approvedCandidateIds,
    onNewPalette: () => {
      setPaletteRequest((previous) => ({
        id: (previous?.id ?? 0) + 1,
        from: view,
      }));
      onNavigate("art-direction");
    },
  } satisfies Partial<EditorWorkspaceProps>;
  return (
    <div className="workspace-surfaces">
      {openedClip && (
        <ClipSurface
          clips={orpc.clips}
          project={openProject}
          view={openedClip}
          hidden={!showsPage("clip")}
          onView={setClipView}
          onShowInLibrary={(entry) => {
            openApproved(
              activeRevisionOf(openProject.generationRecords, entry) ?? entry,
              "page"
            );
          }}
          renderGodot={(place) => (
            <GodotClipDelivery
              key={place.revision.revisionId}
              {...{ orpc, place, chooseGodotRoot }}
              project={openProject}
              showDelivery={showGodotDelivery}
            />
          )}
          onBack={closeClipView}
          onReview={(jobId, resultId) => {
            closeClipView();
            onNavigate("jobs", { jobId, mode: "review", resultId });
          }}
        />
      )}
      {character.place && (
        <CharacterCardSurface
          key={`${character.place.assetId} ${character.place.visit}`}
          orpc={orpc}
          project={openProject}
          assetId={character.place.assetId}
          section={character.place.section}
          hidden={!showsPage("card")}
          jobs={jobList}
          setAside={setAside}
          openClip={(target) => {
            openClipView({ target });
          }}
          openSheet={(target) => {
            openClipView({ target, sheet: true });
          }}
          openGodot={(target) => {
            openClipView({ target, sheet: "godot" });
          }}
          openGodotSet={({ characterAssetId, action }) => {
            setGodotSet({
              assetId: characterAssetId,
              action,
              browseVersion: library.state.browseVersion,
            });
          }}
          onMakeViews={makeViews}
          onMakeClips={makeClips}
          onSetAside={(resultId) => {
            changeSetAside([resultId], true);
          }}
          referenceLimit={diagnosis?.referenceLimit}
          onNewAnimation={(revisionId) => {
            launchEdit({ revisionId, mode: "motion" });
          }}
          onReskin={(revisionId) => {
            launchEdit({ revisionId, mode: "motion", reskin: true });
          }}
          onReview={(jobId, resultId) => {
            onNavigate("jobs", { jobId, mode: "review", resultId });
          }}
          onOpenAsset={(entry) => {
            character.openAsset(entry);
          }}
          onBack={() => {
            character.leave();
          }}
        />
      )}
      <GodotSetSurface
        orpc={orpc}
        project={openProject}
        set={openedGodotSet}
        hidden={!showsPage("godotSet")}
        onLeave={() => {
          setGodotSet(undefined);
          character.leave();
        }}
        onBack={() => {
          setGodotSet(undefined);
        }}
      />
      {exportSelection && (
        <div className="library-surface" hidden={!showsPage("export")}>
          <ExportWorkspace
            key={exportSelection.request.id}
            orpc={orpc}
            project={openProject}
            entry={exportSelection.entry}
            intent={exportSelection.request.intent}
            chooseDestination={chooseExportDestination}
            chooseGodotRoot={chooseGodotRoot}
            showInFolder={showExportInFolder}
            kit={kitLink(exportSelection.entry)}
            repeats={
              tilesetOf(exportSelection.entry.approvedRevision.revisionId)
                ?.content.kind === "texture"
            }
            onBack={() => {
              setExportRequest(undefined);
            }}
            onViewRevision={(entry) => {
              openApproved(entry, "selection", () => {
                setExportRequest(undefined);
              });
            }}
          />
        </div>
      )}
      <UiKitLibrarySurface
        kit={openKit}
        hidden={!showsPage("kit")}
        slice={slice}
        uiKits={orpc.uiKits}
        onNineSlice={(piece) => {
          setKitPage((shown) => shown && { ...shown, slice: piece });
        }}
        assets={orpc.assets}
        projectId={openProject.id}
        jobs={jobList}
        onBack={() => {
          setKitPage(undefined);
        }}
        onReview={(jobId) => {
          onNavigate("jobs", { jobId, mode: "review" });
        }}
        onGenerate={generateKitPiece}
        onAsset={(entry) => {
          setKitPage(undefined);
          openApproved(entry, "page");
        }}
        godotOpen={kitGodot}
        onGodot={(shown) => {
          setKitPage((open) => open && { ...open, godot: shown });
        }}
        renderGodot={(place) => (
          <GodotUiKitDelivery
            {...{ orpc, place, chooseGodotRoot }}
            project={openProject}
            showDelivery={showGodotDelivery}
            openPicture={openGodotUiKitPicture}
          />
        )}
      />
      <NineSliceSurface
        kit={openKit}
        piece={slice}
        hidden={!showsPage("kit")}
        uiKits={orpc.uiKits}
        assets={orpc.assets}
        projectId={openProject.id}
        onKit={() => {
          setKitPage((shown) => shown && { ...shown, slice: undefined });
        }}
        onLibrary={() => {
          setKitPage(undefined);
        }}
        onTool={(entry, tool) => {
          openApproved(entry, "editor", undefined, tool);
        }}
      />
      <div hidden={!showsPage("gallery")} className="library-surface">
        <PngImport
          libraryCollections={
            <>
              <UiKitLibraryLinks
                kits={kits}
                open={(id) => {
                  drafts.request(() => {
                    setKitPage({
                      id,
                      browseVersion: library.state.browseVersion,
                    });
                  }, "library");
                }}
              />
              <EffectLibraryLinks
                clips={orpc.clips}
                projectId={openProject.id}
                open={(target) => {
                  openClipView({ target });
                }}
              />
            </>
          }
          animations={{
            clips: orpc.clips,
            records: openProject.generationRecords,
            onOpen: ({ target, waiting }) => {
              if (waiting) {
                onNavigate("jobs", { ...waiting, mode: "review" });
              } else {
                openClipView({ target });
              }
            },
            onSheet: ({ target }) => {
              openClipView({ target, sheet: true });
            },
            onGodot: ({ target }) => {
              openClipView({ target, sheet: "godot" });
            },
          }}
          revisionEditorRequest={revisionEditorRequest}
          onCloseRequestedRevisionEditor={() => {
            setRevisionEditorRequest(undefined);
          }}
          library={library}
          assets={orpc.assets}
          catalog={catalog}
          jobs={orpc.jobs}
          references={orpc.references}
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
          renderCandidateApproval={(candidate, png, onPrepare) =>
            renderSavedApproval(candidate, png, "Review candidate", onPrepare)
          }
          approvedCandidateIds={approvedCandidateIds}
          renderRevisionEditor={(entry, origin, initialTool) => (
            <RevisionEditorSurface
              orpc={orpc}
              project={openProject}
              entry={entry}
              origin={origin}
              initialTool={initialTool}
              editorProps={editorProps}
              approvalActions={approvalActions}
              onOpenActive={(active) => {
                openApproved(active, "editor");
              }}
              onOpenTileset={(request) => {
                onNavigate("tilesets", request);
              }}
              onAiEdit={() => {
                launchEdit({
                  revisionId: entry.approvedRevision.revisionId,
                });
              }}
              onNineSlice={nineSliceOf(entry)}
            />
          )}
          renderRevision={(entry, onEdit, onViewActive) => (
            <RevisionCorrection
              orpc={orpc}
              project={openProject}
              entry={entry}
              onEdit={onEdit}
              onViewActive={onViewActive}
              aiEditUnavailableReason={aiEditUnavailableReason}
              onAiEdit={() => {
                launchEdit({
                  revisionId: entry.approvedRevision.revisionId,
                });
              }}
              renderExport={() => (
                <QuickExportButton
                  quick={quickExport}
                  entry={entry}
                  className="w-full"
                >
                  Export PNG
                </QuickExportButton>
              )}
              approvedCandidateIds={approvedCandidateIds}
            />
          )}
          onGenerate={() => {
            setTextLaunch({});
            onNavigate("generate");
          }}
          onUseReferenceSet={(referenceSetId) => {
            setComposer(undefined);
            setReferenceLaunch({ referenceSetId });
            onNavigate("generate");
          }}
          onJobs={() => {
            onNavigate("jobs");
          }}
          detailActions={{
            exports: orpc.exports,
            editing: orpc.editing,
            aiUnavailableReason: aiEditUnavailableReason,
            onConnection: openConnection,
            onAiEdit: (revisionId) => {
              launchEdit({ revisionId });
            },
            onReference: (revisionId) => {
              launchEdit({ revisionId, mode: "reference" });
            },
            jobReview: (resultId) => {
              const job = jobList?.find(({ slots }) =>
                slots.some(({ attempts }) =>
                  attempts.some(
                    ({ candidate }) => candidate?.resultId === resultId
                  )
                )
              );
              return (
                job &&
                (() => {
                  onNavigate("jobs", {
                    jobId: job.id,
                    mode: "review",
                    resultId,
                  });
                })
              );
            },
            onJob: (jobId) => {
              onNavigate("jobs", { jobId, mode: "detail" });
            },
            godot,
            renderExport: (entry, secondary) => (
              <QuickExportButton
                quick={quickExport}
                entry={entry}
                size="compact"
                variant={secondary === true ? "quiet" : "default"}
              >
                Export PNG…
              </QuickExportButton>
            ),
            renderExportAgain: (entry, previous) => (
              <ExportAgainButton
                quick={quickExport}
                entry={entry}
                previous={previous}
              />
            ),
            renderAnimations: (ids) => (
              <>
                <ViewsEntry
                  records={openProject.generationRecords}
                  revisionIds={ids}
                  onOpen={openViews}
                />
                <AssetClips
                  clips={orpc.clips}
                  projectId={openProject.id}
                  records={openProject.generationRecords}
                  revisionIds={ids}
                  openClip={(target) => {
                    openClipView({ target });
                  }}
                  openSheet={(target) => {
                    openClipView({ target, sheet: true });
                  }}
                  review={(jobId) => {
                    onNavigate("jobs", { jobId, mode: "review" });
                  }}
                />
              </>
            ),
            onReviewExport: (revisionId) => {
              openExportPage(revisionId, { kind: "prepare" });
            },
            onExportReceipts: (revisionId) => {
              openExportPage(revisionId, { kind: "history" });
            },
            onExport: quickExport.exportPng,
            onRename: setRenaming,
            onCharacterCard: (entry) => {
              setGodotSet(undefined);
              character.open(...cardOf(openProject.generationRecords, entry));
            },
            onPalette: (seed) => {
              setPaletteRequest((previous) => ({
                id: (previous?.id ?? 0) + 1,
                seed,
              }));
              onNavigate("art-direction");
            },
            setAside,
            changeSetAside,
          }}
          exportInspection={
            <ExportInspection
              exports={orpc.exports}
              projectId={openProject.id}
              choosePng={chooseExportPng}
            />
          }
          renderCandidateTools={(candidate, settings, origin, sourceOnly) => {
            const hd = settings?.artType === "hd";
            return (
              <EditorWorkspace
                key={candidate.resultId}
                surface="library"
                {...editorProps}
                input={candidate}
                {...originProps(origin, "candidate")}
                hd={hd}
                target={
                  hd
                    ? settings?.targetSize
                    : targetSizeSchema.safeParse(settings?.targetSize).data
                }
                initialTool={openingTool(candidate, settings)}
                renderApproval={(
                  result,
                  png,
                  _origin,
                  options?: EditorApprovalOptions
                ) =>
                  sourceOnly && result.resultId === candidate.resultId ? (
                    <BlockedApprove
                      label={keepLabel(result)}
                      reason="A Source without its Palette Lock result cannot be approved."
                    />
                  ) : (
                    renderSavedApproval(
                      result,
                      png,
                      keepLabel(result),
                      options?.onPrepare,
                      options
                    )
                  )
                }
              />
            );
          }}
        />
      </div>
      <div hidden={view !== "art-direction"} className="art-direction-surface">
        <ArtDirection
          styles={orpc.styles}
          jobs={orpc.jobs}
          project={openProject}
          newPaletteRequest={paletteRequest}
          onPaletteSaved={() => {
            if (paletteRequest?.from !== undefined) {
              onNavigate(paletteRequest.from);
            }
          }}
        />
      </div>
      <div hidden={view !== "tilesets"} className="tilesets-surface">
        <TilesetsWorkspace
          orpc={orpc}
          project={openProject}
          active={view === "tilesets"}
          diagnosis={diagnosis}
          codexEnabled={codexEnabled}
          codexChecking={codexChecking}
          request={tilesetRequest}
          setAside={setAside}
          changeSetAside={changeSetAside}
          openConnection={openConnection}
          renderEditor={({ input, hd, origin, checkLabel }) => (
            <EditorWorkspace
              key={input.resultId}
              surface="tilesets"
              tileset
              {...editorProps}
              input={input}
              {...originProps(origin, "candidate")}
              hd={hd}
              initialTool="inspect"
              renderApproval={() => (
                <BackToTileset
                  label={checkLabel}
                  onBack={() => {
                    origin.onBack();
                  }}
                />
              )}
            />
          )}
          deliverPicture={(revisionId) => {
            openExportPage(revisionId, { kind: "godot" });
          }}
          renderGodot={(place) => (
            <GodotTilesetDelivery
              key={place.revision.revisionId}
              {...{ orpc, place, chooseGodotRoot }}
              project={openProject}
              showDelivery={showGodotDelivery}
            />
          )}
        />
      </div>
      <div
        hidden={view !== "generate" && view !== "jobs"}
        className="generation-workspace"
      >
        <JobQueue
          catalog={catalog}
          view={view === "jobs" ? "jobs" : "generate"}
          formatLaunch={formatLaunch}
          chooseFormat={chooseComposer}
          otherFormat={otherFormat}
          renderKitComposer={(gate) =>
            composer?.type === "effect" ? (
              <EffectGenerate
                orpc={orpc}
                projectId={openProject.id}
                records={openProject.generationRecords}
                gate={gate}
                referenceLimit={diagnosis?.referenceLimit}
                effectForm={effectForm}
              />
            ) : (
              <UiKitGenerate
                key={
                  composer?.target
                    ? `${composer.target.kitId}:${composer.target.piece}`
                    : "new"
                }
                orpc={orpc}
                projectId={openProject.id}
                target={composer?.target}
                gate={gate}
                onChangeTarget={
                  composer?.target &&
                  (() => {
                    onNavigate("library");
                  })
                }
                openJob={openComposedJob}
              />
            )
          }
          reviewRequest={reviewRequest}
          editLaunch={editLaunch}
          references={orpc.references}
          referenceLaunch={referenceLaunch}
          textLaunch={textLaunch}
          openJob={(jobId, mode, slotId) => {
            onNavigate("jobs", { jobId, mode: mode ?? "detail", slotId });
          }}
          openConnection={openConnection}
          openComposer={() => {
            setComposer(undefined);
            onNavigate("generate");
          }}
          drawEffectAgain={drawEffectAgain}
          openMotionComposer={(revisionId) => {
            launchEdit({ revisionId, mode: "motion" });
          }}
          openReference={(revisionId) => {
            const entry = openProject.generationRecords
              .filter(isRevisionEntry)
              .find((item) => item.approvedRevision.revisionId === revisionId);
            if (entry) {
              openApproved(entry, "selection");
            }
          }}
          projectName={openProject.name}
          characters={orpc.characters}
          viewLaunch={viewLaunch}
          closeViewLaunch={() => {
            setLaunch(undefined);
          }}
          onLaunchSent={() => {
            setLaunch((current) => current && { ...current, sent: true });
          }}
          clipRequest={
            clipLaunch && {
              launch: clipLaunch,
              core: orpc,
              close: () => {
                setLaunch(undefined);
              },
              openAnimations: () => {
                openCharacter(clipLaunch.characterAssetId);
              },
            }
          }
          openViews={openViews}
          openCharacter={openCharacter}
          openKit={(id) => {
            closeLibraryPages();
            setKitPage({ id, browseVersion: library.state.browseVersion });
            onNavigate("library");
          }}
          generateKitPiece={generateKitPiece}
          vfx={orpc.vfx}
          approveClip={(target) => {
            openClipView({ target, approve: true });
          }}
          clips={orpc.clips}
          openClip={(target) => {
            openClipView({ target });
          }}
          openClipSheet={(target) => {
            openClipView({ target, sheet: true });
          }}
          openClipGodot={(target) => {
            openClipView({ target, sheet: "godot" });
          }}
          compareClips={(compare) => {
            openClipView({ compare });
          }}
          jobs={orpc.jobs}
          referenceReview={orpc}
          tilesets={orpc.tilesets}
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
              {...approvalActions}
              {...trigger?.context}
              jobs={orpc.jobs}
              records={orpc.library}
              references={orpc.references}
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
            origin,
            selection,
            variantReferenceRevisionId,
            hd,
            defaultName
          ) => (
            <EditorWorkspace
              key={candidate.resultId}
              surface="jobs"
              {...editorProps}
              input={candidate}
              {...originProps(origin, "candidate")}
              hd={hd === true}
              target={target}
              gridStart={selection?.request}
              initialTool={
                hd !== true &&
                target !== undefined &&
                (target.width !== candidate.width ||
                  target.height !== candidate.height)
                  ? "grid"
                  : "inspect"
              }
              renderApproval={(
                result,
                png,
                _origin,
                options?: EditorApprovalOptions
              ) => (
                <RecordedCandidateApproval
                  {...approvalActions}
                  location="local edit"
                  defaultName={defaultName}
                  blocked={
                    hd !== true &&
                    target !== undefined &&
                    !sameSize(result, target) &&
                    sameSize(result, candidate)
                      ? sizeBlock(result, { targetSize: target, hd: false })
                      : undefined
                  }
                  {...options}
                  jobs={orpc.jobs}
                  records={orpc.library}
                  references={orpc.references}
                  assets={orpc.assets}
                  projects={orpc.projects}
                  catalog={catalog}
                  projectId={openProject.id}
                  candidate={result}
                  png={png}
                  selection={
                    result.resultId === candidate.resultId
                      ? selection
                      : undefined
                  }
                  variantReferenceRevisionId={variantReferenceRevisionId}
                  approvedRevision={findApprovedRevision(
                    openProject,
                    result.resultId
                  )}
                  triggerLabel={keepLabel(result)}
                  triggerVariant="default"
                  triggerClassName="editor-approve"
                />
              )}
            />
          )}
          diagnosis={diagnosis}
          codexEnabled={codexEnabled}
          codexChecking={codexChecking}
          setAside={setAside}
          changeSetAside={changeSetAside}
        />
      </div>
      <RenameAssetDialog
        orpc={orpc}
        projectId={openProject.id}
        target={renaming}
        onClose={() => {
          setRenaming(undefined);
        }}
      />
    </div>
  );
}

function ProjectWorkspace({
  orpc,
  version,
  coreStatus,
}: {
  orpc: CoreQueryUtils;
  version?: { appVersion: string; coreVersion: string };
  coreStatus?: "reconnecting" | "failed";
}) {
  const queries = useQueryClient();
  const [slicing, setSlicing] = useState(false);
  const { data: projectId } = useQuery(
    orpc.projects.current.queryOptions({
      retry: false,
      networkMode: "always",
      select: (project) => project?.id ?? null,
    })
  );
  const writeFailed = useClipWriteFailed(orpc.clips, projectId);
  const usageOptions = usageLimitOptions(orpc.jobs);
  const readUsage = () =>
    queries.getQueryData<UsageLimit>(usageOptions.queryKey);
  // The titlebar, Jobs, and Style Profile subscribe to this same query.
  const { data: journal } = useQuery({
    ...jobListOptions(orpc.jobs, projectId ?? undefined),
    staleTime: 0,
    refetchInterval: (query) =>
      hasActiveJobs(query.state.data, readUsage()) ? 500 : idleJobPollMs,
    // A covered window still has to notice when a job finishes.
    refetchIntervalInBackground: true,
  });
  const activeJobs = hasActiveJobs(journal, readUsage());
  const connection = useConnection(
    orpc.codex,
    chooseCodexExecutable,
    activeJobs
  );
  const { checkedAt, refreshObservation } = connection;
  const usage = useQuery({
    ...usageOptions,
    refetchInterval: activeJobs || connection.checking ? 500 : idleJobPollMs,
  });
  const { refetch: refreshUsage } = usage;
  // A short job can finish before the first progress poll. A new job and
  // the end of active work both warrant a refresh outside regular polling.
  const latestJobId = journal?.[0]?.id;
  useEffect(() => {
    if (!activeJobs && latestJobId !== undefined) {
      void refreshObservation({ cancelRefetch: false });
    }
  }, [activeJobs, latestJobId, refreshObservation]);
  useEffect(() => {
    if (!activeJobs && (checkedAt !== 0 || latestJobId !== undefined)) {
      void refreshUsage({ cancelRefetch: false });
    }
  }, [activeJobs, checkedAt, latestJobId, refreshUsage]);
  const { checked } = connection;
  const usageStatus = usage.isError ? undefined : usage.data;
  const codexStatus = connectionStatus(connection, usageStatus);
  const aiAvailability = generationAvailability(
    checked,
    connection.online,
    connection.enabled,
    connection.checking
  );
  const aiEditUnavailableReason = allowsGeneration(
    checked,
    connection.online,
    connection.enabled
  )
    ? undefined
    : sessionMessages[aiAvailability];
  return (
    <ProjectCreation
      projects={orpc.projects}
      jobs={orpc.jobs}
      clips={orpc.clips}
      tilesets={orpc.tilesets}
      vfx={orpc.vfx}
      libraryNotes={orpc.libraryNotes}
      chooseFolder={chooseProjectFolder}
      recents={recents}
      subscribeToCommands={subscribeToAppCommands}
      codexStatus={codexStatus}
      offlineNote={
        slicing && connection.enabled !== false && !connection.online
          ? "Slicing works offline. It uses the PNG already in your project."
          : undefined
      }
      godotStatus={
        projectId === undefined || projectId === null ? undefined : (
          <GodotTargetStatus
            key={projectId}
            exports={orpc.exports}
            projectId={projectId}
          />
        )
      }
      version={version}
      coreStatus={coreStatus}
      writeFailed={writeFailed}
      renderConnection={(project, backLabel, onBack) => (
        <ConnectionDiagnostics
          state={connection}
          jobs={orpc.jobs}
          usage={usageStatus}
          usageError={usage.error}
          project={project}
          backLabel={backLabel}
          onBack={onBack}
        />
      )}
      renderWorkspace={(
        project,
        view,
        library,
        navigate,
        openConnection,
        reviewRequest,
        tilesetRequest
      ) => (
        <OpenWorkspace
          key={project.id}
          orpc={orpc}
          openProject={project}
          view={view}
          diagnosis={checked}
          codexEnabled={connection.enabled}
          codexChecking={connection.checking}
          aiEditUnavailableReason={aiEditUnavailableReason}
          library={library}
          onNavigate={navigate}
          openConnection={openConnection}
          reviewRequest={reviewRequest}
          tilesetRequest={tilesetRequest}
          onSlicing={setSlicing}
        />
      )}
    />
  );
}

interface ReadyCore {
  orpc: CoreQueryUtils;
  version: { appVersion: string; coreVersion: string };
}

function CoreConnectionNotice({
  reconnecting,
  failed,
}: {
  reconnecting: boolean;
  failed: boolean;
}) {
  let title = "Connecting to the local worker…";
  if (failed) {
    title = "Local worker unavailable";
  } else if (reconnecting) {
    title = "Reconnecting to the local worker";
  }
  return (
    <Dialog open disablePointerDismissal>
      <DialogContent
        className="core-connection"
        data-reconnecting={reconnecting}
        data-failed={failed}
        showCloseButton={false}
        overlayClassName="bg-transparent"
        finalFocus={false}
      >
        <Alert role={failed ? "alert" : "status"} variant="info">
          <RefreshCwIcon aria-hidden="true" />
          <AlertTitle>
            <DialogTitle>{title}</DialogTitle>
          </AlertTitle>
          {(reconnecting || failed) && (
            <AlertDescription>
              <DialogDescription>
                {failed
                  ? "Your project files are safe. Retry, or quit and reopen GameArtCraft."
                  : "Showing the last verified state while the worker reconnects. Reopen your project to continue from saved work."}
              </DialogDescription>
            </AlertDescription>
          )}
        </Alert>
        {reconnecting && (
          <section
            className="core-recovery-details"
            aria-label="Waits for the worker"
          >
            <header>
              <h2>Reconnecting</h2>
              <span>Writes paused</span>
            </header>
            <dl>
              <div>
                <dt>Save and approve</dt>
                <dd>Available after you reopen the project</dd>
              </div>
              <div>
                <dt>New AI requests</dt>
                <dd>Wait for the worker</dd>
              </div>
            </dl>
          </section>
        )}
        <Button
          size="compact"
          variant={reconnecting ? "default" : "secondary"}
          onClick={() => {
            window.postMessage("core:connect", "*");
          }}
        >
          {reconnecting ? "Reconnect now" : "Retry connection"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function App() {
  const drafts = useMemo(() => createDraftBoundary(), []);
  const [ready, setReady] = useState<ReadyCore>();
  const [connection, setConnection] = useState<
    "connecting" | "ready" | "failed"
  >("connecting");
  useEffect(() => {
    let generation = 0;
    const unsubscribe = subscribeToCore((event) => {
      generation += 1;
      const active = generation;
      if (typeof event === "string") {
        setConnection(event === "failed" ? "failed" : "connecting");
        return;
      }
      setConnection("connecting");
      const orpc = event;
      const checkConnection = async () => {
        try {
          const [version] = await Promise.all([
            queryClient.query(
              orpc.version.queryOptions({ retry: false, networkMode: "always" })
            ),
            queryClient.query(
              orpc.projects.current.queryOptions({
                retry: false,
                networkMode: "always",
              })
            ),
          ]);
          if (active === generation) {
            setReady({ orpc, version });
            setConnection("ready");
            window.postMessage("core:connected", "*");
          }
        } catch {
          if (active === generation) {
            setConnection("failed");
          }
        }
      };
      void checkConnection();
    });
    return () => {
      generation += 1;
      unsubscribe();
    };
  }, []);

  const surface = useRef<HTMLElement>(null);
  useFocusRecovery(surface);

  const failed = connection === "failed";
  const connecting = connection !== "ready";
  const reconnecting = connection === "connecting" && ready !== undefined;
  const coreStatus = failed ? "failed" : "reconnecting";
  return (
    <DraftBoundary.Provider value={drafts}>
      <main ref={surface} className="app-root">
        {ready && (
          <div className="core-workspace" inert={connecting}>
            <ProjectWorkspace
              key={ready.orpc.projects.current
                .queryOptions()
                .queryKey.join("/")}
              orpc={ready.orpc}
              version={ready.version}
              coreStatus={connecting ? coreStatus : undefined}
            />
          </div>
        )}
        {connecting && (
          <CoreConnectionNotice reconnecting={reconnecting} failed={failed} />
        )}
        <QuitConfirmation />
      </main>
    </DraftBoundary.Provider>
  );
}

/** The last resort for a failure no part of the app could contain. */
function AppFailed() {
  return (
    <main className="app-failed">
      <h1>GameArtCraft stopped working</h1>
      <p role="alert">
        Your project files are safe. Reload to continue from your saved work.
      </p>
      <Button
        onClick={() => {
          window.location.reload();
        }}
      >
        Reload
      </Button>
    </main>
  );
}

const root = document.querySelector("#root");
if (!root) {
  throw new Error("Missing application root");
}
createRoot(root).render(
  <QueryClientProvider client={queryClient}>
    <ErrorBoundary fallback={<AppFailed />}>
      <StatesGate app={<App />} />
    </ErrorBoundary>
  </QueryClientProvider>
);
