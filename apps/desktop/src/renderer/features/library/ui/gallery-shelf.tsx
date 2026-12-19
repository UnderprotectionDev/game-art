import { Button } from "@gameartcraft/ui/components/button";
import { ToolbarButton } from "@ui-sdk/react/toolbar";
import { ArrowUpRightIcon, ChevronRightIcon, ImageIcon } from "lucide-react";
import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { labelBudget, middleEllipsis } from "./asset-name";
import { galleryMediaIssue } from "./gallery-media";
import { useGalleryThumbnail } from "./gallery-preview";
import { VirtualTiles } from "./gallery-viewport";
import type { TileRow } from "./gallery-viewport";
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

function TileLabel({
  item,
  tileWidth,
}: {
  item: LibraryItem;
  tileWidth?: number;
}) {
  const chip = item.kind === "revision" && (item.ordinal ?? 1) > 1;
  // Shelf names stay on one line below the ledge; Candidate cards wrap.
  const shown =
    item.kind === "revision"
      ? middleEllipsis(item.name, labelBudget(tileWidth, chip))
      : item.name;
  return (
    <span className="library-tile-label" title={item.name}>
      {shown === item.name ? (
        <span>{item.name}</span>
      ) : (
        <>
          <span aria-hidden="true">{shown}</span>
          <span className="sr-only">{item.name}</span>
        </>
      )}
      {chip && <small>R{item.ordinal}</small>}
    </span>
  );
}

function ListTileName({
  item,
  thumbnail,
  selected,
  previewUnavailable,
}: {
  item: LibraryItem;
  thumbnail: ReactNode;
  selected: boolean;
  previewUnavailable: boolean;
}) {
  const id =
    item.kind === "revision"
      ? shortId("A", item.entry.approvedRevision.assetId)
      : shortId("C", item.candidate.resultId);
  return (
    <span className="library-list-name">
      {thumbnail}
      <span>
        <strong>{item.name}</strong>
        <small>
          {id}
          {selected ? " · selected" : ""}
          {previewUnavailable ? " · Preview unavailable" : ""}
        </small>
      </span>
    </span>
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
  tileWidth,
}: ShelfProps & { item: LibraryItem; fit?: number; tileWidth?: number }) {
  const { candidate } = item;
  const { resultId, width, height } = candidate;
  const preview = useGalleryThumbnail(catalog, projectId, candidate);
  const issue = preview.isError
    ? galleryMediaIssue(preview.error).tile
    : undefined;
  const revision = item.kind === "revision";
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
  const sizeId = useId();
  const selected = selectedId === resultId;
  const thumbnail = (
    <TileImage src={preview.data} issue={issue} pixel={pixel} style={style} />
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
  if (layout === "list") {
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
        <ListTileName
          item={item}
          thumbnail={thumbnail}
          selected={selected}
          previewUnavailable={issue !== undefined}
        />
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
      style={tileWidth === undefined ? undefined : { width: tileWidth }}
      aria-describedby={revision ? sizeId : undefined}
      onClick={select}
      onDoubleClick={open}
    >
      {thumbnail}
      <TileLabel item={item} tileWidth={tileWidth} />
      {revision && (
        <span id={sizeId} className="library-shelf-size" aria-hidden="true">
          {width} × {height} px
        </span>
      )}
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
const SHELF_CELL_WIDTH = 132;

/**
 * Fit scales each card to its own cell, so tiny sprites stay readable next to
 * HD Assets. Pixel art keeps whole-pixel scales; HD art only scales down.
 */
function itemFit(item: LibraryItem) {
  const { width, height } = item.candidate;
  const ratio = Math.min(
    SHELF_HEIGHT / Math.max(1, height),
    SHELF_CELL_WIDTH / Math.max(1, width)
  );
  return itemIsPixelArt(item)
    ? Math.max(1, Math.floor(ratio))
    : Math.min(1, ratio);
}

function fitFor(zoom: ShelfProps["zoom"]) {
  return (item: LibraryItem) => (zoom === "fit" ? itemFit(item) : undefined);
}

function sizeRange(items: LibraryItem[]) {
  const sizes = items.map((item) =>
    Math.max(item.candidate.width, item.candidate.height)
  );
  const low = Math.min(...sizes);
  const high = Math.max(...sizes);
  return low === high ? `${high} px` : `${low}–${high} px`;
}

// Keep the name and actual PNG dimensions readable even for tiny sprites.
const SHELF_LABEL_WIDTH = 106;
const SHELF_SIZE_HEIGHT = 20;
const SHELF_GAP = 20;
const SHELF_INSET = 14;
const shelfRowStyle = {
  gap: SHELF_GAP,
  paddingInline: SHELF_INSET,
  "--shelf-size-height": `${SHELF_SIZE_HEIGHT}px`,
} satisfies CSSProperties & { "--shelf-size-height": string };

function shelfDimensions(
  item: LibraryItem,
  zoom: ShelfProps["zoom"],
  fit?: number
) {
  const scale = zoom !== "fit" && itemIsPixelArt(item) ? zoom : fit;
  return scale === undefined
    ? { width: SHELF_LABEL_WIDTH, height: 96 }
    : {
        width: Math.max(SHELF_LABEL_WIDTH, item.candidate.width * scale),
        height: Math.max(48, item.candidate.height * scale),
      };
}

function packShelf(
  items: LibraryItem[],
  width: number,
  zoom: ShelfProps["zoom"],
  fit: (item: LibraryItem) => number | undefined
) {
  const rows: { items: LibraryItem[]; imageHeight: number; width: number }[] =
    [];
  let row = { items: [] as LibraryItem[], imageHeight: 0, width: 0 };
  for (const item of items) {
    const tile = shelfDimensions(item, zoom, fit(item));
    if (row.items.length > 0 && row.width + SHELF_GAP + tile.width > width) {
      rows.push(row);
      row = { items: [], imageHeight: 0, width: 0 };
    }
    row.width += (row.items.length > 0 ? SHELF_GAP : 0) + tile.width;
    row.imageHeight = Math.max(row.imageHeight, tile.height);
    row.items.push(item);
  }
  if (row.items.length > 0) {
    rows.push(row);
  }
  return rows;
}

function shelfRows({
  group,
  organizeByTag,
  tag,
  onTag,
  expanded,
  toggle,
  focusItem,
  width,
  props,
}: {
  group: GalleryGroup;
  organizeByTag: boolean;
  tag?: string;
  onTag?: (tag: string) => void;
  expanded: ReadonlySet<string>;
  toggle: (id: string) => void;
  focusItem: (id: string) => void;
  width: number;
  props: ShelfProps;
}): TileRow[] {
  return shelfSections(group, organizeByTag).flatMap((shelf) => {
    const open = expanded.has(shelf.id);
    const fit = fitFor(props.zoom);
    const innerWidth = width - 2 * SHELF_INSET;
    const rows = packShelf(shelf.items, innerWidth, props.zoom, fit);
    const overflow = !open && rows.length > 1;
    const visible = overflow
      ? packShelf(rows[0].items, innerWidth - 72, props.zoom, fit).slice(0, 1)
      : rows;
    const hidden = overflow ? shelf.items.length - visible[0].items.length : 0;
    const shelfTag = shelf.tag ?? tag;
    const heading: TileRow = {
      key: `heading-${shelf.id}`,
      height: 30,
      items: [],
      render: () => (
        <div className="library-shelf-title">
          <h3>
            <span className="library-shelf-name">{shelfTag ?? shelf.name}</span>{" "}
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
                toggle(shelf.id);
              }
            }}
          >
            All {shelf.items.length} ›
          </Button>
        </div>
      ),
    };
    return [
      heading,
      ...visible.map(({ items, imageHeight }, index) => ({
        key: items[0].candidate.resultId,
        height:
          imageHeight +
          46 +
          SHELF_SIZE_HEIGHT +
          (index === visible.length - 1 ? 20 : 22),
        items,
        render: () => (
          <div
            className="library-shelf-row"
            style={shelfRowStyle}
            data-single={
              (shelf.items.length === 1 && props.zoom === "fit") || undefined
            }
            data-expanded={open}
            data-overflow={overflow}
          >
            {items.map((item) => (
              <Tile
                key={item.candidate.resultId}
                item={item}
                {...props}
                fit={fit(item)}
                tileWidth={shelfDimensions(item, props.zoom, fit(item)).width}
              />
            ))}
            <span className="library-shelf-ledge" aria-hidden="true" />
            {hidden > 0 && (
              <Button
                variant="quiet"
                size={null}
                className="library-shelf-more"
                aria-label={`Show ${hidden} more`}
                onClick={() => {
                  toggle(shelf.id);
                  focusItem(shelf.items[items.length].candidate.resultId);
                }}
              >
                +{hidden} <ChevronRightIcon aria-hidden="true" />
              </Button>
            )}
          </div>
        ),
      })),
    ];
  });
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
  const toggle = (id: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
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
        <VirtualTiles
          selectedId={selectedId}
          listItems={group.items}
          rowsForWidth={() =>
            group.items.map((item) => ({
              key: item.candidate.resultId,
              height: 82,
              measured: true,
              items: [item],
              render: () => <Tile item={item} {...props} />,
            }))
          }
        />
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
        <VirtualTiles
          selectedId={selectedId}
          rowsForWidth={(width) => {
            const columns = Math.max(1, Math.floor((width + 10) / 206));
            const rows: TileRow[] = [];
            for (let index = 0; index < group.items.length; index += columns) {
              const items = group.items.slice(index, index + columns);
              rows.push({
                key: items[0].candidate.resultId,
                height: 312,
                measured: true,
                items,
                render: () => (
                  <div className="library-card-grid">
                    {items.map((item) => (
                      <Tile
                        key={item.candidate.resultId}
                        item={item}
                        {...props}
                        layout="shelves"
                      />
                    ))}
                  </div>
                ),
              });
            }
            return rows;
          }}
        />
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
      <VirtualTiles
        selectedId={selectedId}
        rowsForWidth={(width, focusItem) =>
          shelfRows({
            group,
            organizeByTag,
            tag,
            onTag,
            expanded,
            toggle,
            focusItem,
            width,
            props,
          })
        }
      />
    </section>
  );
}
