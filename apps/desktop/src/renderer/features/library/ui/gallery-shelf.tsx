import { Button } from "@gameartcraft/ui/components/button";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import { ArrowUpRightIcon, ChevronRightIcon, ImageIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { galleryMediaIssue } from "./gallery-media";
import { useGalleryPreview } from "./gallery-preview";
import type { LibraryItem, LibraryState } from "./library-state";

export interface GalleryGroup {
  id: string;
  name: string;
  items: LibraryItem[];
}

interface ShelfProps extends Pick<
  LibraryState,
  "selectedId" | "layout" | "zoom"
> {
  catalog: CoreQueryUtils["library"];
  projectId: string;
  onSelect: (resultId: string) => void;
  onOpen: (item: LibraryItem) => void;
}

export function itemIsPixelArt(item: LibraryItem) {
  if (item.kind === "saved" && item.saved.artType !== null) {
    return item.saved.artType === "pixelArt";
  }
  return item.candidate.width <= 128 && item.candidate.height <= 128;
}

function CandidateTileDetails({
  item,
}: {
  item: Exclude<LibraryItem, { kind: "revision" }>;
}) {
  let origin = "Local";
  if (item.kind === "import") {
    origin = "Import";
  } else if (item.saved.origin === "ai") {
    origin = "AI";
  }
  const { resultId, width, height } = item.candidate;
  return (
    <span className="library-tile-metadata">
      <small className="library-candidate-id">{shortId("C", resultId)}</small>
      <small className="library-candidate-meta">
        {origin} · {width}×{height}
      </small>
      <span className="library-candidate-status">Approval pending</span>
    </span>
  );
}

function tileImageContent(
  issue: string | undefined,
  src: string | undefined,
  style: CSSProperties | undefined
) {
  if (issue !== undefined) {
    return (
      <span className="library-tile-missing-box" aria-hidden="true">
        <b aria-hidden="true">!</b>
        {issue}
      </span>
    );
  }
  if (src === undefined) {
    return <ImageIcon aria-hidden="true" />;
  }
  return <img src={src} alt="" style={style} />;
}

function TileImage({
  src,
  issue,
  pixel,
  style,
}: {
  src?: string;
  issue?: string;
  pixel: boolean;
  style?: CSSProperties;
}) {
  return (
    <span
      className="library-tile-image"
      data-pixel={pixel}
      data-scaled={issue === undefined && style !== undefined}
      style={issue === undefined ? style : undefined}
    >
      {tileImageContent(issue, src, style)}
    </span>
  );
}

function ListMetadata({ item }: { item: LibraryItem }) {
  const { width, height } = item.candidate;
  const revision = item.kind === "revision";
  const revisionLabel = revision
    ? `R${item.ordinal ?? 1}${
        // "active" only distinguishes an Asset that has older Revisions.
        item.entry.activeRevision === true && (item.ordinal ?? 1) > 1
          ? " active"
          : ""
      }`
    : "Pending";
  return (
    <>
      <span>{itemIsPixelArt(item) ? "Pixel art" : "HD"}</span>
      <small>
        {width} × {height} px
      </small>
      <small>{revisionLabel}</small>
      <span className="truncate">
        {revision && (item.tags?.length ?? 0) > 0 ? item.tags?.join(", ") : "—"}
      </span>
    </>
  );
}

function Tile({
  item,
  catalog,
  projectId,
  layout,
  zoom,
  selectedId,
  onSelect,
  onOpen,
  fit,
}: ShelfProps & { item: LibraryItem; fit?: number }) {
  const { candidate } = item;
  const { resultId, width, height } = candidate;
  const preview = useGalleryPreview(catalog, projectId, resultId);
  const issue =
    preview.isFetchedAfterMount && preview.isError
      ? galleryMediaIssue(preview.error).tile
      : undefined;
  const revision = item.kind === "revision";
  const list = layout === "list";
  const pixel = itemIsPixelArt(item);
  const scale = zoom !== "fit" && pixel ? zoom : fit;
  const style =
    scale === undefined
      ? undefined
      : {
          width: width * scale,
          height: height * scale,
          maxWidth: "none",
          maxHeight: "none",
        };
  const selected = selectedId === resultId;
  const id = revision
    ? shortId("A", item.entry.approvedRevision.assetId)
    : shortId("C", resultId);
  const thumbnail = (
    <TileImage
      src={preview.isFetchedAfterMount ? preview.data : undefined}
      issue={issue}
      pixel={pixel}
      style={style}
    />
  );
  const props = {
    id: `library-result-${resultId}`,
    "aria-pressed": selected,
    title: resultId,
  };
  const select = () => {
    onSelect(resultId);
  };
  const open = () => {
    select();
    onOpen(item);
  };
  if (list) {
    return (
      <ToolbarButton
        {...props}
        className="library-list-row"
        render={<Button variant="ghost" size={null} />}
        onFocus={select}
        onClick={select}
        onDoubleClick={open}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            open();
          }
        }}
      >
        <span className="library-list-name">
          {thumbnail}
          <span>
            <strong>{item.name}</strong>
            <small>
              {id}
              {selected ? " · selected" : ""}
              {issue === undefined ? "" : " · Preview unavailable"}
            </small>
          </span>
        </span>
        <span className="library-tile-metadata">
          <ListMetadata item={item} />
        </span>
      </ToolbarButton>
    );
  }
  return (
    <Button
      {...props}
      variant="ghost"
      size={null}
      className={
        revision ? "library-tile" : "library-tile library-candidate-tile"
      }
      onClick={select}
      onDoubleClick={open}
    >
      {thumbnail}
      <span className="library-tile-label">
        <span>{item.name}</span>
        {revision && item.ordinal !== undefined && item.ordinal > 1 && (
          <small>R{item.ordinal}</small>
        )}
      </span>
      {issue !== undefined && (
        <span className="sr-only"> · Preview unavailable</span>
      )}
      {!revision && <CandidateTileDetails item={item} />}
    </Button>
  );
}

function shelfSections(group: GalleryGroup, organizeByTag: boolean) {
  if (!organizeByTag) {
    return [{ ...group, tag: undefined as string | undefined }];
  }
  const shelves = Map.groupBy(group.items, (item) =>
    item.kind === "revision" ? (item.tags?.[0] ?? "Untagged") : "Untagged"
  );
  return [...shelves]
    .map(([name, items]) => ({
      id: name,
      name,
      items,
      tag: name === "Untagged" ? undefined : name,
    }))
    .toSorted(
      (first, second) =>
        Number(first.name === "Untagged") -
          Number(second.name === "Untagged") ||
        first.name.localeCompare(second.name)
    );
}

const SHELF_HEIGHT = 96;

/** Shelf sizes keep relative scale: the tallest item fills the shelf. */
function shelfFit(items: LibraryItem[]) {
  const tallest = Math.max(1, ...items.map((item) => item.candidate.height));
  const widest = Math.max(1, ...items.map((item) => item.candidate.width));
  return Math.min(SHELF_HEIGHT / tallest, 132 / widest);
}

function sizeRange(items: LibraryItem[]) {
  const sizes = items.map((item) =>
    Math.max(item.candidate.width, item.candidate.height)
  );
  const low = Math.min(...sizes);
  const high = Math.max(...sizes);
  return low === high ? `${high} px` : `${low}–${high} px`;
}

/** Counts the tiles that fall past the visible shelf edge. */
function useHiddenCount() {
  const [hidden, setHidden] = useState(0);
  const observer = useRef<ResizeObserver>(null);
  const row = useRef<HTMLDivElement>(null);
  const measure = useCallback(() => {
    const element = row.current;
    if (element === null) {
      return;
    }
    const limit = element.getBoundingClientRect().right - 8;
    const tiles = [...element.querySelectorAll(":scope > .library-tile")];
    setHidden(
      tiles.filter((tile) => tile.getBoundingClientRect().right > limit).length
    );
  }, []);
  const ref = useCallback(
    (element: HTMLDivElement | null) => {
      observer.current?.disconnect();
      row.current = element;
      if (element === null) {
        return;
      }
      measure();
      if (typeof ResizeObserver === "undefined") {
        return;
      }
      observer.current = new ResizeObserver(measure);
      observer.current.observe(element);
    },
    [measure]
  );
  // The row re-measures when its tiles change.
  useEffect(() => {
    measure();
  });
  return { ref, hidden };
}

function ShelfRow({
  shelf,
  props,
  onMore,
  expanded,
}: {
  shelf: { id: string; items: LibraryItem[] };
  props: ShelfProps;
  onMore: () => void;
  expanded: boolean;
}) {
  const { ref, hidden } = useHiddenCount();
  const fit = props.zoom === "fit" ? shelfFit(shelf.items) : undefined;
  return (
    <div
      ref={ref}
      className="library-shelf-row"
      data-expanded={expanded}
      data-overflow={hidden > 0 && !expanded}
    >
      {shelf.items.map((item) => (
        <Tile key={item.candidate.resultId} item={item} {...props} fit={fit} />
      ))}
      <span className="library-shelf-ledge" aria-hidden="true" />
      {hidden > 0 && !expanded && (
        <Button
          variant="quiet"
          size={null}
          className="library-shelf-more"
          aria-label={`Show ${hidden} more`}
          onClick={onMore}
        >
          +{hidden} <ChevronRightIcon aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

export function GalleryShelf({
  group,
  organizeByTag,
  tag,
  onTag,
  ...props
}: ShelfProps & {
  group: GalleryGroup;
  organizeByTag: boolean;
  /** The active tag filter names the matching shelf. */
  tag?: string;
  onTag?: (tag: string) => void;
}) {
  const { layout, selectedId, onOpen } = props;
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const selected = group.items.find(
    (item) => item.candidate.resultId === selectedId
  );
  const candidateCards = group.items[0]?.kind !== "revision";
  // Candidates always use cards: the layout switch applies to Assets only.
  const list = layout === "list" && !candidateCards;
  const expand = (id: string) => {
    setExpanded(new Set([...expanded, id]));
  };
  if (list) {
    return (
      <section
        className="library-shelf"
        aria-labelledby={`library-shelf-${group.id}`}
      >
        <div className="library-shelf-heading">
          <h2 id={`library-shelf-${group.id}`}>
            <span className="sr-only">
              {group.name} <small>{group.items.length}</small>
            </span>
            <span aria-hidden="true">
              {group.items.length}{" "}
              {group.name.replace(/^Approved assets$/u, "approved Assets")}
            </span>
          </h2>
          <small className="library-list-hint">
            {selected ? "1 selected · " : ""}↑ ↓ navigate
          </small>
          <Button
            variant="secondary"
            size="compact"
            disabled={!selected}
            onClick={() => {
              if (selected) {
                onOpen(selected);
              }
            }}
          >
            Open selected <ArrowUpRightIcon />
          </Button>
        </div>
        <div className="library-list-header" aria-hidden="true">
          <span>{candidateCards ? "Candidate" : "Asset"}</span>
          <span>Type</span>
          <span>Actual</span>
          <span>Revision</span>
          <span>Tag</span>
        </div>
        <Toolbar
          className="library-list"
          orientation="vertical"
          aria-label="Library results"
        >
          {group.items.map((item) => (
            <Tile key={item.candidate.resultId} item={item} {...props} />
          ))}
        </Toolbar>
        <small className="library-list-footer">
          Showing {group.items.length} · Enter opens the selected{" "}
          {candidateCards ? "Candidate" : "Asset"}.
        </small>
        {/* Shown by CSS only once the inspector column collapses. */}
        <div className="library-jobs-note library-narrow-note">
          <h3>Inspector collapsed at narrow width</h3>
          <p>
            Open selected or press Enter to inspect the Asset, preserving the
            Library selection and filter when returning.
          </p>
        </div>
      </section>
    );
  }
  if (candidateCards) {
    return (
      <section
        className="library-shelf"
        aria-labelledby={`library-shelf-${group.id}`}
      >
        <div className="library-candidates-heading">
          <h2 id={`library-shelf-${group.id}`}>
            {group.id === "candidates" ? "Awaiting approval" : group.name}
            <span className="sr-only"> {group.items.length}</span>
          </h2>
          <small>
            {group.items.length}{" "}
            {group.id === "candidates"
              ? `Candidate${group.items.length === 1 ? "" : "s"} · not Assets`
              : `PNG${group.items.length === 1 ? "" : "s"} · not Assets`}
          </small>
        </div>
        <div className="library-card-grid">
          {group.items.map((item) => (
            <Tile key={item.candidate.resultId} item={item} {...props} />
          ))}
        </div>
      </section>
    );
  }
  return (
    <section
      className="library-shelf"
      aria-labelledby={`library-shelf-${group.id}`}
    >
      <h2 id={`library-shelf-${group.id}`} className="sr-only">
        {group.name} <small>{group.items.length}</small>
      </h2>
      {shelfSections(group, organizeByTag).map((shelf) => {
        const name = shelf.tag ?? tag ?? shelf.name;
        const shelfTag = shelf.tag ?? tag;
        const open = expanded.has(shelf.id);
        return (
          <div key={shelf.id} className="library-shelf-section">
            <div className="library-shelf-title">
              <h3>
                <span className="library-shelf-name">{name}</span>{" "}
                <small>{shelf.items.length}</small>
              </h3>
              <span>
                {organizeByTag ? sizeRange(shelf.items) : "Matching Assets"}
              </span>
              <Button
                variant="ghost"
                size={null}
                aria-expanded={open}
                onClick={() => {
                  if (shelfTag !== undefined && onTag && organizeByTag) {
                    onTag(shelfTag);
                  } else {
                    setExpanded(
                      open
                        ? new Set([...expanded].filter((id) => id !== shelf.id))
                        : new Set([...expanded, shelf.id])
                    );
                  }
                }}
              >
                All {shelf.items.length} ›
              </Button>
            </div>
            <ShelfRow
              shelf={shelf}
              props={props}
              expanded={open}
              onMore={() => {
                expand(shelf.id);
              }}
            />
          </div>
        );
      })}
    </section>
  );
}
