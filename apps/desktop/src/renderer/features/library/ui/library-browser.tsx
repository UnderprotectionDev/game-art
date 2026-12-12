import { galleryErrors } from "@gameartcraft/contracts";
import type {
  Candidate,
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
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import {
  FolderIcon,
  FileSearchIcon,
  Grid2X2Icon,
  ImageIcon,
  ListIcon,
  UploadIcon,
} from "lucide-react";
import { useDeferredValue } from "react";
import type { CSSProperties, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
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
import { AssetTagEditor, AssetTagList } from "./asset-tags";
import { useGalleryPreview } from "./gallery-preview";
import { LibraryFilters } from "./library-filters";
import { LibraryDetailTabs } from "./library-record";
import { SavedCandidateDetail } from "./saved-candidate-detail";

type LibraryItem =
  | { kind: "import"; candidate: Candidate; name: string }
  | {
      kind: "saved";
      saved: Gallery["candidates"][number];
      candidate: Candidate;
      name: string;
    }
  | {
      kind: "revision";
      entry: RevisionEntry;
      candidate: Candidate;
      name: string;
      tags?: string[] | null;
    };

function isSprite(candidate: Candidate) {
  return candidate.width <= 128 && candidate.height <= 128;
}

function LibraryTile({
  catalog,
  projectId,
  item,
  selected,
  onSelect,
  zoom,
  list,
}: {
  catalog: CoreQueryUtils["library"];
  projectId: string;
  item: LibraryItem;
  selected: boolean;
  onSelect: () => void;
  zoom: number | "fit";
  list: boolean;
}) {
  const preview = useGalleryPreview(
    catalog,
    projectId,
    item.candidate.resultId
  );
  const label = item.name;
  // Integer zoom is exact; the preview of a larger image can only be fitted.
  const scale = zoom !== "fit" && isSprite(item.candidate) ? zoom : undefined;
  const size =
    scale === undefined
      ? { width: "100%", height: "100%" }
      : {
          width: item.candidate.width * scale,
          height: item.candidate.height * scale,
          maxWidth: "none",
          maxHeight: "none",
        };
  const wellHeight =
    scale === undefined
      ? undefined
      : Math.max(list ? 40 : 105, item.candidate.height * scale);
  const wellWidth =
    scale === undefined || !list
      ? undefined
      : Math.max(40, item.candidate.width * scale);
  return (
    <Button
      variant="ghost"
      size={null}
      className={list ? "library-tile library-tile-list" : "library-tile"}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (!list || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) {
          return;
        }
        const neighbor =
          event.key === "ArrowUp"
            ? event.currentTarget.previousElementSibling
            : event.currentTarget.nextElementSibling;
        if (neighbor instanceof HTMLButtonElement) {
          neighbor.focus();
          event.preventDefault();
        }
      }}
      title={item.candidate.resultId}
    >
      <span
        className="library-tile-image"
        style={{ height: wellHeight, width: wellWidth }}
      >
        {preview.isFetchedAfterMount && preview.isSuccess ? (
          <img src={preview.data} alt="" style={size} />
        ) : (
          <ImageIcon size={28} aria-hidden="true" />
        )}
      </span>
      <span className="library-tile-label">
        {label}
        {item.kind === "revision" && <AssetTagList tags={item.tags} />}
      </span>
      {preview.isFetchedAfterMount && preview.isError && (
        <span className="text-caption">Preview unavailable</span>
      )}
      {list && (
        <span className="text-caption ml-auto font-mono">
          {item.candidate.width} × {item.candidate.height} px
        </span>
      )}
    </Button>
  );
}

interface LibraryState {
  selectedId?: string;
  pinned?: LibraryItem;
  filter?: string;
  search: string;
  tag?: string;
  zoom: number | "fit";
  layout: "shelves" | "crates" | "list";
}

export function useLibraryStore() {
  return useCreateStore<LibraryState>({
    search: "",
    zoom: 3,
    layout: "shelves",
  });
}
function revisionItem(
  entry: RevisionEntry,
  assetTags: Gallery["assetTags"]
): LibraryItem {
  return {
    kind: "revision",
    entry,
    candidate: entry.revisionResult,
    name: `Asset ${entry.approvedRevision.assetId.slice(0, 8)}`,
    tags: assetTags?.[entry.approvedRevision.assetId],
  };
}
type LibraryBrowserProps = Pick<
  PngImportProps,
  | "assets"
  | "catalog"
  | "active"
  | "projectId"
  | "approvedCandidateIds"
  | "renderRevision"
  | "renderCandidateApproval"
  | "exportInspection"
  | "showFolder"
> & {
  library: ReturnType<typeof useLibraryStore>;
  sessionImports: ReadonlyMap<string, SessionImport>;
  pending: boolean;
  chooser: { isPending: boolean; isError: boolean; mutate: () => void };
  reveal: { isPending: boolean; isError: boolean; mutate: () => void };
  onEdit: (editor: EditorSelection) => void;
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
      false,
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
  const targetSize =
    saved?.targetSize ??
    (saved?.artType === "hd"
      ? { width: selected.candidate.width, height: selected.candidate.height }
      : undefined);
  const settings = targetSize
    ? { artType: saved?.artType ?? "pixelArt", targetSize }
    : imported?.settings;
  const renderApproval = (png: string): ReactNode =>
    awaitsTargetSize(selected.candidate, settings) ? (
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
          onEdit({
            candidate: selected.candidate,
            name: selected.name,
            settings,
            savedCandidate: saved,
          });
        }}
      >
        Edit locally
      </Button>
    </>
  );
}

function LibraryInspector({
  selected,
  onInteract,
  ...props
}: InspectorProps & {
  selected?: LibraryItem;
  onInteract: () => void;
}) {
  return (
    <aside className="library-inspector" aria-label="Selected result">
      {selected ? (
        <div
          className="space-y-4"
          key={selected.candidate.resultId}
          // Approval removes the Candidate from its shelf. Pin it first, so the
          // open dialog and its result stay mounted.
          onClickCapture={onInteract}
        >
          <p className="text-caption text-workbench-success">
            {selected.kind === "revision" ? "Asset" : "Candidate"}
          </p>
          <h2 className="text-heading-compact font-semibold break-all">
            {selected.name}
          </h2>
          {selected.kind === "revision" && (
            <AssetTagEditor
              catalog={props.catalog}
              projectId={props.projectId}
              assetId={selected.entry.approvedRevision.assetId}
              tags={selected.tags}
            />
          )}
          <LibraryDetailTabs
            catalog={props.catalog}
            projectId={props.projectId}
            resultId={selected.candidate.resultId}
          >
            <LibrarySelection {...props} selected={selected} />
          </LibraryDetailTabs>
        </div>
      ) : (
        <p className="text-workbench-muted-text text-label">
          Select a result to inspect its image and Source details.
        </p>
      )}
    </aside>
  );
}
function LibrarySidebar({
  filters,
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
  inspecting: boolean;
  canInspect: boolean;
  loading: boolean;
  onSelect: (filter: string) => void;
}) {
  return (
    <aside className="library-sidebar">
      <p className="library-sidebar-label">Library</p>
      {filters.map((option) => (
        <Button
          key={option.id}
          variant="ghost"
          size={null}
          className="library-nav-row"
          aria-pressed={filter === option.id}
          disabled={loading}
          onClick={() => {
            onSelect(option.id);
          }}
        >
          <Grid2X2Icon size={15} />
          <span>{option.name}</span>{" "}
          <span className="font-mono">{option.count}</span>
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
          <FileSearchIcon size={15} />
          <span>Inspect PNG</span>
        </Button>
      )}
      {showFolder && (
        <Button
          className="mt-auto justify-start"
          variant="ghost"
          size="sm"
          disabled={reveal.isPending}
          onClick={() => {
            reveal.mutate();
          }}
        >
          <FolderIcon />
          Show project in Finder
        </Button>
      )}
      {reveal.isError && <p role="alert">Could not show the project folder.</p>}
    </aside>
  );
}

function viewActiveRevision(
  selected: LibraryItem | undefined,
  records: Project["generationRecords"],
  library: ReturnType<typeof useLibraryStore>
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
  gallery,
  active,
}: Pick<LibraryBrowserProps, "chooser" | "active"> & {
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
      {active === true &&
        !gallery.isFetchedAfterMount &&
        !gallery.isPlaceholderData && <output>Reading project catalog…</output>}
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

/** Widens the grid columns so no zoomed sprite is shrunk or clipped. */
function tileColumns(items: LibraryItem[], zoom: number | "fit") {
  if (zoom === "fit") {
    return {};
  }
  const widest = Math.max(
    0,
    ...items
      .filter((item) => isSprite(item.candidate))
      .map((item) => item.candidate.width * zoom)
  );
  // 18px: the tile's own padding and selection border.
  const columns: CSSProperties & { "--tile-min": string } = {
    "--tile-min": `${Math.max(99, widest + 18)}px`,
  };
  return columns;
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
}: Pick<LibraryState, "layout" | "zoom"> &
  Pick<LibraryBrowserProps, "pending" | "chooser"> & {
    heading?: string;
    approvedCount: number;
    candidateCount: number;
    searchFilters: ReactNode;
    update: (state: Partial<LibraryState>) => void;
  }) {
  return (
    <header className="library-toolbar">
      <div className="min-w-0">
        <h1>{heading}</h1>
        <p className="text-caption text-workbench-muted-text">
          {approvedCount} approved · {candidateCount} pending
        </p>
      </div>
      {searchFilters}
      <ToggleGroup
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
        <ToggleGroupItem value="fit">Fit</ToggleGroupItem>
        <ToggleGroupItem value="2">2×</ToggleGroupItem>
        <ToggleGroupItem value="3">3×</ToggleGroupItem>
      </ToggleGroup>
      <ToggleGroup
        aria-label="Library layout"
        value={[layout]}
        onValueChange={(value) => {
          if (
            value[0] === "shelves" ||
            value[0] === "crates" ||
            value[0] === "list"
          ) {
            update({ layout: value[0] });
          }
        }}
      >
        <ToggleGroupItem value="shelves">
          <Grid2X2Icon />
          Shelves
        </ToggleGroupItem>
        <ToggleGroupItem value="crates">Crates</ToggleGroupItem>
        <ToggleGroupItem value="list">
          <ListIcon />
          List
        </ToggleGroupItem>
      </ToggleGroup>
      <Button
        size="compact"
        disabled={pending}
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
      `Source ${candidate.resultId.slice(0, 8)}`,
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

interface GalleryGroup {
  id: string;
  name: string;
  items: LibraryItem[];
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

function GalleryShelf({
  group,
  catalog,
  projectId,
  selectedId,
  layout,
  zoom,
  onSelect,
}: Pick<LibraryState, "selectedId" | "layout" | "zoom"> &
  Pick<LibraryBrowserProps, "catalog" | "projectId"> & {
    group: GalleryGroup;
    onSelect: (resultId: string) => void;
  }) {
  return (
    <section
      className="library-shelf"
      aria-labelledby={`library-shelf-${group.id}`}
    >
      <h2 id={`library-shelf-${group.id}`}>
        {group.name} <span className="font-mono">{group.items.length}</span>
      </h2>
      <div
        className={
          layout === "list"
            ? "library-list"
            : `library-shelf-grid ${layout === "crates" ? "library-crates" : ""}`
        }
        style={tileColumns(group.items, zoom)}
      >
        {group.items.map((item) => (
          <LibraryTile
            key={item.candidate.resultId}
            catalog={catalog}
            projectId={projectId}
            item={item}
            selected={selectedId === item.candidate.resultId}
            onSelect={() => {
              onSelect(item.candidate.resultId);
            }}
            zoom={zoom}
            list={layout === "list"}
          />
        ))}
      </div>
    </section>
  );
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
      items: active.map((entry) => revisionItem(entry, saved?.assetTags)),
    },
    { id: "candidates", name: "Candidates", items: candidates },
    { id: "imported", name: "Imported PNGs", items: importsItems },
    {
      id: "previous",
      name: "Previous revisions",
      items: previous.map((entry) => revisionItem(entry, saved?.assetTags)),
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
    visible[0];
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
  const text = useDeferredValue(search.trim());
  const input: GalleryListInput = { projectId };
  const assetTag =
    filter === undefined || usesAssetFilter(filter) ? tag : undefined;
  if (filter !== "inspect" && (text.length > 0 || assetTag !== undefined)) {
    input.filter = { text, tag: assetTag };
  }
  const gallery = useQuery(
    catalog.list.queryOptions({
      input,
      enabled: browsing,
      retry: false,
      networkMode: "always",
      placeholderData: keepPreviousData,
    })
  );
  const ready = gallery.isFetchedAfterMount || gallery.isPlaceholderData;
  return {
    gallery,
    ready,
    saved: ready && gallery.isSuccess ? gallery.data : undefined,
  };
}

function LibraryEmpty({ filtered }: { filtered: boolean }) {
  return (
    <div className="library-empty">
      <ImageIcon size={42} />
      {filtered ? (
        <h2>No matching results</h2>
      ) : (
        <>
          <h2>No results to show.</h2>
          <p>Import a PNG for local editing or generate a new Candidate.</p>
        </>
      )}
    </div>
  );
}

export function LibraryBrowser({
  assets,
  catalog,
  active: browsing = true,
  projectId,
  approvedCandidateIds,
  renderRevision,
  renderCandidateApproval,
  exportInspection,
  showFolder,
  library,
  sessionImports,
  pending,
  chooser,
  reveal,
  onEdit,
}: LibraryBrowserProps) {
  const {
    selectedId,
    pinned,
    filter: chosenFilter,
    search,
    tag,
    zoom,
    layout,
  } = useSelector(library, (state) => state);
  const update = (next: Partial<LibraryState>) => {
    library.setState((state) => ({ ...state, ...next }));
  };
  const { gallery, ready, saved } = useLibraryGallery(
    catalog,
    projectId,
    browsing,
    {
      filter: chosenFilter,
      search,
      tag,
    }
  );
  const {
    active,
    candidates,
    records,
    filter,
    visibleGroups,
    selected,
    filters,
  } = galleryView(
    saved,
    sessionImports,
    { filter: chosenFilter, selectedId, pinned, search },
    approvedCandidateIds
  );
  const inspecting = filter === "inspect" && exportInspection !== undefined;
  const assetScope = usesAssetFilter(filter);
  return (
    <section className="library-workbench" aria-label="Library">
      <LibrarySidebar
        filters={filters}
        filter={filter}
        inspecting={inspecting}
        canInspect={exportInspection !== undefined}
        loading={browsing && !ready}
        onSelect={(next) => {
          update({ filter: next, selectedId: undefined });
        }}
        showFolder={showFolder}
        reveal={reveal}
      />
      <div
        className={
          inspecting
            ? "library-gallery library-gallery-wide"
            : "library-gallery"
        }
      >
        <LibraryToolbar
          heading={
            inspecting
              ? "Inspect PNG"
              : filters.find((option) => option.id === filter)?.name
          }
          approvedCount={active.length}
          candidateCount={candidates.length}
          searchFilters={
            <LibraryFilters
              assetScope={assetScope}
              enabled={browsing && !inspecting && ready}
              search={search}
              tag={tag}
              options={saved?.tagOptions ?? []}
              onSearch={(next) => {
                update({ search: next });
              }}
              onTag={(next) => {
                update({ tag: next });
              }}
              onClear={() => {
                update({ search: "", tag: undefined });
              }}
            />
          }
          layout={layout}
          zoom={zoom}
          update={update}
          pending={pending}
          chooser={chooser}
        />
        <LibraryNotices chooser={chooser} gallery={gallery} active={browsing} />
        {inspecting && exportInspection}
        {!inspecting && saved && visibleGroups.length === 0 && (
          <LibraryEmpty
            filtered={
              search.trim().length > 0 || (assetScope && tag !== undefined)
            }
          />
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
            onSelect={(resultId) => {
              update({ selectedId: resultId });
            }}
          />
        ))}
      </div>
      {!inspecting && (
        <LibraryInspector
          selected={selected}
          onViewActive={viewActiveRevision(selected, records, library)}
          onInteract={() => {
            update({
              selectedId: selected?.candidate.resultId,
              pinned: selected,
              filter,
            });
          }}
          assets={assets}
          catalog={catalog}
          projectId={projectId}
          approvedCandidateIds={approvedCandidateIds}
          renderRevision={renderRevision}
          renderCandidateApproval={renderCandidateApproval}
          sessionImports={sessionImports}
          onEdit={onEdit}
        />
      )}
    </section>
  );
}
