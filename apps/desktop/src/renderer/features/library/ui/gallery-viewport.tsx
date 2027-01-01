import {
  defaultRangeExtractor,
  observeElementRect,
  useVirtualizer,
} from "@tanstack/react-virtual";
import type { Range, Virtualizer } from "@tanstack/react-virtual";
import { Toolbar } from "@ui-sdk/react/toolbar";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";

import type { LibraryItem } from "./library-state";

export interface TileRow {
  key: string;
  height: number;
  items: LibraryItem[];
  clipIds?: readonly string[];
  render: () => ReactNode;
  measured?: boolean;
}

function observeGallery(
  element: HTMLDivElement | null | undefined,
  scroll: HTMLDivElement | null | undefined,
  measure: (body: HTMLDivElement, scroller: HTMLDivElement) => void
): (() => void) | undefined {
  if (!element || !scroll || typeof ResizeObserver === "undefined") {
    return undefined;
  }
  const observer = new ResizeObserver(() => {
    measure(element, scroll);
  });
  // The sticky toolbar and active filter row can move the result origin.
  const observeChildren = () => {
    observer.disconnect();
    observer.observe(scroll);
    observer.observe(element);
    for (const child of scroll.children) {
      observer.observe(child);
    }
  };
  observeChildren();
  const children = new MutationObserver(observeChildren);
  children.observe(scroll, { childList: true });
  return () => {
    observer.disconnect();
    children.disconnect();
  };
}

function useGalleryViewport() {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [geometry, setGeometry] = useState({ width: 0, margin: 0 });
  const scroll = element?.closest<HTMLDivElement>(".library-gallery");

  const measure = useCallback(
    (body: HTMLDivElement, scroller: HTMLDivElement) => {
      const width = body.clientWidth;
      if (width > 0) {
        const margin =
          body.getBoundingClientRect().top -
          scroller.getBoundingClientRect().top +
          scroller.scrollTop;
        setGeometry((previous) =>
          previous.width === width && previous.margin === margin
            ? previous
            : { width, margin }
        );
      }
    },
    []
  );
  const ref = useCallback(
    (body: HTMLDivElement | null) => {
      const scroller = body?.closest<HTMLDivElement>(".library-gallery");
      if (body && scroller) {
        measure(body, scroller);
      }
      setElement(body);
    },
    [measure]
  );

  useLayoutEffect(
    () => observeGallery(element, scroll, measure),
    [element, measure, scroll]
  );

  return { ref, scroll, ...geometry };
}

/** Hidden views keep their last size. DOM environments without layout
 * observers still get an initial range. */
export function observeVisibleRect<T extends Element>(
  instance: Virtualizer<T, Element>,
  publish: (rect: { width: number; height: number }) => void
): (() => void) | undefined {
  if (typeof ResizeObserver === "undefined") {
    publish({ height: 768, width: 768 });
    return undefined;
  }
  return observeElementRect(instance, (rect) => {
    if (rect.height > 0) {
      publish(rect);
    }
  });
}

function useGalleryRows(
  rows: TileRow[],
  viewport: ReturnType<typeof useGalleryViewport>,
  retained: number[]
) {
  const getItemKey = useCallback((index: number) => rows[index].key, [rows]);
  const rangeExtractor = useCallback(
    (range: Range) =>
      [...new Set([...defaultRangeExtractor(range), ...retained])].toSorted(
        (a, b) => a - b
      ),
    [retained]
  );
  // oxlint-disable-next-line react/incompatible-library -- TanStack Virtual owns viewport subscriptions.
  return useVirtualizer({
    count: rows.length,
    getItemKey,
    estimateSize: (index) => rows[index].height,
    getScrollElement: () => viewport.scroll ?? null,
    scrollMargin: viewport.margin,
    overscan: 2,
    // Hidden tabs have no layout. Keep measured rows until they are visible again.
    measureElement: (element, entry, instance) => {
      const height =
        entry?.borderBoxSize[0]?.blockSize ??
        element.getBoundingClientRect().height;
      if (height > 0) {
        return height;
      }
      const row = rows[instance.indexFromElement(element)];
      return instance.itemSizeCache.get(row.key) ?? row.height;
    },
    rangeExtractor,
    observeElementRect: observeVisibleRect,
  });
}

export function VirtualTiles({
  rowsForWidth,
  selectedId,
  listItems,
}: {
  rowsForWidth: (width: number, focusItem: (id: string) => void) => TileRow[];
  selectedId?: string;
  listItems?: LibraryItem[];
}) {
  const viewport = useGalleryViewport();
  const [focusedKey, setFocusedKey] = useState<string>();
  const [focusId, setFocusId] = useState<string>();
  const rows = useMemo(
    () => rowsForWidth(viewport.width || 768, setFocusId),
    [rowsForWidth, viewport.width]
  );
  const retained = useMemo(() => {
    const resultRow = (id: string | undefined) =>
      id === undefined
        ? -1
        : rows.findIndex(
            ({ items, clipIds }) =>
              clipIds?.includes(id) === true ||
              items.some((item) => item.candidate.resultId === id)
          );
    return [
      rows.findIndex(({ key }) => key === focusedKey),
      resultRow(focusId),
      resultRow(selectedId),
    ].filter((index) => index >= 0);
  }, [focusId, focusedKey, rows, selectedId]);
  const virtualizer = useGalleryRows(rows, viewport, retained);

  useLayoutEffect(() => {
    if (focusId !== undefined) {
      document
        .querySelector<HTMLButtonElement>(`#library-result-${focusId}`)
        ?.focus();
    }
  }, [focusId]);

  const navigateList = (event: KeyboardEvent) => {
    const { target } = event;
    if (
      !(target instanceof HTMLButtonElement) ||
      !target.matches(".library-list-row") ||
      listItems === undefined ||
      !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)
    ) {
      return;
    }
    const index = listItems.findIndex(
      (item) => item.candidate.resultId === target.title
    );
    if (index === -1) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    let next = 0;
    if (event.key === "End") {
      next = listItems.length - 1;
    } else if (event.key !== "Home") {
      const offset = event.key === "ArrowDown" ? 1 : -1;
      next = (index + offset + listItems.length) % listItems.length;
    }
    if (next !== index) {
      setFocusId(listItems[next].candidate.resultId);
    }
  };

  const rendered = (
    <div
      ref={viewport.ref}
      className="library-virtual-rows"
      style={{ height: virtualizer.getTotalSize() }}
      onFocusCapture={(event) => {
        if (event.target.id === `library-result-${focusId}`) {
          setFocusId(undefined);
        }
        setFocusedKey(
          event.target.closest<HTMLElement>("[data-gallery-row]")?.dataset
            .galleryRow
        );
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocusedKey(undefined);
        }
      }}
    >
      {virtualizer.getVirtualItems().map((row) => (
        <div
          className="library-virtual-row"
          key={row.key}
          data-gallery-row={rows[row.index].key}
          data-index={row.index}
          ref={
            rows[row.index].measured === true
              ? virtualizer.measureElement
              : undefined
          }
          style={{ top: row.start - viewport.margin }}
        >
          {rows[row.index].render()}
        </div>
      ))}
    </div>
  );

  return listItems === undefined ? (
    rendered
  ) : (
    <Toolbar
      className="library-list"
      orientation="vertical"
      aria-label="Library results"
      onKeyDownCapture={navigateList}
    >
      {rendered}
    </Toolbar>
  );
}
