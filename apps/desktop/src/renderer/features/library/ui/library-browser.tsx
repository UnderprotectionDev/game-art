import { galleryErrors } from "@gameartcraft/contracts";
import type {
  Candidate,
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
  ArchiveIcon,
  ArrowLeftIcon,
  ArrowUpRightIcon,
  FolderIcon,
  FileSearchIcon,
  DownloadIcon,
  HistoryIcon,
  ListIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { useInspectorVariant } from "#ux-audit";

import { fileManager } from "../../../file-manager";
import {
  activeRevisionOf,
  awaitsTargetSize,
} from "../../candidates/ui/import-session";
import type {
  EditorSelection,
  PngImportProps,
  RevisionEntry,
  SessionImport,
} from "../../candidates/ui/import-session";
import { CandidateDetail } from "../../candidates/ui/imported-candidate-detail";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { jobListOptions } from "../../jobs/ui/job-queries";
import { candidateName } from "../../jobs/ui/job-view-model";
import { assetDisplayName } from "./asset-name";
import { DamagedRecordsNotice } from "./damaged-records-notice";
import { GalleryShelf, shelfSections } from "./gallery-shelf";
import type { GalleryGroup } from "./gallery-shelf";
import { LibraryDetail } from "./library-detail";
import type { LibraryDetailActions } from "./library-detail";
import { LibraryInspector } from "./library-inspector";
import { LibraryMenu } from "./library-menu";
import { LibrarySortSelect, sortedItems } from "./library-sort";
import { closeLibraryDetail } from "./library-state";
import type {
  LibraryItem,
  LibraryShelfKey,
  LibraryState,
  LibraryStore,
} from "./library-state";
import { SavedCandidateDetail } from "./saved-candidate-detail";

function revisionItems(
  records: RevisionEntry[],
  assetTags: Gallery["assetTags"]
) {
  // Active first, then newest to oldest. Number each Asset before sorting or filtering.
  const remaining = new Map<string, number>();
  for (const {
    approvedRevision: { assetId },
  } of records) {
    remaining.set(assetId, (remaining.get(assetId) ?? 0) + 1);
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
      ordinal,
    };
  });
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
> & {
  library: LibraryStore;
  sessionImports: ReadonlyMap<string, SessionImport>;
  damagedRecords?: readonly DamagedRecord[];
  pending: boolean;
  chooser: { isPending: boolean; isError: boolean; mutate: () => void };
  reveal: { isPending: boolean; isError: boolean; mutate: () => void };
  onEdit: (editor: EditorSelection) => void;
  onGenerate?: () => void;
  onJobs?: () => void;
  detailActions?: LibraryDetailActions;
  /** Their names find the Asset in a search. */
  animations?: readonly LibraryAnimation[];
};
type InspectorProps = Pick<
  LibraryBrowserProps,
  | "assets"
  | "catalog"
  | "projectId"
  | "approvedCandidateIds"
  | "renderRevision"
  | "renderCandidateApproval"
  | "sessionImports"
  | "onEdit"
> & {
  onViewActive?: () => void;
};

function editorSelection(
  selected: LibraryItem,
  sessionImports: InspectorProps["sessionImports"]
): EditorSelection {
  const savedCandidate = selected.kind === "saved" ? selected.saved : undefined;
  const targetSize =
    savedCandidate?.targetSize ??
    (savedCandidate?.artType === "hd"
      ? { width: selected.candidate.width, height: selected.candidate.height }
      : undefined);
  return {
    candidate: selected.candidate,
    name: selected.name,
    revisionId:
      selected.kind === "revision"
        ? selected.entry.approvedRevision.revisionId
        : undefined,
    savedCandidate,
    settings: targetSize
      ? { artType: savedCandidate?.artType ?? "pixelArt", targetSize }
      : sessionImports.get(selected.candidate.resultId)?.settings,
  };
}

function LibrarySelection({
  selected,
  assets,
  catalog,
  projectId,
  approvedCandidateIds,
  renderRevision,
  renderCandidateApproval,
  sessionImports,
  onEdit,
  onViewActive,
}: InspectorProps & { selected: LibraryItem }): ReactNode {
  if (selected.kind === "revision") {
    return renderRevision?.(
      selected.entry,
      () => {
        onEdit({
          candidate: selected.candidate,
          name: selected.name,
          revisionId: selected.entry.approvedRevision.revisionId,
        });
      },
      onViewActive
    );
  }
  const saved = selected.kind === "saved" ? selected.saved : undefined;
  const imported = sessionImports.get(selected.candidate.resultId);
  const editor = editorSelection(selected, sessionImports);
  const renderApproval = (png: string): ReactNode =>
    awaitsTargetSize(selected.candidate, editor.settings) ? (
      <p>
        Apply the selected Target Size before approving the prepared Candidate.
      </p>
    ) : (
      renderCandidateApproval?.(selected.candidate, png)
    );
  return (
    <>
      {saved ? (
        <SavedCandidateDetail
          catalog={catalog}
          projectId={projectId}
          candidate={saved}
          approved={
            approvedCandidateIds?.has(selected.candidate.resultId) ?? false
          }
          renderApproval={
            saved.sourceOnly === true ? undefined : renderApproval
          }
        />
      ) : (
        <CandidateDetail
          assets={assets}
          projectId={projectId}
          candidate={selected.candidate}
          externalFile={imported?.file}
          approved={
            approvedCandidateIds?.has(selected.candidate.resultId) ?? false
          }
          renderApproval={renderApproval}
        />
      )}
      <Button
        className="w-full"
        variant="secondary"
        onClick={() => {
          onEdit(editor);
        }}
      >
        Edit locally
      </Button>
    </>
  );
}

function AllAssetsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  );
}

function CandidatesIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect
        x="13"
        y="3"
        width="8"
        height="8"
        rx="1.5"
        strokeDasharray="2.5 2"
      />
      <rect
        x="3"
        y="13"
        width="8"
        height="8"
        rx="1.5"
        strokeDasharray="2.5 2"
      />
      <rect
        x="13"
        y="13"
        width="8"
        height="8"
        rx="1.5"
        strokeDasharray="2.5 2"
      />
    </svg>
  );
}

const filterIcons: Record<string, ReactNode> = {
  all: <AllAssetsIcon />,
  candidates: <CandidatesIcon />,
  imported: <DownloadIcon />,
  "set-aside": <ArchiveIcon />,
  previous: <HistoryIcon />,
};

function usesAssetFilter(filter: string) {
  return filter === "all" || filter === "previous";
}

/** Results that are not Assets always show as cards. */
function showsCards(filter: string) {
  return !usesAssetFilter(filter);
}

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
  showFolder,
  reveal,
}: Pick<LibraryBrowserProps, "showFolder" | "reveal"> & {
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
        <p className="library-sidebar-label">Library</p>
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
            {filterIcons[option.id]}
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
            <FileSearchIcon />
            <span>Inspect PNG</span>
          </Button>
        )}
      </nav>
      {tags.length > 0 && (
        <nav className="library-sidebar-group" aria-label="Shelves">
          <p className="library-sidebar-label">Shelves</p>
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
  layout: LibraryState["layout"],
  zoom: LibraryState["zoom"],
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
  if (total === 0 || showsCards(filter)) {
    return scope;
  }
  return layout === "list"
    ? `${scope} · List`
    : `${scope} · ${zoom === "fit" ? "fit" : `${zoom}×`} previews`;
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
  // The layout switch stays off where every result is a card.
  const layoutLocked = !enabled || showsCards(filter);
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
                layout,
                zoom,
                matches,
                rebuilding
              )}
        </p>
      </div>
      {!inspecting && (
        <>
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
          <LibrarySortSelect
            sort={sort}
            disabled={!enabled}
            onChange={(next) => {
              update({ sort: next });
            }}
          />
          <ToggleGroup
            disabled={layoutLocked}
            aria-label="Library layout"
            value={[showsCards(filter) ? "shelves" : layout]}
            onValueChange={(value) => {
              if (value[0] === "shelves" || value[0] === "list") {
                update({ layout: value[0] });
              }
            }}
          >
            <ToggleGroupItem value="shelves" disabled={layoutLocked}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 20h18M3 12h18M6 12V6M10 12V8M15 20v-5M19 20v-3" />
              </svg>
              Shelves
            </ToggleGroupItem>
            <ToggleGroupItem value="list" disabled={layoutLocked}>
              <ListIcon />
              List
            </ToggleGroupItem>
          </ToggleGroup>
        </>
      )}
      <Button
        size="compact"
        variant="secondary"
        disabled={pending || !enabled}
        focusableWhenDisabled={pending}
        onClick={() => {
          chooser.mutate();
        }}
      >
        <UploadIcon />
        Import PNG
      </Button>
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

function isAside(item: LibraryItem) {
  return item.kind !== "revision" && item.aside === true;
}

function galleryItems(
  saved: Gallery | undefined,
  sessionImports: ReadonlyMap<string, SessionImport>,
  jobNames: ReadonlyMap<string, string>,
  approvedCandidateIds: ReadonlySet<string> | undefined,
  setAside: ReadonlySet<string> | undefined
) {
  const imported = (candidate: Candidate): LibraryItem => ({
    kind: "import",
    candidate,
    approved: approvedCandidateIds?.has(candidate.resultId),
    name:
      sessionImports.get(candidate.resultId)?.name ??
      `Imported PNG ${candidate.resultId.slice(0, 8)}`,
  });
  const importsItems = (saved?.imports ?? []).map(imported);
  const candidates = (saved?.candidates ?? []).map((item): LibraryItem => {
    const review = {
      reviewable: true,
      aside: setAside?.has(item.result.resultId) ?? false,
    };
    if (item.origin === "import") {
      return { ...imported(item.result), ...review };
    }
    const origin = item.origin === "ai" ? "AI" : "Local";
    return {
      ...review,
      kind: "saved",
      saved: item,
      candidate: item.result,
      name:
        jobNames.get(item.result.sourceId) ??
        `${origin} Candidate ${item.result.resultId.slice(0, 8)}`,
    };
  });
  return {
    importsItems,
    candidates: candidates.filter((item) => !isAside(item)),
    aside: candidates.filter(isAside),
  };
}

/** The catalog knows the full IDs, not the short codes the tiles show. */
function shownCode(item: LibraryItem) {
  return item.kind === "revision"
    ? shortId("A", item.entry.approvedRevision.assetId)
    : shortId("C", item.candidate.resultId);
}

/** An approved animation and the Revision it was drawn from. */
export interface LibraryAnimation {
  name: string;
  revisionId: string;
}

/** Assets with an approved animation whose name holds the searched text. The
 * catalog doesn't know the animations. */
function animatedAssets(
  animations: readonly LibraryAnimation[],
  records: readonly RevisionEntry[],
  search: string
) {
  const text = search.trim().toLowerCase();
  const drawnFrom = new Set(
    animations
      .filter(({ name }) => text !== "" && name.toLowerCase().includes(text))
      .map(({ revisionId }) => revisionId)
  );
  return new Set(
    records.flatMap(({ approvedRevision: { revisionId, assetId } }) =>
      drawnFrom.has(revisionId) ? [assetId] : []
    )
  );
}

function filterGalleryGroups(
  groups: GalleryGroup[],
  filter: string,
  { search, tag }: Pick<LibraryState, "search" | "tag">,
  animated: ReadonlySet<string>,
  matchedResults?: string[]
) {
  const matches = matchedResults && new Set(matchedResults);
  const text = search.trim().toLowerCase();
  // The catalog knows neither import file names nor job titles.
  const matchesName = (item: LibraryItem) =>
    text.length > 0 &&
    item.kind !== "revision" &&
    item.name.toLowerCase().includes(text);
  const matchesAnimation = (item: LibraryItem) =>
    item.kind === "revision" &&
    animated.has(item.entry.approvedRevision.assetId) &&
    (tag === undefined || item.tags?.includes(tag) === true);
  return groups
    .filter((group) =>
      filter === "all" ? group.id === "approved" : filter === group.id
    )
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !matches ||
          matches.has(item.candidate.resultId) ||
          matchesName(item) ||
          matchesAnimation(item) ||
          shownCode(item).toLowerCase() === text
      ),
    }))
    .filter((group) => group.items.length > 0);
}

function galleryView(
  saved: Gallery | undefined,
  sessionImports: ReadonlyMap<string, SessionImport>,
  {
    filter: chosenFilter,
    selectedId,
    pinned,
    search,
    tag,
    sort,
  }: Pick<
    LibraryState,
    "filter" | "selectedId" | "pinned" | "search" | "tag" | "sort"
  >,
  approvedCandidateIds: ReadonlySet<string> | undefined,
  setAside: ReadonlySet<string> | undefined,
  jobNames: ReadonlyMap<string, string>,
  animations: readonly LibraryAnimation[] = []
) {
  const active = saved?.approved ?? [];
  const previous = saved?.previous ?? [];
  const records = [...active, ...previous];
  const revisions = revisionItems(records, saved?.assetTags);
  const { importsItems, candidates, aside } = galleryItems(
    saved,
    sessionImports,
    jobNames,
    approvedCandidateIds,
    setAside
  );
  const groups = [
    {
      id: "approved",
      name: "Approved assets",
      items: revisions.slice(0, active.length),
    },
    { id: "candidates", name: "Candidates", items: candidates },
    { id: "set-aside", name: "Set aside", items: aside },
    { id: "imported", name: "Imported PNGs", items: importsItems },
    {
      id: "previous",
      name: "Previous revisions",
      items: revisions.slice(active.length),
    },
  ].map((group) => ({ ...group, items: sortedItems(group.items, sort) }));
  const firstFilter =
    active.length === 0 && candidates.length > 0 ? "candidates" : "all";
  // The Set aside view goes away with its last result.
  const filter =
    chosenFilter === "set-aside" && aside.length === 0
      ? "candidates"
      : (chosenFilter ?? firstFilter);
  const visibleGroups = filterGalleryGroups(
    groups,
    filter,
    { search, tag },
    animatedAssets(animations, records, search),
    saved?.matchedResults
  );
  const visible = visibleGroups.flatMap((group) => group.items);
  const justApproved = [...importsItems, ...(pinned ? [pinned] : [])].find(
    (item) =>
      item.candidate.resultId === selectedId &&
      approvedCandidateIds?.has(item.candidate.resultId) === true
  );
  const picked =
    visible.find((item) => item.candidate.resultId === selectedId) ??
    justApproved ??
    // Reopening Library keeps the original import available as the starting
    // point for its existing editor tools and saved preparations.
    visible.find((item) => item.kind === "import");
  const selected = picked ?? visible.at(0);
  const filters = [
    { id: "all", name: "All assets", count: active.length },
    ...groups
      .filter(
        (group) =>
          group.id !== "approved" &&
          (group.id !== "set-aside" || aside.length > 0)
      )
      .map((group) => ({
        id: group.id,
        name: group.name,
        count: group.items.length,
      })),
  ];
  return {
    active,
    candidates,
    records,
    revisions,
    filter,
    visibleGroups,
    picked: picked !== undefined,
    selected,
    filters,
    items: groups.flatMap((group) => group.items),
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

function LibraryEmpty({
  filtered = false,
  loading = false,
  search = "",
  tag,
  noun = "Assets",
  onClear,
  onClearSearch,
  onImport,
  onGenerate,
}: {
  filtered?: boolean;
  loading?: boolean;
  search?: string;
  tag?: string;
  noun?: string;
  onClear?: () => void;
  onClearSearch?: () => void;
  onImport?: () => void;
  onGenerate?: () => void;
}) {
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
          {noun === "Candidates"
            ? "Search name or ID"
            : "Search name, tag or ID"}{" "}
          · Esc clears the field.
        </small>
      </div>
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
        <Button size="compact" onClick={onImport}>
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

function useLibraryBrowser({
  jobs,
  catalog,
  projectId,
  active: browsing = true,
  library,
  sessionImports,
  approvedCandidateIds,
  exportInspection,
  detailActions,
  animations,
}: LibraryBrowserProps) {
  const state = useSelector(library, (current) => current);
  const update = (next: Partial<LibraryState>) => {
    library.setState((current) => ({ ...current, ...next }));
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
  const jobNames = useMemo(() => jobResultNames(journal.data), [journal.data]);
  const view = galleryView(
    saved,
    sessionImports,
    { ...state, search: text },
    approvedCandidateIds,
    detailActions?.setAside,
    jobNames,
    animations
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
      key.groupId === state.shelf?.groupId && key.tag === state.shelf.tag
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

function GalleryResults({
  model,
  catalog,
  projectId,
  actions,
  onEdit,
  onClear,
  onImport,
  onGenerate,
  onJobs,
}: {
  model: LibraryView;
  actions?: LibraryDetailActions;
  onEdit: (item: LibraryItem) => void;
} & Pick<
  LibraryBrowserProps,
  "catalog" | "projectId" | "onGenerate" | "onJobs"
> & {
    onClear: () => void;
    onImport: () => void;
  }) {
  const { filter, visibleGroups, filtered, selected, openCard, update } = model;
  const { layout, zoom } = model.state;
  if (visibleGroups.length === 0) {
    return (
      <LibraryEmpty
        filtered={filtered}
        search={model.text}
        tag={usesAssetFilter(filter) ? model.state.tag : undefined}
        noun={showsCards(filter) ? "Candidates" : "Assets"}
        onClear={onClear}
        onClearSearch={() => {
          update({ search: "", shelf: undefined });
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
            selectedId={selected?.candidate.resultId}
            layout={layout}
            zoom={zoom}
            sections={
              model.shelf
                ? [model.shelf]
                : model.shelves.filter(({ key }) => key.groupId === group.id)
            }
            showAll={model.shelf !== undefined}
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
      {filter === "candidates" && onJobs && (
        <div className="library-jobs-note">
          <h2>Failed slots stay in Jobs</h2>
          <p>Candidates are saved results, not pending or failed job slots.</p>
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
    chooser.mutate();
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
                count: model.visibleGroups.reduce(
                  (total, group) => total + group.items.length,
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
          projectId={projectId}
          actions={props.detailActions}
          onEdit={(item) => {
            props.onEdit(editorSelection(item, props.sessionImports));
          }}
          onClear={handleClear}
          onImport={handleImport}
          onGenerate={onGenerate}
          onJobs={onJobs}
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
    sessionImports,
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
      renderSelection={() => <LibrarySelection {...props} selected={opened} />}
      onEdit={(initialTool) => {
        onEdit({ ...editorSelection(opened, sessionImports), initialTool });
      }}
      renderApproval={renderCandidateApproval}
      imported={sessionImports.get(opened.candidate.resultId)}
      approved={approvedCandidateIds?.has(opened.candidate.resultId) ?? false}
      onShowFolder={showFolder ? reveal.mutate : undefined}
    />
  );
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

export function LibraryBrowser(browserProps: LibraryBrowserProps) {
  // __variant seam: without `#__variant=` this returns the model unchanged.
  const { model, variant } = useInspectorVariant(
    useLibraryBrowser(browserProps)
  );
  const props = {
    ...browserProps,
    detailActions: withNextSelection(browserProps.detailActions, model),
  };
  const { showFolder, reveal, exportInspection, library } = props;
  const {
    selected,
    opened,
    records,
    filter,
    filters,
    ready,
    inspecting,
    browsing,
    assetScope,
    update,
    open,
    openCard,
    saved,
    state,
  } = model;
  const { layout, tag } = state;
  return (
    <>
      <section
        hidden={opened !== undefined}
        className="library-workbench"
        aria-label="Library"
        data-layout={layout}
        data-zoom={state.zoom}
        data-inspector={
          variant?.column ?? (selected !== undefined && !inspecting)
        }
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
          onSelect={(next) => {
            update({ filter: next, selectedId: undefined, shelf: undefined });
          }}
          showFolder={showFolder}
          reveal={reveal}
        />
        <GalleryContents model={model} props={props} />
        {variant?.empty}
        {(variant?.wrap ?? ((node: ReactNode): ReactNode => node))(
          !inspecting && selected !== undefined && (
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
                  (first, second) =>
                    (second.ordinal ?? 1) - (first.ordinal ?? 1)
                )}
              handlers={{
                onOpen: () => {
                  openCard(selected);
                },
                onRecord: () => {
                  openCard(selected, "record");
                },
                onRevision: (item) => {
                  open(item);
                },
                onEdit: () => {
                  props.onEdit(editorSelection(selected, props.sessionImports));
                },
                renderApproval: props.renderCandidateApproval,
                renderPrevious: () => (
                  <LibrarySelection
                    {...props}
                    selected={selected}
                    onViewActive={viewActiveRevision(
                      selected,
                      records,
                      library
                    )}
                  />
                ),
                onReveal: showFolder ? reveal.mutate : undefined,
                approved:
                  props.approvedCandidateIds?.has(
                    selected.candidate.resultId
                  ) ?? false,
                awaitingTarget: awaitsTargetSize(
                  selected.candidate,
                  editorSelection(selected, props.sessionImports).settings
                ),
              }}
              onInteract={() => {
                update({
                  selectedId: selected.candidate.resultId,
                  pinned: selected,
                  filter,
                });
              }}
            />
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
