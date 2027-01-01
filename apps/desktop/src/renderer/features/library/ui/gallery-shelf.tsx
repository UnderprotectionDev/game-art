import { Button } from "@gameartcraft/ui/components/button";
import { ToolbarButton } from "@ui-sdk/react/toolbar";
import { ArrowUpRightIcon, ImageIcon } from "lucide-react";
import { useId } from "react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { sizeText } from "../../candidates/ui/candidate-size";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { usePixelRatio } from "../../image-viewer/ui/preview-scale";
import {
  graphemes,
  labelBudget,
  middleEllipsis,
  nameOnShelf,
} from "./asset-name";
import { galleryMediaIssue } from "./gallery-media";
import { useGalleryThumbnail } from "./gallery-preview";
import { VirtualTiles } from "./gallery-viewport";
import type { TileRow } from "./gallery-viewport";
import { awaitsPreparation, usedInText } from "./library-candidates";
import type {
  CandidateItem,
  LibraryItem,
  LibraryShelfKey,
  LibraryState,
} from "./library-state";
import { navigateTiles } from "./tile-navigation";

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
  if (item.kind !== "revision" && item.saved.artType !== null) {
    return item.saved.artType === "pixelArt";
  }
  return item.candidate.width <= 128 && item.candidate.height <= 128;
}

function candidateStatus(item: CandidateItem, imported: boolean) {
  if (item.aside) {
    return "Set aside";
  }
  if (imported || !item.waiting || item.work !== undefined) {
    return usedInText(item);
  }
  const target = awaitsPreparation(item);
  return target ? `Needs ${sizeText(target)}` : "Approval pending";
}

function CandidateTileDetails({
  item,
  imported,
}: {
  item: CandidateItem;
  /** Shown among the imported PNGs, where use matters more than review. */
  imported: boolean;
}) {
  const origin = { ai: "AI", import: "Import", local: "Local" }[
    item.saved.origin
  ];
  const { resultId, width, height } = item.candidate;
  return (
    <span className="library-tile-metadata">
      <small className="library-candidate-id">{shortId("C", resultId)}</small>
      <small className="library-candidate-meta">
        {origin} · {width}×{height}
      </small>
      <span
        className="library-candidate-status"
        data-used={
          !item.aside &&
          item.usedIn !== undefined &&
          (imported || !item.waiting)
        }
        data-aside={item.aside || undefined}
      >
        {candidateStatus(item, imported)}
      </span>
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

function hasRevisionChip(item: LibraryItem) {
  return item.kind === "revision" && (item.ordinal ?? 1) > 1;
}

/** Characters on one of the two label lines below the ledge. */
function nameBudget(item: LibraryItem, tileWidth?: number) {
  return labelBudget(tileWidth, hasRevisionChip(item));
}

function TileLabel({
  item,
  said,
  tileWidth,
}: {
  item: LibraryItem;
  said?: string;
  tileWidth?: number;
}) {
  // Shelf names take two lines below the ledge; Candidate cards wrap freely.
  const shown =
    item.kind === "revision"
      ? middleEllipsis(
          nameOnShelf(item.name, said),
          nameBudget(item, tileWidth) * 2
        )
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
      {hasRevisionChip(item) && item.kind === "revision" && (
        <small>R{item.ordinal}</small>
      )}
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
  said,
  tileWidth,
  imported = false,
}: ShelfProps & {
  item: LibraryItem;
  fit?: number;
  /** The start of the name, when the shelf's title says it. */
  said?: string;
  tileWidth?: number;
  imported?: boolean;
}) {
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
  const openOnEnter = (event: KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault();
      open();
    }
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
        onKeyDown={openOnEnter}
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
      // One Tab stop for the shelves; the arrow keys move between tiles.
      tabIndex={selectedId === undefined || selected ? 0 : -1}
      onClick={select}
      onDoubleClick={open}
      onKeyDown={(event) => {
        navigateTiles(event);
        openOnEnter(event);
      }}
    >
      {thumbnail}
      <TileLabel item={item} said={said} tileWidth={tileWidth} />
      {revision && (
        <span id={sizeId} className="library-shelf-size" aria-hidden="true">
          {width} × {height} px
        </span>
      )}
      {issue !== undefined && (
        <span className="sr-only"> · Preview unavailable</span>
      )}
      {!revision && <CandidateTileDetails item={item} imported={imported} />}
    </Button>
  );
}

interface ShelfSection {
  key: LibraryShelfKey;
  name: string;
  /** What the names of its pictures start with and its title says. */
  said?: string;
  items: LibraryItem[];
}

/** What keeps an untagged picture with others: its UI kit, or the tilesets. */
function untaggedSet(item: LibraryItem) {
  if (item.kind !== "revision") {
    return null;
  }
  return item.entry.tileset === true
    ? "tilesets"
    : (item.entry.uiKit?.kitId ?? item.view?.characterAssetId ?? null);
}

function untaggedName(item: LibraryItem | undefined, tagged: boolean) {
  if (item?.kind === "revision") {
    if (item.entry.tileset === true) {
      return "Tilesets";
    }
    if (item.entry.uiKit) {
      return `${item.entry.uiKit.name} · UI kit`;
    }
    if (item.view) {
      return `${item.view.characterName} · Views`;
    }
  }
  return tagged ? "Untagged" : "Images";
}

/** What the title of an untagged shelf already says about each picture. */
function untaggedSaid(item: LibraryItem | undefined) {
  const revision =
    item?.kind === "revision" && item.entry.tileset !== true ? item : undefined;
  return revision?.entry.uiKit
    ? `${revision.entry.uiKit.name} · `
    : revision?.view && `${revision.view.characterName}, `;
}

export function shelfSections(
  group: GalleryGroup,
  organizeByTag: boolean,
  tag: string | undefined,
  tagOptions: readonly string[]
): ShelfSection[] {
  if (!organizeByTag) {
    return [
      {
        key: { groupId: group.id },
        name: tag ?? group.name,
        items: group.items,
      },
    ];
  }
  const names = new Map(tagOptions.map((name) => [name.toLowerCase(), name]));
  const shelves = Map.groupBy(group.items, (item) =>
    item.kind === "revision" ? (item.tags?.[0]?.toLowerCase() ?? null) : null
  );
  const untagged = shelves.get(null) ?? [];
  shelves.delete(null);
  const tagged = [...shelves]
    .map(([key, items]) => ({
      key: { groupId: group.id, tag: key },
      name: names.get(key ?? "") ?? key ?? "",
      items,
    }))
    .toSorted((first, second) => first.name.localeCompare(second.name));
  const sets = Map.groupBy(untagged, untaggedSet);
  return [
    ...tagged,
    ...[...sets]
      .toSorted(
        ([first], [second]) => Number(first !== null) - Number(second !== null)
      )
      .map(([set, items]) => ({
        key: { groupId: group.id, tag: null, set },
        name: untaggedName(items[0], tagged.length > 0),
        said: untaggedSaid(items[0]),
        items,
      })),
  ];
}

const SHELF_HEIGHT = 96;

function itemFit(item: LibraryItem) {
  const { width, height } = item.candidate;
  return SHELF_HEIGHT / Math.max(1, width, height);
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
const SECTION_GAP = 20;
const SHELF_INSET = 14;
const SHELF_LABEL_LINE = 18;
const WIDE_LETTERS = 0.75;

function shelfRowStyle(labelLines: number) {
  return {
    gap: SHELF_GAP,
    "--shelf-inset": `${SHELF_INSET}px`,
    "--shelf-size-height": `${SHELF_SIZE_HEIGHT}px`,
    "--shelf-label-height": `${labelLines * SHELF_LABEL_LINE + 6}px`,
    "--shelf-label-lines": labelLines,
  } satisfies CSSProperties &
    Record<
      "--shelf-inset" | "--shelf-size-height" | "--shelf-label-height",
      string
    > &
    Record<"--shelf-label-lines", number>;
}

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

function emptyRow() {
  return {
    items: [] as LibraryItem[],
    imageHeight: 0,
    width: 0,
    labelLines: 1,
  };
}

function packShelf(
  { items, said }: Pick<ShelfSection, "items" | "said">,
  width: number,
  zoom: ShelfProps["zoom"],
  fit: (item: LibraryItem) => number | undefined,
  maxRows: number
) {
  const rows: ReturnType<typeof emptyRow>[] = [];
  let row = emptyRow();
  for (const item of items) {
    const tile = shelfDimensions(item, zoom, fit(item));
    if (row.items.length > 0 && row.width + SHELF_GAP + tile.width > width) {
      rows.push(row);
      if (rows.length >= maxRows) {
        return { rows, overflow: true };
      }
      row = emptyRow();
    }
    row.width += (row.items.length > 0 ? SHELF_GAP : 0) + tile.width;
    row.imageHeight = Math.max(row.imageHeight, tile.height);
    row.items.push(item);
    // The budget counts average letters. A name of wide ones needs its second
    // line sooner, and one spare line costs less than covered text.
    if (
      graphemes(nameOnShelf(item.name, said)).length >
      Math.floor(nameBudget(item, tile.width) * WIDE_LETTERS)
    ) {
      row.labelLines = 2;
    }
  }
  if (row.items.length > 0) {
    rows.push(row);
  }
  return { rows, overflow: false };
}

function shelfRows({
  sections,
  showAll,
  maxRows,
  onOpenShelf,
  width,
  props,
}: {
  sections: ShelfSection[];
  showAll: boolean;
  maxRows: number;
  onOpenShelf: (shelf: LibraryShelfKey) => void;
  width: number;
  props: ShelfProps;
}): TileRow[] {
  const fit = fitFor(props.zoom);
  const innerWidth = Math.max(1, width - 2 * SHELF_INSET);
  return sections.flatMap((shelf, index) => {
    const { rows: visible, overflow } = packShelf(
      shelf,
      innerWidth,
      props.zoom,
      fit,
      showAll ? Infinity : maxRows
    );
    const heading: TileRow = {
      key: `heading-${JSON.stringify(shelf.key)}`,
      height: index === 0 ? 30 : 30 + SECTION_GAP,
      items: [],
      render: () => (
        <div
          className="library-shelf-title"
          style={index === 0 ? undefined : { paddingBlockStart: SECTION_GAP }}
        >
          <h3>
            <span>{shelf.name}</span> <small>{shelf.items.length}</small>
          </h3>
          <span>{sizeRange(shelf.items)}</span>
          {overflow && (
            <Button
              variant="ghost"
              size={null}
              onClick={() => {
                onOpenShelf(shelf.key);
              }}
            >
              All {shelf.items.length} ›
            </Button>
          )}
        </div>
      ),
    };
    return [
      ...(showAll ? [] : [heading]),
      ...visible.map(
        ({ items, imageHeight, labelLines, width: cardsWidth }) => ({
          key: items[0].candidate.resultId,
          height:
            imageHeight +
            62 +
            (labelLines - 1) * SHELF_LABEL_LINE +
            SHELF_SIZE_HEIGHT,
          items,
          render: () => (
            <div
              className="library-shelf-row"
              style={shelfRowStyle(labelLines)}
            >
              {items.map((item) => (
                <Tile
                  key={item.candidate.resultId}
                  item={item}
                  {...props}
                  fit={fit(item)}
                  said={shelf.said}
                  tileWidth={shelfDimensions(item, props.zoom, fit(item)).width}
                />
              ))}
              <span
                className="library-shelf-ledge"
                style={{ width: Math.min(cardsWidth, innerWidth) }}
                aria-hidden="true"
              />
            </div>
          ),
        })
      ),
    ];
  });
}

function listCount({ items: { length }, name }: GalleryGroup) {
  const plural = name.replace(/^Approved assets$/u, "approved Assets");
  return `${length} ${length === 1 ? plural.replace(/s$/u, "") : plural}`;
}

export function GalleryShelf({
  group,
  sections,
  showAll,
  shared,
  onOpenShelf,
  zoom,
  ...rest
}: ShelfProps & {
  group: GalleryGroup;
  sections: ShelfSection[];
  showAll: boolean;
  /** Other shelves follow these, so a long one is cut to leave them room. */
  shared: boolean;
  onOpenShelf: (shelf: LibraryShelfKey) => void;
}) {
  const dpr = usePixelRatio();
  // Use the same CSS scale for row packing and the rendered thumbnail.
  const props: ShelfProps = {
    ...rest,
    zoom: zoom === "fit" ? zoom : zoom / dpr,
  };
  const { layout, selectedId, onOpen } = props;
  const selected = group.items.find(
    (item) => item.candidate.resultId === selectedId
  );
  const candidateCards = group.items[0]?.kind !== "revision";
  const list = layout === "list" && !candidateCards;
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
            <span aria-hidden="true">{listCount(group)}</span>
          </h2>
          <small className="library-list-hint">
            {selected ? "1 selected · " : ""}↑ ↓ navigate
          </small>
          <Button
            className="library-list-open"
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
                        imported={group.id === "imported"}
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
        rowsForWidth={(width) =>
          shelfRows({
            sections,
            showAll,
            maxRows: shared || sections.length > 1 ? 2 : Infinity,
            onOpenShelf,
            width,
            props,
          })
        }
      />
    </section>
  );
}
