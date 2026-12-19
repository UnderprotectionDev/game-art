import { galleryErrors } from "@gameartcraft/contracts";
import type {
  Candidate,
  DamagedRecord,
  Gallery,
  GalleryListInput,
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
  ArrowUpRightIcon,
  FolderIcon,
  FileSearchIcon,
  DownloadIcon,
  HistoryIcon,
  ListIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { useInspectorVariant } from "#ux-audit";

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
import { assetDisplayName } from "./asset-name";
import { DamagedRecordsNotice } from "./damaged-records-notice";
import { GalleryShelf } from "./gallery-shelf";
import type { GalleryGroup } from "./gallery-shelf";
import { LibraryDetail } from "./library-detail";
import type { LibraryDetailActions } from "./library-detail";
import { LibraryFilters } from "./library-filters";
import { LibraryInspector } from "./library-inspector";
import type { LibraryItem, LibraryState, LibraryStore } from "./library-state";
import { SavedCandidateDetail } from "./saved-candidate-detail";

function revisionOrdinal(records: RevisionEntry[], entry: RevisionEntry) {
  const siblings = records.filter(
    (record) =>
      record.approvedRevision.assetId === entry.approvedRevision.assetId
  );
  return (
    siblings.length -
    siblings.findIndex(
      (record) =>
        record.approvedRevision.revisionId === entry.approvedRevision.revisionId
    )
  );
}

function revisionItem(
  entry: RevisionEntry,
  assetTags: Gallery["assetTags"],
  records: RevisionEntry[]
): Extract<LibraryItem, { kind: "revision" }> {
  return {
    kind: "revision",
    entry,
    candidate: entry.revisionResult,
    name: assetDisplayName(entry),
    tags: assetTags?.[entry.approvedRevision.assetId],
    ordinal: revisionOrdinal(records, entry),
  };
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
  previous: <HistoryIcon />,
};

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
            disabled={reveal.isPending}
            onClick={() => {
              reveal.mutate();
            }}
          >
            <FolderIcon />
            Show project in Finder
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

function toolbarSummary(
  ready: boolean,
  filter: string,
  approved: number,
  pending: number,
  layout: LibraryState["layout"],
  zoom: LibraryState["zoom"],
  matches?: { count: number; filters: number },
  rebuilding = false
) {
  if (!ready) {
    return rebuilding ? "Rebuilding local catalog" : "Opening saved catalog…";
  }
  if (filter === "candidates") {
    return `${pending} awaiting review`;
  }
  if (matches !== undefined) {
    const filters =
      matches.filters === 0
        ? ""
        : ` · ${matches.filters} filter${matches.filters === 1 ? "" : "s"}`;
    return matches.count === 0
      ? `0 of ${approved} approved`
      : `${matches.count} approved${filters}`;
  }
  if (approved === 0) {
    return "0 approved";
  }
  if (layout === "list") {
    return `${approved} approved · List`;
  }
  return `${approved} approved · ${zoom === "fit" ? "fit" : `${zoom}×`} previews`;
}

function LibraryToolbar({
  heading,
  approvedCount,
  candidateCount,
  searchFilters,
  layout,
  zoom,
  update,
  pending,
  chooser,
  enabled,
  filter,
  matches,
  rebuilding,
  inspecting = false,
}: Pick<LibraryState, "layout" | "zoom"> &
  Pick<LibraryBrowserProps, "pending" | "chooser"> & {
    heading?: string;
    /** Inspect PNG has no gallery to search, zoom or lay out. */
    inspecting?: boolean;
    /** Set while a search or tag narrows the approved Assets. */
    matches?: { count: number; filters: number };
    rebuilding: boolean;
    approvedCount: number;
    candidateCount: number;
    searchFilters: ReactNode;
    enabled: boolean;
    filter: string;
    update: (state: Partial<LibraryState>) => void;
  }) {
  // Candidates always show as cards, so their layout switch stays off.
  const layoutLocked = !enabled || filter === "candidates";
  return (
    <header className="library-toolbar">
      <div className="min-w-0">
        <h1>{heading}</h1>
        <p className="text-caption text-workbench-muted-text">
          {inspecting
            ? "Exported PNGs · actual size, read-only"
            : toolbarSummary(
                enabled,
                filter,
                approvedCount,
                candidateCount,
                layout,
                zoom,
                matches,
                rebuilding
              )}
        </p>
      </div>
      {!inspecting && (
        <>
          {searchFilters}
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
          <ToggleGroup
            disabled={layoutLocked}
            aria-label="Library layout"
            value={[filter === "candidates" ? "shelves" : layout]}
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

function galleryItems(
  saved: Gallery | undefined,
  sessionImports: ReadonlyMap<string, SessionImport>
) {
  const imported = (candidate: Candidate): LibraryItem => ({
    kind: "import",
    candidate,
    name:
      sessionImports.get(candidate.resultId)?.name ??
      `Imported PNG ${candidate.resultId.slice(0, 8)}`,
  });
  const importsItems = (saved?.imports ?? []).map(imported);
  const candidates = (saved?.candidates ?? []).map((item): LibraryItem => {
    if (item.origin === "import") {
      return imported(item.result);
    }
    const origin = item.origin === "ai" ? "AI" : "Local";
    return {
      kind: "saved",
      saved: item,
      candidate: item.result,
      name: `${origin} Candidate ${item.result.resultId.slice(0, 8)}`,
    };
  });
  return { importsItems, candidates };
}

function filterGalleryGroups(
  groups: GalleryGroup[],
  filter: string,
  search: string,
  matchedResults?: string[]
) {
  const matches = matchedResults && new Set(matchedResults);
  const text = search.trim().toLowerCase();
  // Import file names live only in this session, so the catalog cannot match them.
  const matchesName = (item: LibraryItem) =>
    text.length > 0 &&
    item.kind === "import" &&
    item.name.toLowerCase().includes(text);
  return groups
    .filter((group) =>
      filter === "all" ? group.id === "approved" : filter === group.id
    )
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !matches || matches.has(item.candidate.resultId) || matchesName(item)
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
  }: Pick<LibraryState, "filter" | "selectedId" | "pinned" | "search">,
  approvedCandidateIds?: ReadonlySet<string>
) {
  const active = saved?.approved ?? [];
  const previous = saved?.previous ?? [];
  const records = [...active, ...previous];
  const { importsItems, candidates } = galleryItems(saved, sessionImports);
  const groups = [
    {
      id: "approved",
      name: "Approved assets",
      items: active.map((entry) =>
        revisionItem(entry, saved?.assetTags, records)
      ),
    },
    { id: "candidates", name: "Candidates", items: candidates },
    { id: "imported", name: "Imported PNGs", items: importsItems },
    {
      id: "previous",
      name: "Previous revisions",
      items: previous.map((entry) =>
        revisionItem(entry, saved?.assetTags, records)
      ),
    },
  ];
  const filter =
    chosenFilter ??
    (active.length === 0 && candidates.length > 0 ? "candidates" : "all");
  const visibleGroups = filterGalleryGroups(
    groups,
    filter,
    search,
    saved?.matchedResults
  );
  const visible = visibleGroups.flatMap((group) => group.items);
  const justApproved = [...importsItems, ...(pinned ? [pinned] : [])].find(
    (item) =>
      item.candidate.resultId === selectedId &&
      approvedCandidateIds?.has(item.candidate.resultId) === true
  );
  const selected =
    visible.find((item) => item.candidate.resultId === selectedId) ??
    justApproved ??
    // Reopening Library keeps the original import available as the starting
    // point for its existing editor tools and saved preparations.
    visible.find((item) => item.kind === "import") ??
    visible.at(0);
  const filters = [
    { id: "all", name: "All assets", count: active.length },
    ...groups
      .filter((group) => group.id !== "approved")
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
    filter,
    visibleGroups,
    selected,
    filters,
    items: groups.flatMap((group) => group.items),
  };
}

function usesAssetFilter(filter: string) {
  return filter === "all" || filter === "previous";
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
  const ready = gallery.isFetchedAfterMount || gallery.isPlaceholderData;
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
        <small>Search name or tag · Esc clears the field.</small>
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
  catalog,
  projectId,
  active: browsing = true,
  library,
  sessionImports,
  approvedCandidateIds,
  exportInspection,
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
  const view = galleryView(
    saved,
    sessionImports,
    { ...state, search: text },
    approvedCandidateIds
  );
  const { detail, pinned, tag } = state;
  const inspecting =
    view.filter === "inspect" && exportInspection !== undefined;
  const assetScope = usesAssetFilter(view.filter);
  const opened =
    view.items.find((item) => item.candidate.resultId === detail?.resultId) ??
    (pinned?.candidate.resultId === detail?.resultId ? pinned : undefined);
  const filtered = text.length > 0 || (assetScope && tag !== undefined);
  const open = (item: LibraryItem, tab?: "record") => {
    update({
      detail: { resultId: item.candidate.resultId, tab },
      pinned: item,
    });
  };
  return {
    ...view,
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
  onClear,
  onImport,
  onGenerate,
  onJobs,
}: {
  model: LibraryView;
} & Pick<
  LibraryBrowserProps,
  "catalog" | "projectId" | "onGenerate" | "onJobs"
> & {
    onClear: () => void;
    onImport: () => void;
  }) {
  const { filter, visibleGroups, filtered, selected, open, update } = model;
  const { layout, zoom } = model.state;
  if (visibleGroups.length === 0) {
    return (
      <LibraryEmpty
        filtered={filtered}
        search={model.text}
        tag={usesAssetFilter(filter) ? model.state.tag : undefined}
        noun={filter === "candidates" ? "Candidates" : "Assets"}
        onClear={onClear}
        onClearSearch={() => {
          update({ search: "" });
        }}
        onImport={onImport}
        onGenerate={onGenerate}
      />
    );
  }
  return (
    <>
      {/* Shown by CSS only once the inspector column collapses. */}
      {layout === "shelves" && selected !== undefined && (
        <div className="library-narrow-note library-narrow-open">
          <p>
            <strong>Inspector collapsed at narrow width.</strong> Open the
            selected {selected.kind === "revision" ? "Asset" : "Candidate"} to
            inspect it.
          </p>
          <Button
            size="compact"
            variant="secondary"
            onClick={() => {
              open(selected);
            }}
          >
            Open selected <ArrowUpRightIcon />
          </Button>
        </div>
      )}
      {visibleGroups.map((group) => (
        <GalleryShelf
          key={group.id}
          group={group}
          catalog={catalog}
          projectId={projectId}
          selectedId={selected?.candidate.resultId}
          layout={layout}
          zoom={zoom}
          organizeByTag={filter === "all" && !filtered}
          tag={model.assetScope ? model.state.tag : undefined}
          onTag={(name) => {
            update({ filter: "all", tag: name, selectedId: undefined });
          }}
          onOpen={(item) => {
            open(item);
          }}
          onSelect={(resultId) => {
            update({ selectedId: resultId });
          }}
        />
      ))}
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
  const { inspecting, filtered, filter, active, candidates } = model;
  if (
    !filtered ||
    inspecting ||
    (model.visibleGroups.length === 0 && visibleTag === undefined)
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
      {model.visibleGroups.length > 0 && (
        <Button
          size="compact"
          variant="secondary"
          className="library-clear-filters"
          onClick={onClear}
        >
          Clear filters
        </Button>
      )}
      {model.visibleGroups.length > 0 && (
        <small>
          {model.visibleGroups.reduce(
            (total, group) => total + group.items.length,
            0
          )}{" "}
          of{" "}
          {filter === "candidates"
            ? `${candidates.length} Candidates`
            : `${active.length} approved`}{" "}
          · Double-click to open
        </small>
      )}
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
      ? jobs.list.queryOptions({
          input: { projectId },
          retry: false,
          networkMode: "always",
        })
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
    active,
    candidates,
    filters,
    saved,
    gallery,
    update,
  } = model;
  const { search, tag, layout, zoom } = model.state;
  const visibleTag = assetScope ? tag : undefined;
  const handleClear = () => {
    update({ search: "", tag: undefined });
  };
  const handleClearTag = () => {
    update({ tag: undefined });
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
        heading={galleryHeading(
          ready,
          filtered,
          inspecting,
          filters.find((option) => option.id === filter)?.name
        )}
        approvedCount={active.length}
        candidateCount={candidates.length}
        searchFilters={
          <LibraryFilters
            assetScope={assetScope}
            enabled={browsing && !inspecting && ready}
            search={search}
            onSearch={(next) => {
              update({ search: next });
            }}
          />
        }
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
  const { open, selected, records, items, saved, state, update } = model;
  const revision =
    opened.kind === "revision" ? opened.entry.approvedRevision : undefined;
  const revisions = records
    .filter((entry) => entry.approvedRevision.assetId === revision?.assetId)
    .map((entry) => revisionItem(entry, saved?.assetTags, records));
  return (
    <LibraryDetail
      item={opened}
      catalog={catalog}
      projectId={projectId}
      initialTab={state.detail?.tab}
      actions={detailActions}
      revisions={revisions}
      onBack={() => {
        update({ detail: undefined });
        requestAnimationFrame(() => {
          const row = document.querySelector<HTMLButtonElement>(
            `#library-result-${selected?.candidate.resultId ?? ""}`
          );
          row?.focus({ preventScroll: true });
          row?.scrollIntoView({ block: "nearest", inline: "nearest" });
        });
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

export function LibraryBrowser(props: LibraryBrowserProps) {
  const { showFolder, reveal, exportInspection, library } = props;
  // __variant seam: without `#__variant=` this returns the model unchanged.
  const { model, variant } = useInspectorVariant(useLibraryBrowser(props));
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
              selectedId: undefined,
            });
          }}
          inspecting={inspecting}
          canInspect={exportInspection !== undefined}
          loading={browsing && !ready}
          onSelect={(next) => {
            update({ filter: next, selectedId: undefined });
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
              catalog={props.catalog}
              projectId={props.projectId}
              actions={props.detailActions}
              revisions={records
                .filter(
                  (entry) =>
                    selected.kind === "revision" &&
                    entry.approvedRevision.assetId ===
                      selected.entry.approvedRevision.assetId
                )
                .map((entry) => revisionItem(entry, saved?.assetTags, records))
                .toSorted(
                  (first, second) =>
                    (second.ordinal ?? 1) - (first.ordinal ?? 1)
                )}
              handlers={{
                onRecord: () => {
                  open(selected, "record");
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
