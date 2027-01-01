import { galleryErrors } from "@gameartcraft/contracts";
import type {
  DamagedRecord,
  Gallery,
  GalleryListInput,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { ORPCError } from "@orpc/client";
import { keepPreviousData, skipToken, useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  FolderIcon,
  ListIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { useInspectorVariant } from "#ux-audit";

import { fileManager } from "../../../file-manager";
import type { ClipsQueryUtils } from "../../animations/ui/clip-editor/use-clip-document";
import { clipListQuery } from "../../animations/ui/clip-editor/use-clip-document";
import {
  LibraryClipInspector,
  LibraryClipShelf,
} from "../../animations/ui/library-clip-shelf";
import type { LibraryClipActions } from "../../animations/ui/library-clip-shelf";
import { clipSources, libraryClips } from "../../animations/ui/library-clips";
import type { LibraryClip } from "../../animations/ui/library-clips";
import { activeRevisionOf } from "../../candidates/ui/import-session";
import type {
  EditorSelection,
  PngImportProps,
  RevisionEntry,
} from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { jobListOptions } from "../../jobs/ui/job-queries";
import { candidateName } from "../../jobs/ui/job-view-model";
import type { PictureGroup } from "../../references/ui/components/add-image-dialog";
import { ReferenceSetSidebar } from "../../references/ui/components/reference-set-sidebar";
import { ReferenceSetView } from "../../references/ui/components/reference-set-view";
import type { ReferenceSetsModel } from "../../references/ui/reference-sets";
import { assetDisplayName } from "./asset-name";
import { useCandidateRemoval } from "./candidate-removal";
import type { CandidateRemoval } from "./candidate-removal";
import { DamagedRecordsNotice } from "./damaged-records-notice";
import { GalleryShelf, shelfSections } from "./gallery-shelf";
import type { GalleryGroup } from "./gallery-shelf";
import { RenameAssetButton } from "./item-actions";
import {
  candidateItems,
  removableResults,
  resultsOf,
  savedSelection,
} from "./library-candidates";
import { LibraryDetail } from "./library-detail";
import type { LibraryDetailActions } from "./library-detail";
import { LibraryInspector } from "./library-inspector";
import { LibraryMenu } from "./library-menu";
import { LibrarySortSelect, sortedItems } from "./library-sort";
import {
  closeLibraryDetail,
  focusCard,
  openReferenceSetId,
  referenceSetFilter,
} from "./library-state";
import type {
  CandidateItem,
  ImportTrigger,
  ReturnFocus,
  ImportWork,
  LibraryItem,
  LibraryShelfKey,
  LibraryState,
  LibraryStore,
} from "./library-state";
import { navigateTiles } from "./tile-navigation";

function revisionItems(
  records: RevisionEntry[],
  assetTags: Gallery["assetTags"]
) {
  // Active first, then newest to oldest. Number each Asset before sorting or filtering.
  const remaining = new Map<string, number>();
  // A local edit of a view stays with the other views of its character.
  const views = new Map<string, RevisionEntry["view"]>();
  for (const {
    approvedRevision: { assetId },
    view,
  } of records) {
    remaining.set(assetId, (remaining.get(assetId) ?? 0) + 1);
    views.set(assetId, views.get(assetId) ?? view);
  }
  return records.map((entry): Extract<LibraryItem, { kind: "revision" }> => {
    const { assetId } = entry.approvedRevision;
    const ordinal = remaining.get(assetId) ?? 1;
    remaining.set(assetId, ordinal - 1);
    return {
      kind: "revision",
      entry,
      candidate: entry.revisionResult,
      name: assetDisplayName(entry),
      tags: assetTags?.[assetId],
      view: views.get(assetId),
      ordinal,
    };
  });
}

/** The clips the Library lists beside its images. */
export interface LibraryAnimations extends LibraryClipActions {
  clips: ClipsQueryUtils;
  records: Project["generationRecords"];
}

type LibraryBrowserProps = Pick<
  PngImportProps,
  | "assets"
  | "catalog"
  | "jobs"
  | "active"
  | "projectId"
  | "approvedCandidateIds"
  | "renderRevision"
  | "renderCandidateApproval"
  | "exportInspection"
  | "showFolder"
  | "onUseReferenceSet"
> & {
  library: LibraryStore;
  damagedRecords?: readonly DamagedRecord[];
  pending: boolean;
  chooser: {
    isPending: boolean;
    isError: boolean;
    mutate: (trigger: ImportTrigger) => void;
  };
  reveal: { isPending: boolean; isError: boolean; mutate: () => void };
  onEdit: (editor: EditorSelection) => void;
  onOpenWork: (work: ImportWork) => void;
  /** What takes focus back from the import screen or the image editor. */
  returnFocus?: ReturnFocus;
  onReturnFocused: () => void;
  onGenerate?: () => void;
  onJobs?: () => void;
  detailActions?: LibraryDetailActions;
  referenceSets?: ReferenceSetsModel;
  libraryCollections?: ReactNode;
  animations?: LibraryAnimations;
};

function editorSelection(selected: LibraryItem): EditorSelection {
  if (selected.kind === "revision") {
    return {
      candidate: selected.candidate,
      name: selected.name,
      revisionId: selected.entry.approvedRevision.revisionId,
    };
  }
  return savedSelection(selected.saved, selected.name);
}

function usesAssetFilter(filter: string) {
  return filter === "all" || filter === "previous";
}

/** Results that are not Assets always show as cards, and so do clips. */
function showsCards(filter: string) {
  return !usesAssetFilter(filter);
}

const clipsFilter = "animations";

function LibrarySidebar({
  filters,
  tags,
  tag,
  onTag,
  filter,
  inspecting,
  canInspect,
  loading,
  onSelect,
  referenceSets,
  libraryCollections,
  showFolder,
  reveal,
}: Pick<LibraryBrowserProps, "showFolder" | "reveal" | "libraryCollections"> & {
  referenceSets: ReactNode;
  filters: { id: string; name: string; count: number }[];
  filter: string;
  tags: { name: string; count: number }[];
  tag?: string;
  onTag: (tag: string) => void;
  inspecting: boolean;
  canInspect: boolean;
  loading: boolean;
  onSelect: (filter: string) => void;
}) {
  return (
    <aside className="library-sidebar">
      <nav className="library-sidebar-group" aria-label="Library views">
        <p className="library-sidebar-title">Library</p>
        {filters.map((option) => (
          <Button
            key={option.id}
            variant="ghost"
            size={null}
            className="library-nav-row"
            aria-pressed={filter === option.id && !inspecting}
            disabled={loading}
            focusableWhenDisabled={loading}
            onClick={() => {
              onSelect(option.id);
            }}
          >
            <span>{option.name}</span>{" "}
            <small>{loading ? "–" : option.count}</small>
          </Button>
        ))}
        {canInspect && (
          <Button
            variant="ghost"
            size={null}
            className="library-nav-row"
            aria-pressed={inspecting}
            onClick={() => {
              onSelect("inspect");
            }}
          >
            <span>Inspect PNG</span>
          </Button>
        )}
      </nav>
      {referenceSets}
      {libraryCollections}
      {tags.length > 0 && (
        <nav className="library-sidebar-group" aria-label="Shelves">
          <div className="library-sidebar-heading">
            <p>Shelves</p>
          </div>
          {tags.map(({ name, count }, index) => (
            <Button
              key={name}
              variant="ghost"
              size={null}
              className="library-nav-row library-nav-tag"
              title={name}
              aria-pressed={tag === name}
              disabled={loading}
              focusableWhenDisabled={loading}
              onClick={() => {
                onTag(name);
              }}
            >
              <i data-color={index % 8} aria-hidden="true" />
              <span>{name}</span> <small>{count}</small>
            </Button>
          ))}
        </nav>
      )}
      {showFolder && (
        <div className="library-sidebar-footer">
          <Button
            variant="ghost"
            size={null}
            title={`Show project in ${fileManager}`}
            focusableWhenDisabled
            disabled={reveal.isPending}
            onClick={() => {
              reveal.mutate();
            }}
          >
            <FolderIcon />
            <span>Show project in {fileManager}</span>
          </Button>
          {reveal.isError && (
            <p role="alert">Could not show the project folder.</p>
          )}
        </div>
      )}
    </aside>
  );
}

function viewActiveRevision(
  selected: LibraryItem | undefined,
  records: Project["generationRecords"],
  library: LibraryStore
): (() => void) | undefined {
  const active =
    selected?.kind === "revision"
      ? activeRevisionOf(records, selected.entry)
      : undefined;
  if (!active) {
    return undefined;
  }
  return () => {
    library.setState((state) => ({
      ...state,
      selectedId: active.revisionResult.resultId,
      search: "",
      tag: undefined,
      filter: "all",
      shelf: undefined,
    }));
  };
}

function LibraryNotices({
  chooser,
  damagedRecords,
  gallery,
}: Pick<LibraryBrowserProps, "chooser" | "damagedRecords"> & {
  gallery: UseQueryResult<Gallery>;
}) {
  const code: unknown =
    gallery.error instanceof ORPCError ? gallery.error.code : undefined;
  const message = Object.entries(galleryErrors).find(
    ([key]) => key === code
  )?.[1].message;
  return (
    <>
      {chooser.isPending && <output>Reading PNG…</output>}
      {chooser.isError && (
        <p role="alert">Could not select a PNG. Try again.</p>
      )}
      {damagedRecords && <DamagedRecordsNotice records={damagedRecords} />}
      {gallery.data?.unreadableRecords !== undefined && (
        <p role="alert">
          {gallery.data.unreadableRecords} Generation Record
          {gallery.data.unreadableRecords === 1 ? "" : "s"} could not be read.
          Check the saved project files.
        </p>
      )}
      {gallery.isFetchedAfterMount && gallery.isError && (
        <div role="alert">
          {message ?? "Could not read the Library catalog."}{" "}
          <Button
            onClick={() => {
              void gallery.refetch();
            }}
          >
            Retry catalog
          </Button>
        </div>
      )}
    </>
  );
}

function scopeName(filter: string, count: number) {
  switch (filter) {
    case clipsFilter: {
      return count === 1 ? "clip" : "clips";
    }
    case "candidates": {
      return "awaiting review";
    }
    case "set-aside": {
      return "set aside";
    }
    case "previous": {
      return count === 1 ? "previous revision" : "previous revisions";
    }
    case "imported": {
      return count === 1 ? "imported PNG" : "imported PNGs";
    }
    default: {
      return "approved";
    }
  }
}

function toolbarSummary(
  ready: boolean,
  filter: string,
  total: number,
  matches?: { count: number; filters: number },
  rebuilding = false
) {
  if (!ready) {
    return rebuilding ? "Rebuilding local catalog" : "Opening saved catalog…";
  }
  const count =
    matches === undefined ? String(total) : `${matches.count} of ${total}`;
  const scope = `${count} ${scopeName(filter, total)}`;
  if (matches !== undefined) {
    return matches.filters === 0
      ? scope
      : `${scope} · ${matches.filters} filter${matches.filters === 1 ? "" : "s"}`;
  }
  return scope;
}

function LibraryToolbar({
  heading,
  shelf,
  onBack,
  scopeTotal,
  layout,
  zoom,
  sort,
  update,
  pending,
  chooser,
  enabled,
  filter,
  matches,
  rebuilding,
  inspecting = false,
}: Pick<LibraryState, "layout" | "zoom" | "sort"> &
  Pick<LibraryBrowserProps, "pending" | "chooser"> & {
    heading?: string;
    shelf?: { name: string; items: LibraryItem[] };
    onBack: () => void;
    /** Inspect PNG has no gallery to search, zoom or lay out. */
    inspecting?: boolean;
    /** Set when a search or tag narrows the current view. */
    matches?: { count: number; filters: number };
    rebuilding: boolean;
    scopeTotal: number;
    enabled: boolean;
    filter: string;
    update: (state: Partial<LibraryState>) => void;
  }) {
  const empty = enabled && shelf === undefined && scopeTotal === 0;
  return (
    <header className="library-toolbar">
      <div className="min-w-0">
        {shelf !== undefined && (
          <nav className="library-detail-breadcrumb" aria-label="Breadcrumb">
            <Button
              className="library-detail-back"
              variant="ghost"
              size={null}
              onClick={onBack}
            >
              <ArrowLeftIcon aria-hidden="true" size={14} />
              Library
            </Button>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{shelf.name}</span>
          </nav>
        )}
        <h1 id="library-gallery-title" tabIndex={-1}>
          {shelf?.name ?? heading}
        </h1>
        <p className="text-caption text-workbench-muted-text">
          {inspecting
            ? "Exported PNGs · actual size, read-only"
            : toolbarSummary(
                enabled,
                filter,
                shelf?.items.length ?? scopeTotal,
                matches,
                rebuilding
              )}
        </p>
      </div>
      {/* Nothing here to zoom, sort or lay out. */}
      {!inspecting && !empty && (
        <>
          {/* Clip tiles play at one size. */}
          {filter !== clipsFilter && (
            <ToggleGroup
              className="library-zoom"
              disabled={!enabled}
              aria-label="Library zoom"
              value={[String(zoom)]}
              onValueChange={(value) => {
                if (value[0] === "fit") {
                  update({ zoom: "fit" });
                } else if (value[0] === "2" || value[0] === "3") {
                  update({ zoom: Number(value[0]) });
                }
              }}
            >
              <ToggleGroupItem value="fit" disabled={!enabled}>
                Fit
              </ToggleGroupItem>
              <ToggleGroupItem value="2" disabled={!enabled}>
                2×
              </ToggleGroupItem>
              <ToggleGroupItem value="3" disabled={!enabled}>
                3×
              </ToggleGroupItem>
            </ToggleGroup>
          )}
          <LibrarySortSelect
            sort={sort}
            disabled={!enabled}
            onChange={(next) => {
              update({ sort: next });
            }}
          />
          {/* Results that are not Assets always show as cards. */}
          {!showsCards(filter) && (
            <ToggleGroup
              className="library-layout"
              disabled={!enabled}
              aria-label="Library layout"
              value={[layout]}
              onValueChange={(value) => {
                if (value[0] === "shelves" || value[0] === "list") {
                  update({ layout: value[0] });
                }
              }}
            >
              <ToggleGroupItem value="shelves" disabled={!enabled}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 20h18M3 12h18M6 12V6M10 12V8M15 20v-5M19 20v-3" />
                </svg>
                Shelves
              </ToggleGroupItem>
              <ToggleGroupItem value="list" disabled={!enabled}>
                <ListIcon />
                List
              </ToggleGroupItem>
            </ToggleGroup>
          )}
        </>
      )}
      {/* An import never lands here; its button would only crowd the row. */}
      {filter !== "previous" && (
        <Button
          size="compact"
          variant="secondary"
          data-import-trigger="toolbar"
          title="Import PNG"
          disabled={pending || !enabled}
          focusableWhenDisabled={pending}
          onClick={() => {
            chooser.mutate("toolbar");
          }}
        >
          <UploadIcon />
          Import PNG
        </Button>
      )}
    </header>
  );
}

/** The name each AI result would be approved with, by its Source. */
function jobResultNames(jobs: GenerationJob[] | undefined) {
  return new Map(
    jobs?.flatMap((job) =>
      job.slots.flatMap((slot) =>
        slot.attempts.flatMap(({ candidate }) =>
          candidate === null
            ? []
            : [[candidate.sourceId, candidateName(job, slot)] as const]
        )
      )
    )
  );
}

/** What is left of a UI kit piece once one of its pictures is approved. It can
 * still be opened in Jobs, but nothing about it waits for a decision. */
function decidedKitSources(
  jobs: GenerationJob[] | undefined,
  approved: ReadonlySet<string>
) {
  const kitJobs = jobs?.filter(({ request }) => request.uiKit) ?? [];
  return new Set(
    kitJobs.flatMap((job) => {
      const made = job.slots.flatMap(({ attempts }) =>
        attempts.flatMap(({ candidate }) => candidate ?? [])
      );
      return made.some(({ resultId }) => approved.has(resultId))
        ? made.map(({ sourceId }) => sourceId)
        : [];
    })
  );
}

/** The catalog knows the full IDs, not the short codes the tiles show. */
function shownCode(item: LibraryItem) {
  return item.kind === "revision"
    ? shortId("A", item.entry.approvedRevision.assetId)
    : shortId("C", item.candidate.resultId);
}

function filterGalleryGroups(
  groups: GalleryGroup[],
  filter: string,
  search: string,
  matchedResults?: string[]
) {
  const matches = matchedResults && new Set(matchedResults);
  const text = search.trim().toLowerCase();
  // The catalog knows neither job titles nor the short codes.
  const named = (item: LibraryItem) =>
    text.length > 0 &&
    ((item.kind !== "revision" && item.name.toLowerCase().includes(text)) ||
      shownCode(item).toLowerCase() === text);
  // A folded step keeps its result findable.
  const found = (item: LibraryItem) =>
    !matches ||
    [item, ...(item.kind === "revision" ? [] : item.earlier)].some(
      (step) => matches.has(step.candidate.resultId) || named(step)
    );
  return groups
    .filter((group) =>
      filter === "all" ? group.id === "approved" : filter === group.id
    )
    .map((group) => ({
      ...group,
      items: group.items.filter(found),
    }))
    .filter((group) => group.items.length > 0);
}

function galleryView(
  saved: Gallery | undefined,
  {
    filter: chosenFilter,
    selectedId,
    pinned,
    shownId,
    search,
    sort,
  }: Pick<
    LibraryState,
    "filter" | "selectedId" | "pinned" | "shownId" | "search" | "sort"
  >,
  approvedCandidateIds: ReadonlySet<string> | undefined,
  setAside: ReadonlySet<string> | undefined,
  jobs: GenerationJob[] | undefined,
  clips: {
    approved: LibraryClip[];
    waiting: LibraryClip[];
    poses: ReadonlySet<string>;
  }
) {
  const active = saved?.approved ?? [];
  const previous = saved?.previous ?? [];
  const records = [...active, ...previous];
  const revisions = revisionItems(records, saved?.assetTags);
  // The list can refresh before the Project records do. Its own entries name
  // the approval too, so an open approval dialog is never unmounted between.
  const approvedIds = new Set([
    ...(approvedCandidateIds ?? []),
    ...records.flatMap((entry) => entry.approvedCandidateResultId ?? []),
  ]);
  const { heads, imports, all } = candidateItems(saved, {
    shownId,
    setAside,
    jobNames: jobResultNames(jobs),
  });
  const decided = decidedKitSources(jobs, approvedIds);
  const candidates = heads.filter(
    ({ aside: put, candidate: { sourceId } }) =>
      !put && !clips.poses.has(sourceId) && !decided.has(sourceId)
  );
  const aside = heads.filter((item) => item.aside);
  const groups: GalleryGroup[] = [
    {
      id: "approved",
      name: "Approved assets",
      items: revisions.slice(0, active.length),
    },
    { id: "candidates", name: "Candidates", items: candidates },
    { id: "set-aside", name: "Set aside", items: aside },
    { id: "imported", name: "Imported PNGs", items: imports },
    {
      id: "previous",
      name: "Previous revisions",
      items: revisions.slice(active.length),
    },
  ].map((group) => ({ ...group, items: sortedItems(group.items, sort) }));
  const firstFilter =
    active.length + clips.approved.length === 0 &&
    candidates.length + clips.waiting.length > 0
      ? "candidates"
      : "all";
  // The Set aside view goes away with its last result.
  const filter =
    chosenFilter === "set-aside" && aside.length === 0
      ? "candidates"
      : (chosenFilter ?? firstFilter);
  const visibleGroups = filterGalleryGroups(
    groups,
    filter,
    search,
    saved?.matchedResults
  );
  const visible = visibleGroups.flatMap((group) => group.items);
  const justApproved = [...imports, ...(pinned ? [pinned] : [])].find(
    (item) =>
      item.candidate.resultId === selectedId &&
      approvedIds.has(item.candidate.resultId)
  );
  const picked =
    visible.find((item) => item.candidate.resultId === selectedId) ??
    justApproved ??
    // A step that was edited further shows as its newest result.
    visible.find(
      (item) =>
        item.kind !== "revision" &&
        item.earlier.some((step) => step.candidate.resultId === selectedId)
    );
  const selected = picked ?? visible.at(0);
  const filters = [
    {
      id: "all",
      name: "All assets",
      count: active.length + clips.approved.length,
    },
    ...(clips.approved.length + clips.waiting.length > 0
      ? [
          {
            id: clipsFilter,
            name: "Animations",
            count: clips.approved.length,
          },
        ]
      : []),
    ...groups
      .filter(
        (group) =>
          group.id !== "approved" &&
          (group.id !== "set-aside" || aside.length > 0)
      )
      .map((group) => ({
        id: group.id,
        name: group.name,
        count:
          group.items.length +
          (group.id === "candidates" ? clips.waiting.length : 0),
      })),
  ];
  return {
    active,
    candidates,
    heads,
    allCandidates: all,
    approvedIds,
    records,
    revisions,
    filter,
    visibleGroups,
    picked: picked !== undefined,
    selected,
    filters,
    // Folded steps and used imports can be opened too.
    items: [
      ...new Map<string, LibraryItem>(
        [...groups.flatMap((group) => group.items), ...all].map((item) => [
          item.candidate.resultId,
          item,
        ])
      ).values(),
    ],
  };
}

function useOnceTrue(value: boolean) {
  const [seen, setSeen] = useState(value);
  if (value && !seen) {
    setSeen(true);
  }
  return seen || value;
}

function useLibraryGallery(
  catalog: LibraryBrowserProps["catalog"],
  projectId: string,
  browsing: boolean,
  { filter, search, tag }: Pick<LibraryState, "filter" | "search" | "tag">
) {
  const searchText = search.trim();
  const [text, setText] = useState(searchText);
  useEffect(() => {
    const timer = setTimeout(() => {
      setText(searchText);
    }, 180);
    return () => {
      clearTimeout(timer);
    };
  }, [searchText]);
  const input: GalleryListInput = { projectId };
  const assetTag =
    filter === undefined || usesAssetFilter(filter) ? tag : undefined;
  if (filter !== "inspect" && (text.length > 0 || assetTag !== undefined)) {
    input.filter = { text, tag: assetTag };
  }
  const probe = useQuery(
    catalog.catalogNeedsRebuild.queryOptions({
      input: { projectId },
      enabled: browsing && filter !== "inspect",
      // Only the initial rebuild notice is advisory. Keep refreshing the
      // actual gallery on every return, including changes made on disk.
      staleTime: ({ state }) => (state.data === false ? 30_000 : 0),
      retry: false,
      networkMode: "always",
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    })
  );
  const probing =
    probe.isPending || (probe.isFetching && !probe.isFetchedAfterMount);
  const gallery = useQuery(
    catalog.list.queryOptions({
      input,
      enabled: browsing && (filter === "inspect" || !probing),
      retry: false,
      networkMode: "always",
      placeholderData: keepPreviousData,
    })
  );
  const opened = useOnceTrue(gallery.isFetchedAfterMount);
  // Opening the Library waits for a fresh read. After that a view read earlier
  // on this screen shows at once and refreshes behind.
  const ready =
    gallery.isFetchedAfterMount ||
    gallery.isPlaceholderData ||
    (opened && gallery.data !== undefined);
  return {
    gallery,
    text,
    ready,
    rebuilding: probe.data === true && !probing && gallery.isPending && !ready,
    saved: ready && gallery.isSuccess ? gallery.data : undefined,
  };
}

function emptyMatchText(search: string, tag: string | undefined) {
  const query = search.trim();
  if (query !== "" && tag !== undefined) {
    return `Nothing matches “${query}” and the ${tag} tag. Your approved Assets are unchanged.`;
  }
  if (query !== "") {
    return `Nothing matches “${query}”. Your approved Assets are unchanged.`;
  }
  return `No approved Asset has the ${tag ?? "selected"} tag.`;
}

const emptyScopes: Record<string, { title: string; detail: string }> = {
  candidates: {
    title: "Nothing is waiting",
    detail: "Every Candidate has been approved, set aside or removed.",
  },
  imported: {
    title: "No imported PNGs",
    detail: "PNGs you import are kept here, with the Assets made from them.",
  },
  previous: {
    title: "No previous revisions",
    detail: "Older versions show here after you approve a change to an Asset.",
  },
};

interface LibraryEmptyProps {
  filtered?: boolean;
  loading?: boolean;
  search?: string;
  tag?: string;
  noun?: string;
  /** Results that exist outside the empty view, so it can point to them. */
  waiting?: number;
  approved?: number;
  scope?: string;
  onScope?: (filter: string) => void;
  onClear?: () => void;
  onClearSearch?: () => void;
  onImport?: () => void;
  onGenerate?: () => void;
}

function focusLibrarySearch() {
  document.querySelector<HTMLInputElement>("#library-search")?.focus();
}

function EmptyMatches({
  search = "",
  tag,
  noun,
  onClear,
  onClearSearch,
}: Pick<
  LibraryEmptyProps,
  "search" | "tag" | "noun" | "onClear" | "onClearSearch"
>) {
  const searching = search.trim() !== "";
  return (
    <div className="library-empty">
      <h2>No matching {noun}</h2>
      <p>{emptyMatchText(search, tag)}</p>
      <div className="library-empty-actions">
        {searching && (
          <Button size="compact" onClick={onClearSearch}>
            Clear search
          </Button>
        )}
        {(!searching || tag !== undefined) && (
          <Button
            size="compact"
            variant={searching ? "secondary" : "default"}
            onClick={onClear}
          >
            Clear filters
          </Button>
        )}
      </div>
      <small>
        {noun === "Candidates" ? "Search name or ID" : "Search name, tag or ID"}{" "}
        · Esc clears the field.
      </small>
    </div>
  );
}

/** A view without results in a Library that has some elsewhere. */
function EmptyScope({
  scope,
  approved = 0,
  onScope,
  onImport,
}: Pick<LibraryEmptyProps, "scope" | "approved" | "onScope" | "onImport">) {
  const text = emptyScopes[scope ?? ""] ?? emptyScopes.candidates;
  // Only an import fills the imported PNGs.
  const imports = scope === "imported";
  const away = imports ? "secondary" : "default";
  return (
    <div className="library-empty">
      <h2>{text.title}</h2>
      <p>{text.detail}</p>
      <div className="library-empty-actions">
        {approved > 0 ? (
          <Button
            size="compact"
            variant={away}
            onClick={() => {
              onScope?.("all");
            }}
          >
            View all assets
          </Button>
        ) : (
          <Button
            size="compact"
            variant={away}
            onClick={() => {
              onScope?.("candidates");
            }}
          >
            View Candidates
          </Button>
        )}
        <Button
          size="compact"
          variant={imports ? "default" : "secondary"}
          data-import-trigger="empty"
          onClick={onImport}
        >
          Import PNG
        </Button>
      </div>
    </div>
  );
}

function LibraryEmpty({
  filtered = false,
  loading = false,
  search = "",
  tag,
  noun = "Assets",
  waiting = 0,
  approved = 0,
  scope,
  onScope,
  onClear,
  onClearSearch,
  onImport,
  onGenerate,
}: LibraryEmptyProps) {
  if (loading) {
    return (
      <output className="library-empty">
        <h2>Opening your Library</h2>
        <p>Reading the saved project catalog.</p>
        <span className="library-empty-progress" aria-hidden="true" />
        <small>Loading · please wait</small>
      </output>
    );
  }
  if (filtered) {
    return (
      <EmptyMatches
        search={search}
        tag={tag}
        noun={noun}
        onClear={onClear}
        onClearSearch={onClearSearch}
      />
    );
  }
  if (scope === "all" && waiting > 0) {
    return (
      <div className="library-empty">
        <h2>No approved Assets yet</h2>
        <p>
          {waiting === 1
            ? "1 Candidate is waiting for your review."
            : `${waiting} Candidates are waiting for your review.`}
        </p>
        <div className="library-empty-actions">
          <Button
            size="compact"
            onClick={() => {
              onScope?.("candidates");
            }}
          >
            {waiting === 1 ? "Review Candidate" : "Review Candidates"}
          </Button>
        </div>
      </div>
    );
  }
  if (scope !== "all" && approved + waiting > 0) {
    return (
      <EmptyScope
        scope={scope}
        approved={approved}
        onScope={onScope}
        onImport={onImport}
      />
    );
  }
  return (
    <div className="library-empty library-empty-start">
      <h2>Your Library starts here</h2>
      <p>
        Import an existing PNG or generate a Candidate. Approved Assets will
        appear here after review.
      </p>
      <div className="library-empty-actions">
        <Button size="compact" data-import-trigger="empty" onClick={onImport}>
          Import PNG
        </Button>
        {onGenerate && (
          <Button size="compact" variant="secondary" onClick={onGenerate}>
            Generate…
          </Button>
        )}
      </div>
      <small>Local import works offline.</small>
    </div>
  );
}

interface ClipShelf {
  /** Two characters can share a name, so a shelf of one is told by its Asset. */
  id: string;
  name: string;
  /** What its clips' names start with and its title says. */
  said?: readonly string[];
  items: LibraryClip[];
}

/** The clip shelves of the current view, narrowed by the search. */
function clipShelves(
  { approved, waiting }: { approved: LibraryClip[]; waiting: LibraryClip[] },
  filter: string,
  search: string,
  tag: string | undefined,
  characterOf: (
    revisionId: string | undefined
  ) => { assetId: string; name: string } | undefined
): ClipShelf[] {
  const text = search.trim().toLowerCase();
  const shown = (items: LibraryClip[]) =>
    items.filter(
      ({ name, asset, referenceRevisionId }) =>
        name.toLowerCase().includes(text) ||
        characterOf(referenceRevisionId)?.name.toLowerCase().includes(text) ===
          true ||
        (asset !== undefined &&
          shortId("A", asset.assetId).toLowerCase() === text)
    );
  const moving = shown(approved.filter(({ kind }) => kind === "animation"));
  // A character with an action in every direction has a shelf of its own. Its
  // other clips stand there too; single clips of other characters share one.
  const shelved = new Set(
    moving.flatMap(({ asset }) => asset?.direction?.view.characterAssetId ?? [])
  );
  const directions = Map.groupBy(moving, ({ asset, referenceRevisionId }) => {
    const character =
      asset?.direction?.view.characterAssetId ??
      characterOf(referenceRevisionId)?.assetId;
    return character !== undefined && shelved.has(character)
      ? character
      : undefined;
  });
  // Many characters have a "Walk", so a shared shelf says whose each one is.
  const withCharacter = (items: LibraryClip[]) =>
    items.map((clip) => ({
      ...clip,
      character: characterOf(clip.referenceRevisionId)?.name,
    }));
  const kinds = [
    {
      id: "animations",
      name: "Animations",
      items: withCharacter(directions.get(undefined) ?? []),
    },
    ...[...directions].flatMap(([id, items]) => {
      const name = items.find(({ asset }) => asset?.direction)?.asset?.direction
        ?.view.characterName;
      return id === undefined || name === undefined
        ? []
        : [
            {
              id,
              name: `${name} · Animations`,
              said: [`${name}, `, `${name} `],
              items,
            },
          ];
    }),
    {
      id: "effects",
      name: "Effects",
      items: shown(approved.filter(({ kind }) => kind === "effect")),
    },
  ];
  const review = {
    id: "review",
    name: "Clips to review",
    items: withCharacter(shown(waiting)),
  };
  const shelves: Record<string, ClipShelf[]> = {
    // Clips carry no tags.
    all: tag === undefined ? kinds : [],
    [clipsFilter]: [...kinds, review],
    candidates: [review],
  };
  return (shelves[filter] ?? []).filter(({ items }) => items.length > 0);
}

/** Without an image to inspect, the first clip is the one on screen. */
function clipSelection(
  sections: readonly ClipShelf[],
  clipId: string | undefined,
  alone: boolean
) {
  const listed = sections.flatMap(({ items }) => items);
  return (
    listed.find(({ id }) => id === clipId) ?? (alone ? listed.at(0) : undefined)
  );
}

/** The project's clips, approved and waiting. */
function useLibraryClips(
  animations: LibraryAnimations | undefined,
  projectId: string,
  setAside: ReadonlySet<string> | undefined,
  jobs: GenerationJob[] | undefined
) {
  const list = useQuery(
    animations
      ? clipListQuery(animations.clips, projectId)
      : { queryKey: ["library", "no-clips"], queryFn: skipToken }
  );
  return useMemo(() => {
    const records = animations?.records ?? [];
    return {
      ...libraryClips(list.data?.clips, records, setAside),
      poses: clipSources(records, jobs),
    };
  }, [list.data, animations?.records, setAside, jobs]);
}

function useLibraryBrowser({
  jobs,
  catalog,
  projectId,
  active: browsing = true,
  library,
  approvedCandidateIds,
  exportInspection,
  detailActions,
  animations,
}: LibraryBrowserProps) {
  const state = useSelector(library, (current) => current);
  const update = (next: Partial<LibraryState>) => {
    library.setState((current) => ({
      ...current,
      // One thing is selected at a time: an image or a clip.
      ...("selectedId" in next && { clipId: undefined }),
      ...next,
    }));
  };
  const { gallery, ready, rebuilding, saved, text } = useLibraryGallery(
    catalog,
    projectId,
    browsing,
    state
  );
  const journal = useQuery(
    jobs
      ? jobListOptions(jobs, projectId)
      : { queryKey: ["library", "no-jobs"], queryFn: skipToken }
  );
  const clips = useLibraryClips(
    animations,
    projectId,
    detailActions?.setAside,
    journal.data
  );
  const view = galleryView(
    saved,
    { ...state, search: text },
    approvedCandidateIds,
    detailActions?.setAside,
    journal.data,
    clips
  );
  const { detail, pinned, tag } = state;
  const inspecting =
    view.filter === "inspect" && exportInspection !== undefined;
  const assetScope = usesAssetFilter(view.filter);
  const opened =
    view.items.find((item) => item.candidate.resultId === detail?.resultId) ??
    (pinned?.candidate.resultId === detail?.resultId ? pinned : undefined);
  const visibleTag = assetScope ? tag : undefined;
  const filtered = text.length > 0 || visibleTag !== undefined;
  const shelves = view.visibleGroups.flatMap((group) =>
    group.items[0]?.kind === "revision"
      ? shelfSections(
          group,
          view.filter === "all" && !filtered,
          visibleTag,
          saved?.tagOptions ?? []
        )
      : []
  );
  const shelf = shelves.find(
    ({ key }) =>
      key.groupId === state.shelf?.groupId &&
      key.tag === state.shelf.tag &&
      key.set === state.shelf.set
  );
  const visibleGroups =
    shelf === undefined
      ? view.visibleGroups
      : [
          {
            id: shelf.key.groupId,
            name: shelf.name,
            items: shelf.items,
          },
        ];
  // Before anything is picked, inspect the first asset on screen.
  const selected =
    shelf === undefined
      ? ((state.layout === "shelves" && !view.picked
          ? shelves[0]?.items[0]
          : undefined) ?? view.selected)
      : (shelf.items.find(
          (item) => item.candidate.resultId === state.selectedId
        ) ?? shelf.items[0]);
  const clipSections =
    shelf === undefined
      ? clipShelves(clips, view.filter, text, visibleTag, (revisionId) => {
          const drawnFrom = view.revisions.find(
            ({ entry }) => entry.approvedRevision.revisionId === revisionId
          );
          return (
            drawnFrom && {
              assetId: drawnFrom.entry.approvedRevision.assetId,
              name: drawnFrom.name,
            }
          );
        })
      : [];
  const selectedClip = clipSelection(
    clipSections,
    state.clipId,
    selected === undefined
  );
  const handleShelfChange = (next: LibraryShelfKey | undefined) => {
    update({ shelf: next, detail: undefined });
    requestAnimationFrame(() => {
      const title = document.querySelector<HTMLElement>(
        "#library-gallery-title"
      );
      title?.closest(".library-gallery")?.scrollTo({ top: 0 });
      title?.focus();
    });
  };
  const open = (item: LibraryItem, tab?: "record") => {
    update({
      detail: { resultId: item.candidate.resultId, tab },
      pinned: item,
    });
  };
  /** Opens a gallery card and records it as the card the detail returns to. */
  const openCard = (item: LibraryItem, tab?: "record") => {
    update({ selectedId: item.candidate.resultId });
    open(item, tab);
  };
  return {
    ...view,
    visibleGroups,
    selected,
    shelves,
    shelf,
    clipSections,
    selectedClip,
    handleShelfChange,
    state,
    update,
    browsing,
    gallery,
    ready,
    rebuilding,
    saved,
    text,
    inspecting,
    assetScope,
    opened,
    filtered,
    open,
    openCard,
  };
}

type LibraryView = ReturnType<typeof useLibraryBrowser>;

function galleryHeading(
  ready: boolean,
  filtered: boolean,
  inspecting: boolean,
  name?: string
) {
  if (inspecting) {
    return "Inspect PNG";
  }
  if (!ready) {
    return "Library";
  }
  return filtered ? "Search results" : name;
}

function useFailedSlots(jobs: LibraryBrowserProps["jobs"], projectId: string) {
  const { data } = useQuery(
    jobs
      ? jobListOptions(jobs, projectId)
      : { queryKey: ["library", "no-journal"], queryFn: skipToken }
  );
  return (data ?? [])
    .flatMap((job) => job.slots)
    .filter((slot) => slot.status === "failed").length;
}

function GalleryResults({
  model,
  catalog,
  jobs,
  projectId,
  actions,
  onEdit,
  onClear,
  onImport,
  onGenerate,
  onJobs,
  animations,
}: {
  model: LibraryView;
  actions?: LibraryDetailActions;
  onEdit: (item: LibraryItem) => void;
} & Pick<
  LibraryBrowserProps,
  "catalog" | "jobs" | "projectId" | "onGenerate" | "onJobs" | "animations"
> & {
    onClear: () => void;
    onImport: () => void;
  }) {
  const { filter, visibleGroups, filtered, selected, openCard, update } = model;
  const { layout, zoom } = model.state;
  const failedSlots = useFailedSlots(jobs, projectId);
  const clipRows =
    animations &&
    model.clipSections.map(({ id: shelfId, ...section }) => (
      <LibraryClipShelf
        key={shelfId}
        {...section}
        clips={animations.clips}
        projectId={projectId}
        selectedId={model.selectedClip?.id}
        tabStop={selected === undefined && model.selectedClip === undefined}
        onTileKeyDown={navigateTiles}
        onSelect={({ id }) => {
          update({ clipId: id });
        }}
        onOpen={(clip) => {
          update({ clipId: clip.id });
          animations.onOpen(clip);
        }}
      />
    ));
  if (visibleGroups.length === 0) {
    return model.clipSections.length > 0 ? (
      clipRows
    ) : (
      <LibraryEmpty
        filtered={filtered}
        search={model.text}
        tag={usesAssetFilter(filter) ? model.state.tag : undefined}
        noun={showsCards(filter) ? "Candidates" : "Assets"}
        waiting={model.candidates.length}
        approved={model.active.length}
        scope={filter}
        onScope={(next) => {
          update({ filter: next, selectedId: undefined, shelf: undefined });
        }}
        onClear={onClear}
        onClearSearch={() => {
          update({ search: "", shelf: undefined });
          focusLibrarySearch();
        }}
        onImport={onImport}
        onGenerate={onGenerate}
      />
    );
  }
  return (
    <>
      {/* Shown by CSS only once the inspector column collapses. */}
      {selected !== undefined && (
        <div className="library-narrow-note library-narrow-open">
          <p>
            Selected · <strong>{selected.name}</strong>
          </p>
          <Button
            size="compact"
            variant="secondary"
            onClick={() => {
              openCard(selected);
            }}
          >
            {selected.kind === "revision" ? "Open Asset" : "Open"}{" "}
            <ArrowUpRightIcon />
          </Button>
        </div>
      )}
      <LibraryMenu
        item={selected}
        actions={actions}
        onSelect={(resultId) => {
          update({ selectedId: resultId });
        }}
        onOpen={() => {
          if (selected) {
            openCard(selected);
          }
        }}
        onRecord={() => {
          if (selected) {
            openCard(selected, "record");
          }
        }}
        onEdit={() => {
          if (selected) {
            onEdit(selected);
          }
        }}
      >
        {visibleGroups.map((group) => (
          <GalleryShelf
            key={group.id}
            group={group}
            catalog={catalog}
            projectId={projectId}
            selectedId={
              model.selectedClip ? undefined : selected?.candidate.resultId
            }
            layout={layout}
            zoom={zoom}
            sections={
              model.shelf
                ? [model.shelf]
                : model.shelves.filter(({ key }) => key.groupId === group.id)
            }
            showAll={model.shelf !== undefined}
            shared={model.clipSections.length > 0}
            onOpenShelf={model.handleShelfChange}
            onOpen={(item) => {
              openCard(item);
            }}
            onSelect={(resultId) => {
              update({ selectedId: resultId });
            }}
          />
        ))}
      </LibraryMenu>
      {clipRows}
      {filter === "candidates" && onJobs && failedSlots > 0 && (
        <div className="library-jobs-note">
          <h2>Failed slots stay in Jobs</h2>
          <p>
            {failedSlots === 1
              ? "1 generation slot has no saved image."
              : `${failedSlots} generation slots have no saved image.`}
          </p>
          <Button variant="secondary" size="compact" onClick={onJobs}>
            Open Jobs ↗
          </Button>
        </div>
      )}
    </>
  );
}

function ActiveFilters({
  model,
  visibleTag,
  onClearTag,
  onClear,
}: {
  model: LibraryView;
  visibleTag: string | undefined;
  onClearTag: () => void;
  onClear: () => void;
}) {
  const { inspecting, filtered, visibleGroups } = model;
  if (
    !filtered ||
    inspecting ||
    (visibleGroups.length === 0 && visibleTag === undefined)
  ) {
    return null;
  }
  return (
    <div className="library-active-filters">
      {visibleTag !== undefined && (
        <Button
          className="library-filter-chip"
          variant="ghost"
          size={null}
          aria-label={`Remove tag filter ${visibleTag}`}
          onClick={onClearTag}
        >
          Tag: {visibleTag} <XIcon aria-hidden="true" />
        </Button>
      )}
      {visibleGroups.length > 0 && (
        <Button
          size="compact"
          variant="secondary"
          className="library-clear-filters"
          onClick={onClear}
        >
          Clear filters
        </Button>
      )}
      {visibleGroups.length > 0 && <small>Enter or double-click to open</small>}
    </div>
  );
}

function CatalogRecovery({
  jobs,
  projectId,
}: {
  jobs: LibraryBrowserProps["jobs"];
  projectId: string;
}) {
  const journal = useQuery(
    jobs
      ? jobListOptions(jobs, projectId)
      : { queryKey: ["catalog-recovery", "no-journal"], queryFn: skipToken }
  );
  let detail = "Reading the reconciled job journal";
  let status = "reading";
  if (journal.isError) {
    detail = "Could not read the job journal";
    status = "unavailable";
  } else if (journal.isSuccess) {
    const count = journal.data.length;
    detail = `Checked ${count} ${count === 1 ? "job" : "jobs"} against the journal`;
    status = "reconciled";
  }
  return (
    <section
      className="library-empty library-catalog-recovery"
      aria-live="polite"
    >
      <h2>Rebuilding the catalog</h2>
      <p>
        Reading your project records from disk. Your images, Sources and
        approved Revisions remain on disk.
      </p>
      <small>Local recovery · uses no AI requests</small>
      <dl>
        <div>
          <dt>Catalog</dt>
          <dd>Reading records from disk</dd>
          <dd data-stage="active">rebuilding</dd>
        </div>
        <div>
          <dt>Jobs</dt>
          <dd>{detail}</dd>
          <dd data-stage={status}>{status}</dd>
        </div>
      </dl>
    </section>
  );
}

function GalleryContents({
  model,
  props,
}: {
  model: LibraryView;
  props: LibraryBrowserProps;
}) {
  const {
    catalog,
    jobs,
    projectId,
    pending,
    chooser,
    damagedRecords,
    onJobs,
    onGenerate,
    exportInspection,
  } = props;
  const {
    browsing,
    inspecting,
    ready,
    rebuilding,
    filter,
    filtered,
    assetScope,
    filters,
    saved,
    gallery,
    update,
  } = model;
  const { tag, layout, zoom, sort } = model.state;
  const scope = filters.find((option) => option.id === filter);
  const visibleTag = assetScope ? tag : undefined;
  const handleClear = () => {
    update({ search: "", tag: undefined, shelf: undefined });
  };
  const handleClearTag = () => {
    update({ tag: undefined, shelf: undefined });
  };
  const handleImport = () => {
    chooser.mutate("empty");
  };
  return (
    <div
      className={
        inspecting ? "library-gallery library-gallery-wide" : "library-gallery"
      }
    >
      <LibraryToolbar
        heading={galleryHeading(ready, filtered, inspecting, scope?.name)}
        shelf={model.shelf}
        onBack={() => {
          model.handleShelfChange(undefined);
        }}
        scopeTotal={scope?.count ?? 0}
        enabled={ready && !gallery.isError}
        rebuilding={rebuilding}
        inspecting={inspecting}
        filter={filter}
        matches={
          filtered
            ? {
                count: [...model.visibleGroups, ...model.clipSections].reduce(
                  (total, { items }) => total + items.length,
                  0
                ),
                filters: visibleTag === undefined ? 0 : 1,
              }
            : undefined
        }
        layout={layout}
        zoom={zoom}
        sort={sort}
        update={update}
        pending={pending}
        chooser={chooser}
      />
      <LibraryNotices
        chooser={chooser}
        damagedRecords={damagedRecords}
        gallery={gallery}
      />
      <ActiveFilters
        model={model}
        visibleTag={visibleTag}
        onClearTag={handleClearTag}
        onClear={handleClear}
      />
      {browsing &&
        !ready &&
        !inspecting &&
        (rebuilding ? (
          <CatalogRecovery jobs={jobs} projectId={projectId} />
        ) : (
          <LibraryEmpty loading />
        ))}
      {inspecting && exportInspection}
      {!inspecting && ready && saved && (
        <GalleryResults
          model={model}
          catalog={catalog}
          jobs={jobs}
          projectId={projectId}
          actions={props.detailActions}
          onEdit={(item) => {
            props.onEdit(editorSelection(item));
          }}
          onClear={handleClear}
          onImport={handleImport}
          onGenerate={onGenerate}
          onJobs={onJobs}
          animations={props.animations}
        />
      )}
    </div>
  );
}

function OpenedResult({
  opened,
  model,
  props,
}: {
  opened: LibraryItem;
  model: LibraryView;
  props: LibraryBrowserProps;
}) {
  const {
    catalog,
    projectId,
    approvedCandidateIds,
    detailActions,
    onEdit,
    renderCandidateApproval,
    showFolder,
    reveal,
  } = props;
  const { open, items, saved, state } = model;
  const revision =
    opened.kind === "revision" ? opened.entry.approvedRevision : undefined;
  const shelf = model.shelves.find(({ items: shelfItems }) =>
    shelfItems.some(
      (item) =>
        item.kind === "revision" &&
        item.entry.approvedRevision.assetId === revision?.assetId
    )
  );
  const revisions = model.revisions.filter(
    ({ entry }) => entry.approvedRevision.assetId === revision?.assetId
  );
  return (
    <LibraryDetail
      item={opened}
      catalog={catalog}
      jobs={props.jobs}
      projectId={projectId}
      initialTab={state.detail?.tab}
      actions={detailActions}
      revisions={revisions}
      tagOptions={saved?.tagOptions}
      shelf={
        shelf && {
          name: shelf.name,
          open: () => {
            model.handleShelfChange(shelf.key);
          },
        }
      }
      onBack={() => {
        closeLibraryDetail(props.library);
      }}
      related={items}
      onRevision={(item) => {
        open(item);
      }}
      renderSelection={(): ReactNode =>
        opened.kind === "revision" &&
        props.renderRevision?.(opened.entry, () => {
          onEdit(editorSelection(opened));
        })
      }
      onEdit={(initialTool) => {
        onEdit({ ...editorSelection(opened), initialTool });
      }}
      renderApproval={renderCandidateApproval}
      approved={approvedCandidateIds?.has(opened.candidate.resultId) ?? false}
      onShowFolder={showFolder ? reveal.mutate : undefined}
      onOpenWork={props.onOpenWork}
    />
  );
}

/** The view that lists this card, with nothing narrowing it. */
function candidateSelection({
  candidate,
  aside,
}: CandidateItem): Partial<LibraryState> {
  return {
    filter: aside ? "set-aside" : "candidates",
    selectedId: candidate.resultId,
    pinned: undefined,
    search: "",
    tag: undefined,
    shelf: undefined,
  };
}

function useReturnFocus(
  ready: boolean,
  selectedId: string | undefined,
  {
    pending,
    returnFocus,
    onReturnFocused,
  }: Pick<LibraryBrowserProps, "pending" | "returnFocus" | "onReturnFocused">
) {
  useEffect((): (() => void) | undefined => {
    if (returnFocus === undefined || !ready || pending) {
      return undefined;
    }
    const focusTarget = () => {
      // A menu or field opened meanwhile keeps the focus.
      if (document.activeElement === document.body) {
        document
          .querySelector<HTMLElement>(
            returnFocus === "selection"
              ? `#library-result-${selectedId}`
              : `[data-import-trigger="${returnFocus}"]`
          )
          ?.focus();
      }
      onReturnFocused();
    };
    // The gallery lays its cards out again once it knows its width.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(focusTarget);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [ready, pending, returnFocus, onReturnFocused, selectedId]);
}

/** Moves the selection to the neighbour of a result that leaves the view, so
 * a row of Candidates can be sorted out one after another. */
function withNextSelection(
  actions: LibraryDetailActions | undefined,
  model: LibraryView
): LibraryDetailActions | undefined {
  const change = actions?.changeSetAside;
  if (!change) {
    return actions;
  }
  return {
    ...actions,
    changeSetAside: (resultIds, setAside) => {
      const shown = model.visibleGroups.flatMap((group) => group.items);
      const index = shown.findIndex(({ candidate }) =>
        resultIds.includes(candidate.resultId)
      );
      const next = shown[index + 1] ?? shown[index - 1];
      if (index !== -1 && next !== undefined && model.opened === undefined) {
        const { resultId } = next.candidate;
        model.update({ selectedId: resultId });
        requestAnimationFrame(() => {
          document
            .querySelector<HTMLElement>(`#library-result-${resultId}`)
            ?.focus();
        });
      }
      change(resultIds, setAside);
    },
  };
}

/** What a set can take from the Library. Nothing here is made or copied. */
function pictureGroups(model: LibraryView): PictureGroup[] {
  const candidates = model.heads.filter((item) => !item.aside);
  const listed = new Set(candidates.map((item) => item.candidate.resultId));
  return [
    {
      name: "Assets",
      items: model.revisions.filter(
        ({ entry }) => entry.activeRevision === true
      ),
    },
    { name: "Candidates", items: candidates },
    {
      name: "Imported PNGs",
      items: model.items.filter(
        (item) => item.kind === "import" && !listed.has(item.candidate.resultId)
      ),
    },
  ];
}

function OpenReferenceSet({
  model,
  props: { catalog, projectId, pending, chooser, onUseReferenceSet },
  sets,
  setId,
}: {
  model: LibraryView;
  props: LibraryBrowserProps;
  sets: ReferenceSetsModel;
  setId: string;
}) {
  const { update, ready, gallery, state } = model;
  return (
    <ReferenceSetView
      model={sets}
      setId={setId}
      catalog={catalog}
      projectId={projectId}
      ready={ready || gallery.isError}
      library={model.items}
      groups={pictureGroups(model)}
      search={state.search}
      selectedId={state.selectedId}
      importing={pending}
      importFailed={chooser.isError}
      onSelect={(resultId) => {
        update({ selectedId: resultId });
      }}
      onClearSearch={() => {
        update({ search: "" });
        focusLibrarySearch();
      }}
      onImport={() => {
        chooser.mutate("reference-set");
      }}
      onUse={onUseReferenceSet}
      onLeave={() => {
        update({ filter: "all", selectedId: undefined });
      }}
    />
  );
}

function SetsSidebar({
  props: { referenceSets, projectId },
  openId,
  onShow,
}: {
  props: LibraryBrowserProps;
  openId: string | undefined;
  onShow: (filter: string | undefined) => void;
}) {
  return (
    referenceSets?.offered === true && (
      <ReferenceSetSidebar
        model={referenceSets}
        projectId={projectId}
        openId={openId}
        onOpen={(setId) => {
          onShow(referenceSetFilter(setId));
        }}
        onDeleted={(setId) => {
          if (setId === openId) {
            onShow(undefined);
          }
        }}
      />
    )
  );
}

function LibraryMain({
  model,
  props,
  openSetId,
}: {
  model: LibraryView;
  props: LibraryBrowserProps;
  openSetId: string | undefined;
}) {
  return props.referenceSets && openSetId !== undefined ? (
    <OpenReferenceSet
      model={model}
      props={props}
      sets={props.referenceSets}
      setId={openSetId}
    />
  ) : (
    <GalleryContents model={model} props={props} />
  );
}

/** The selected clip and the character it is drawn from. */
function SelectedClip({
  clip,
  model,
  animations,
  projectId,
  onRename,
}: {
  clip: LibraryClip;
  model: LibraryView;
  animations: LibraryAnimations;
  projectId: string;
  onRename: LibraryDetailActions["onRename"];
}) {
  const drawnFrom = model.revisions.find(
    ({ entry }) =>
      entry.approvedRevision.revisionId === clip.referenceRevisionId
  );
  const character = model.revisions.find(
    ({ entry }) =>
      entry.activeRevision === true &&
      entry.approvedRevision.assetId ===
        drawnFrom?.entry.approvedRevision.assetId
  );
  return (
    <LibraryClipInspector
      key={clip.id}
      clips={animations.clips}
      projectId={projectId}
      clip={clip}
      actions={animations}
      rename={
        clip.asset &&
        onRename && (
          <RenameAssetButton
            target={{ assetId: clip.asset.assetId, name: clip.name }}
            onRename={onRename}
          />
        )
      }
      character={
        character && (
          <Button
            variant="link"
            size={null}
            title={character.name}
            onClick={() => {
              model.update({
                filter: "all",
                search: "",
                tag: undefined,
                shelf: undefined,
                selectedId: character.candidate.resultId,
              });
              focusCard(character.candidate.resultId);
            }}
          >
            <span className="truncate">{character.name}</span>
          </Button>
        )
      }
    />
  );
}

/** What can be done with the selected image or clip. */
function LibrarySelection({
  model,
  props,
  removal,
}: {
  model: LibraryView;
  props: LibraryBrowserProps;
  removal: CandidateRemoval;
}) {
  const { selected, selectedClip, records, filter, saved, update, open } =
    model;
  const { library, showFolder, reveal } = props;
  if (selectedClip && props.animations) {
    return (
      <SelectedClip
        clip={selectedClip}
        model={model}
        animations={props.animations}
        projectId={props.projectId}
        onRename={props.detailActions?.onRename}
      />
    );
  }
  if (selected === undefined) {
    return null;
  }
  return (
    <LibraryInspector
      item={selected}
      tagOptions={saved?.tagOptions}
      catalog={props.catalog}
      projectId={props.projectId}
      actions={props.detailActions}
      revisions={model.revisions
        .filter(({ entry }) =>
          selected.kind === "revision"
            ? entry.approvedRevision.assetId ===
              selected.entry.approvedRevision.assetId
            : entry.sourceId === selected.candidate.sourceId
        )
        .toSorted(
          (first, second) => (second.ordinal ?? 1) - (first.ordinal ?? 1)
        )}
      handlers={{
        onOpen: () => {
          model.openCard(selected);
        },
        onRecord: () => {
          model.openCard(selected, "record");
        },
        onRevision: (item) => {
          open(item);
        },
        onEdit: (item = selected) => {
          props.onEdit(editorSelection(item));
        },
        renderApproval: props.renderCandidateApproval,
        renderPrevious: (): ReactNode =>
          selected.kind === "revision" &&
          props.renderRevision?.(
            selected.entry,
            () => {
              props.onEdit(editorSelection(selected));
            },
            viewActiveRevision(selected, records, library)
          ),
        removal,
        removable: removableResults(selected, model.allCandidates),
        results: resultsOf(selected, model.heads, model.allCandidates),
        onSelect: (item) => {
          update(candidateSelection(item));
          focusCard(item.candidate.resultId);
        },
        onOpenWork: props.onOpenWork,
        onReveal: showFolder ? reveal.mutate : undefined,
        approved: model.approvedIds.has(selected.candidate.resultId),
      }}
      onInteract={() => {
        update({
          selectedId: selected.candidate.resultId,
          pinned: selected,
          filter,
        });
      }}
    />
  );
}

/** After Enter in the search, a second Enter opens the selected result and
 * the arrow keys move between the others. */
function useResultFocus({
  state,
  text,
  selected,
  selectedClip,
  gallery: { isPlaceholderData },
  ready,
  update,
}: LibraryView) {
  const waiting =
    state.focusResults === true &&
    ready &&
    !isPlaceholderData &&
    text === state.search.trim();
  const resultId = selected?.candidate.resultId;
  const clip = selectedClip !== undefined;
  useEffect(() => {
    if (!waiting) {
      return;
    }
    update({ focusResults: false });
    if (clip) {
      document
        .querySelector<HTMLElement>('.library-clip[aria-pressed="true"]')
        ?.focus();
    } else if (resultId !== undefined) {
      focusCard(resultId);
    }
  }, [waiting, clip, resultId, update]);
}

export function LibraryBrowser(browserProps: LibraryBrowserProps) {
  // __variant seam: without `#__variant=` this returns the model unchanged.
  const { model, variant } = useInspectorVariant(
    useLibraryBrowser(browserProps)
  );
  useResultFocus(model);
  const props = {
    ...browserProps,
    detailActions: withNextSelection(browserProps.detailActions, model),
  };
  const { showFolder, reveal, exportInspection } = props;
  const {
    selected,
    opened,
    filter,
    filters,
    ready,
    inspecting,
    browsing,
    assetScope,
    update,
    saved,
    state,
  } = model;
  const { layout, tag } = state;
  const openSetId = openReferenceSetId(filter);
  const showsSelection =
    !inspecting &&
    openSetId === undefined &&
    (selected !== undefined || model.selectedClip !== undefined);
  const show = (next: string | undefined) => {
    update({ filter: next, selectedId: undefined, shelf: undefined });
  };
  useReturnFocus(ready, selected?.candidate.resultId, props);
  const removal = useCandidateRemoval(
    props.assets,
    props.catalog,
    props.projectId,
    (resultId) => {
      update({ selectedId: resultId });
    }
  );
  return (
    <>
      <section
        hidden={opened !== undefined}
        className="library-workbench"
        aria-label="Library"
        data-layout={layout}
        data-zoom={state.zoom}
        data-inspector={variant?.column ?? showsSelection}
        data-variant={variant?.id}
        data-ready={ready}
      >
        <LibrarySidebar
          filters={filters}
          filter={filter}
          tags={(saved?.tagOptions ?? []).map((name) => ({
            name,
            count: (saved?.approved ?? []).filter(
              (entry) =>
                saved?.assetTags?.[entry.approvedRevision.assetId]?.some(
                  (assetTag) => assetTag.toLowerCase() === name.toLowerCase()
                ) === true
            ).length,
          }))}
          tag={assetScope ? tag : undefined}
          onTag={(name) => {
            update({
              filter: "all",
              tag: tag === name ? undefined : name,
              shelf: undefined,
              selectedId: undefined,
            });
          }}
          inspecting={inspecting}
          canInspect={exportInspection !== undefined}
          loading={browsing && !ready}
          onSelect={show}
          referenceSets={
            <SetsSidebar props={props} openId={openSetId} onShow={show} />
          }
          libraryCollections={props.libraryCollections}
          showFolder={showFolder}
          reveal={reveal}
        />
        <LibraryMain model={model} props={props} openSetId={openSetId} />
        {variant?.empty}
        {(variant?.wrap ?? ((node: ReactNode): ReactNode => node))(
          showsSelection && (
            <LibrarySelection model={model} props={props} removal={removal} />
          )
        )}
      </section>
      {variant?.picker}
      {opened && (
        <OpenedResult
          key={opened.candidate.resultId}
          opened={opened}
          model={model}
          props={props}
        />
      )}
    </>
  );
}
