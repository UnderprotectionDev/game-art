import type { Candidate, Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useQuery } from "@tanstack/react-query";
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
import type { CSSProperties, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { errorMessage } from "../../candidates/ui/import-confirmation";
import {
  activeRevisionOf,
  awaitsTargetSize,
  isRevisionEntry,
} from "../../candidates/ui/import-session";
import type {
  AssetsQueryUtils,
  EditorSelection,
  PngImportProps,
  RevisionEntry,
  SessionImport,
} from "../../candidates/ui/import-session";
import { CandidateDetail } from "../../candidates/ui/imported-candidate-detail";

type LibraryItem =
  | { kind: "import"; candidate: Candidate; name: string }
  | {
      kind: "revision";
      entry: RevisionEntry;
      candidate: Candidate;
      name: string;
    };

function isSprite(candidate: Candidate) {
  return candidate.width <= 128 && candidate.height <= 128;
}

function useItemPreview(
  assets: AssetsQueryUtils,
  jobs: CoreQueryUtils["jobs"] | undefined,
  projectId: string,
  item: LibraryItem
) {
  return useQuery(
    item.kind === "revision" && jobs
      ? jobs.referencePreview.queryOptions({
          input: {
            projectId,
            revisionId: item.entry.approvedRevision.revisionId,
          },
          retry: false,
          networkMode: "always",
        })
      : assets.importedSourcePreview.queryOptions({
          input: { projectId, resultId: item.candidate.resultId },
          retry: false,
          networkMode: "always",
        })
  );
}

function LibraryTile({
  assets,
  jobs,
  projectId,
  item,
  selected,
  onSelect,
  zoom,
  list,
}: {
  assets: AssetsQueryUtils;
  jobs?: CoreQueryUtils["jobs"];
  projectId: string;
  item: LibraryItem;
  selected: boolean;
  onSelect: () => void;
  zoom: number | "fit";
  list: boolean;
}) {
  const preview = useItemPreview(assets, jobs, projectId, item);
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
    <button
      type="button"
      className={list ? "library-tile library-tile-list" : "library-tile"}
      aria-pressed={selected}
      onClick={onSelect}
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
      <span className="library-tile-label">{label}</span>
      {list && (
        <span className="text-caption ml-auto font-mono">
          {item.candidate.width} × {item.candidate.height} px
        </span>
      )}
    </button>
  );
}

interface LibraryState {
  selectedId?: string;
  filter?: string;
  search: string;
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
function revisionItem(entry: RevisionEntry): LibraryItem {
  return {
    kind: "revision",
    entry,
    candidate: entry.revisionResult,
    name: `Asset ${entry.approvedRevision.assetId.slice(0, 8)}`,
  };
}
type LibraryBrowserProps = Pick<
  PngImportProps,
  | "assets"
  | "jobs"
  | "project"
  | "projectId"
  | "approvedCandidateIds"
  | "renderRevision"
  | "renderCandidateApproval"
  | "exportInspection"
  | "showFolder"
> & {
  imports: UseQueryResult<Candidate[]>;
  library: ReturnType<typeof useLibraryStore>;
  sessionImports: ReadonlyMap<string, SessionImport>;
  pending: boolean;
  chooser: { isPending: boolean; isError: boolean; mutate: () => void };
  reveal: { isPending: boolean; isError: boolean; mutate: () => void };
  onEdit: (editor: EditorSelection) => void;
};
function LibraryInspector({
  selected,
  assets,
  projectId,
  approvedCandidateIds,
  renderRevision,
  renderCandidateApproval,
  sessionImports,
  onEdit,
  onViewActive,
  onInteract,
}: Pick<
  LibraryBrowserProps,
  | "assets"
  | "projectId"
  | "approvedCandidateIds"
  | "renderRevision"
  | "renderCandidateApproval"
  | "sessionImports"
  | "onEdit"
> & {
  selected?: LibraryItem;
  onViewActive?: () => void;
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
          {selected.kind === "revision" ? (
            renderRevision?.(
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
            )
          ) : (
            <>
              <CandidateDetail
                assets={assets}
                projectId={projectId}
                candidate={selected.candidate}
                approved={
                  approvedCandidateIds?.has(selected.candidate.resultId) ??
                  false
                }
                renderApproval={(png): ReactNode =>
                  awaitsTargetSize(
                    selected.candidate,
                    sessionImports.get(selected.candidate.resultId)?.settings
                  ) ? (
                    <p>
                      Apply the selected Target Size before approving the
                      prepared Candidate.
                    </p>
                  ) : (
                    renderCandidateApproval?.(selected.candidate, png)
                  )
                }
              />
              <Button
                className="w-full"
                variant="secondary"
                onClick={() => {
                  onEdit({
                    candidate: selected.candidate,
                    name: selected.name,
                    settings: sessionImports.get(selected.candidate.resultId)
                      ?.settings,
                  });
                }}
              >
                Edit locally
              </Button>
            </>
          )}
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
  onSelect,
  showFolder,
  reveal,
}: Pick<LibraryBrowserProps, "showFolder" | "reveal"> & {
  filters: { id: string; name: string; count: number }[];
  filter: string;
  inspecting: boolean;
  canInspect: boolean;
  onSelect: (filter: string) => void;
}) {
  return (
    <aside className="library-sidebar">
      <p className="library-sidebar-label">Library</p>
      {filters.map((option) => (
        <button
          key={option.id}
          type="button"
          className="library-nav-row"
          aria-pressed={filter === option.id}
          onClick={() => {
            onSelect(option.id);
          }}
        >
          <Grid2X2Icon size={15} />
          <span>{option.name}</span>
          <span className="font-mono">{option.count}</span>
        </button>
      ))}
      {canInspect && (
        <button
          type="button"
          className="library-nav-row"
          aria-pressed={inspecting}
          onClick={() => {
            onSelect("inspect");
          }}
        >
          <FileSearchIcon size={15} />
          <span>Inspect PNG</span>
        </button>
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
      filter: "all",
    }));
  };
}

function LibraryNotices({
  chooser,
  imports,
}: Pick<LibraryBrowserProps, "chooser" | "imports">) {
  return (
    <>
      {chooser.isPending && <output>Reading PNG…</output>}
      {chooser.isError && (
        <p role="alert">Could not select a PNG. Try again.</p>
      )}
      {!imports.isFetchedAfterMount && <output>Reading saved imports…</output>}
      {imports.isFetchedAfterMount && imports.isError && (
        <div role="alert">
          {errorMessage(
            imports.error,
            "Could not read saved imported candidates."
          )}{" "}
          <Button
            onClick={() => {
              void imports.refetch();
            }}
          >
            Retry saved imports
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

export function LibraryBrowser({
  assets,
  jobs,
  project,
  projectId,
  approvedCandidateIds,
  renderRevision,
  renderCandidateApproval,
  exportInspection,
  showFolder,
  imports,
  library,
  sessionImports,
  pending,
  chooser,
  reveal,
  onEdit,
}: LibraryBrowserProps) {
  const {
    selectedId,
    filter: chosenFilter,
    search,
    zoom,
    layout,
  } = useSelector(library, (state) => state);
  const update = (next: Partial<LibraryState>) => {
    library.setState((state) => ({ ...state, ...next }));
  };
  const candidates =
    imports.isFetchedAfterMount && imports.isSuccess ? imports.data : [];
  const records = project?.generationRecords ?? [];
  const revisions = records.filter(isRevisionEntry);
  const active = revisions.filter((entry) => entry.activeRevision === true);
  const previous = revisions.filter((entry) => entry.activeRevision !== true);
  const importsItems: LibraryItem[] = candidates.map((candidate) => ({
    kind: "import",
    candidate,
    name:
      sessionImports.get(candidate.resultId)?.name ??
      `Source ${candidate.resultId.slice(0, 8)}`,
  }));
  const pendingImports = importsItems.filter(
    (item) => approvedCandidateIds?.has(item.candidate.resultId) !== true
  );
  const groups = [
    {
      id: "approved",
      name: "Approved assets",
      items: active.map(revisionItem),
    },
    { id: "candidates", name: "Imported candidates", items: pendingImports },
    { id: "imported", name: "Imported PNGs", items: importsItems },
    {
      id: "previous",
      name: "Previous revisions",
      items: previous.map(revisionItem),
    },
  ];
  const filter =
    chosenFilter ??
    (active.length === 0 && pendingImports.length > 0 ? "candidates" : "all");
  const needle = search.trim().toLowerCase();
  const visibleGroups = groups
    .filter((group) =>
      filter === "all" ? group.id === "approved" : filter === group.id
    )
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        `${item.name} ${item.candidate.resultId} ${item.candidate.imagePath}`
          .toLowerCase()
          .includes(needle)
      ),
    }));
  const visible = visibleGroups.flatMap((group) => group.items);
  const inspecting = filter === "inspect" && exportInspection !== undefined;
  const justApproved = importsItems.find(
    (item) =>
      item.candidate.resultId === selectedId &&
      approvedCandidateIds?.has(item.candidate.resultId) === true
  );
  const selected =
    visible.find((item) => item.candidate.resultId === selectedId) ??
    justApproved ??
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
  return (
    <section className="library-workbench" aria-label="Library">
      <LibrarySidebar
        filters={filters}
        filter={filter}
        inspecting={inspecting}
        canInspect={exportInspection !== undefined}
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
        <header className="library-toolbar">
          <div className="min-w-0">
            <h1>
              {inspecting
                ? "Inspect PNG"
                : filters.find((option) => option.id === filter)?.name}
            </h1>
            <p className="text-caption text-workbench-muted-text">
              {active.length} approved · {pendingImports.length} imported
              Candidates
            </p>
          </div>
          <Input
            aria-label="Filter library"
            placeholder="Filter"
            value={search}
            onChange={(event) => {
              update({ search: event.target.value, selectedId: undefined });
            }}
            className="library-filter"
          />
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
        <LibraryNotices chooser={chooser} imports={imports} />
        {inspecting && exportInspection}
        {!inspecting && visible.length === 0 && (
          <div className="library-empty">
            <ImageIcon size={42} />
            <h2>
              {needle ? "No matching results" : "No imported candidates yet."}
            </h2>
            <p>Import a PNG for local editing or generate a new Candidate.</p>
          </div>
        )}
        {visibleGroups
          .filter((group) => group.items.length > 0)
          .map((group) => (
            <section key={group.id} className="library-shelf">
              <h2>
                {group.name}{" "}
                <span className="font-mono">{group.items.length}</span>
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
                    assets={assets}
                    jobs={jobs}
                    projectId={projectId}
                    item={item}
                    selected={
                      selected?.candidate.resultId === item.candidate.resultId
                    }
                    onSelect={() => {
                      update({ selectedId: item.candidate.resultId });
                    }}
                    zoom={zoom}
                    list={layout === "list"}
                  />
                ))}
              </div>
            </section>
          ))}
      </div>
      {!inspecting && (
        <LibraryInspector
          selected={selected}
          onViewActive={viewActiveRevision(selected, records, library)}
          onInteract={() => {
            update({ selectedId: selected?.candidate.resultId, filter });
          }}
          assets={assets}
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
