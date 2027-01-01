import type { ReferenceSet } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@gameartcraft/ui/components/dialog";
import { Input } from "@gameartcraft/ui/components/input";
import { useVirtualizer } from "@tanstack/react-virtual";
import { CheckIcon, UploadIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { observeVisibleRect } from "../../../library/ui/gallery-viewport";
import type { LibraryItem } from "../../../library/ui/library-state";
import { fitsSet, holdsPicture } from "../reference-sets";
import { PictureView } from "./set-picture";

export interface PictureGroup {
  name: string;
  items: LibraryItem[];
}

const columns = 4;

type PickerRow =
  | { key: string; heading: string }
  | { key: string; group: string; items: LibraryItem[] };

function pickerRows(groups: readonly PictureGroup[]): PickerRow[] {
  return groups
    .filter(({ items }) => items.length > 0)
    .flatMap(({ name, items }) => [
      { key: name, heading: name },
      ...Array.from(
        { length: Math.ceil(items.length / columns) },
        (_, row) => ({
          key: `${name}-${row}`,
          group: name,
          items: items.slice(row * columns, (row + 1) * columns),
        })
      ),
    ]);
}

/** Each shown picture reads its file, so only the visible rows exist. */
function PictureRows({
  groups,
  renderItem,
}: {
  groups: readonly PictureGroup[];
  renderItem: (item: LibraryItem) => ReactNode;
}) {
  const [scroll, setScroll] = useState<HTMLDivElement | null>(null);
  const rows = pickerRows(groups);
  // oxlint-disable-next-line react/incompatible-library -- TanStack Virtual owns viewport subscriptions.
  const virtualizer = useVirtualizer({
    count: rows.length,
    getItemKey: (index) => rows[index].key,
    estimateSize: (index) => ("heading" in rows[index] ? 27 : 180),
    getScrollElement: () => scroll,
    overscan: 2,
    observeElementRect: observeVisibleRect,
  });
  return (
    <div
      ref={setScroll}
      className="-mx-1 min-h-0 flex-1 [scrollbar-width:thin] overflow-y-auto px-1 py-1"
    >
      <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map(({ key, index, start }) => {
          const row = rows[index];
          return (
            <div
              key={key}
              ref={virtualizer.measureElement}
              data-index={index}
              className="absolute inset-x-0"
              style={{ top: start }}
            >
              {"heading" in row ? (
                <h3 className="text-data text-workbench-text pb-2 leading-[19px] font-semibold">
                  {row.heading}
                </h3>
              ) : (
                <ul
                  aria-label={row.group}
                  className="grid grid-cols-4 gap-3 pb-4"
                >
                  {row.items.map(renderItem)}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PictureOption({
  item,
  held,
  picked,
  catalog,
  projectId,
  onToggle,
}: {
  item: LibraryItem;
  held: boolean;
  picked: boolean;
  catalog: CoreQueryUtils["library"];
  projectId: string;
  onToggle: () => void;
}) {
  return (
    <li>
      <Button
        variant="ghost"
        size={null}
        className="group/option rounded-card flex w-full flex-col items-stretch gap-1.5 text-left data-disabled:bg-transparent"
        aria-pressed={picked}
        disabled={held}
        focusableWhenDisabled
        onClick={onToggle}
      >
        <span className="rounded-card bg-workbench-preview border-workbench-border group-hover/option:border-workbench-border-strong group-aria-pressed/option:border-workbench-selection-light relative flex aspect-square items-center justify-center overflow-clip border group-aria-pressed/option:border-2 group-data-disabled/option:opacity-50">
          <PictureView
            picture={{
              item: {
                ...item.candidate,
                purpose: "style",
                revision: null,
                available: true,
              },
            }}
            catalog={catalog}
            projectId={projectId}
            edge={96}
          />
          {picked && (
            <CheckIcon
              aria-hidden="true"
              strokeWidth={2.6}
              className="text-workbench-on-selection bg-workbench-selection rounded-control absolute top-1.5 right-1.5 size-5 p-0.5"
            />
          )}
        </span>
        <span
          className="text-label line-clamp-2 leading-[18px] font-medium whitespace-normal"
          title={item.name}
        >
          {item.name}
        </span>{" "}
        {held && (
          <span className="text-caption text-workbench-label-text -mt-1.5 leading-4 font-normal">
            In this set
          </span>
        )}
      </Button>
    </li>
  );
}

function addLabel(count: number) {
  if (count === 0) {
    return "Add images";
  }
  return count === 1 ? "Add 1 image" : `Add ${count} images`;
}

function PicturePicker({
  set,
  groups,
  catalog,
  projectId,
  onAdd,
  onImport,
}: {
  set: ReferenceSet;
  groups: PictureGroup[];
  catalog: CoreQueryUtils["library"];
  projectId: string;
  onAdd: (items: LibraryItem[]) => void;
  onImport: () => void;
}) {
  const [picks, setPicks] = useState<LibraryItem[]>([]);
  const [search, setSearch] = useState("");
  const text = search.trim().toLowerCase();
  const matching = groups.map((group) => ({
    ...group,
    items: group.items.filter(({ name }) => name.toLowerCase().includes(text)),
  }));
  const total = matching.reduce((sum, { items }) => sum + items.length, 0);
  const empty = groups.every(({ items }) => items.length === 0);
  const fits = fitsSet(set, picks.length);
  return (
    <>
      <DialogHeader>
        <DialogTitle>Add images to {set.name}</DialogTitle>
        <DialogDescription>
          The set only points to them. Nothing becomes a new Asset.
        </DialogDescription>
      </DialogHeader>
      {!empty && (
        <Input
          type="search"
          aria-label="Search images"
          placeholder="Search images…"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
      )}
      {total === 0 ? (
        <p className="text-data text-workbench-muted-text py-8 text-center leading-5">
          {empty
            ? "Your Library has no images yet. Import a PNG to start."
            : `Nothing matches “${search.trim()}”.`}
        </p>
      ) : (
        <PictureRows
          groups={matching}
          renderItem={(item) => {
            const { resultId } = item.candidate;
            const picked = picks.some(
              ({ candidate }) => candidate.resultId === resultId
            );
            return (
              <PictureOption
                key={resultId}
                item={item}
                held={holdsPicture(set, item.candidate)}
                picked={picked}
                catalog={catalog}
                projectId={projectId}
                onToggle={() => {
                  setPicks(
                    picked
                      ? picks.filter(
                          ({ candidate }) => candidate.resultId !== resultId
                        )
                      : [...picks, item]
                  );
                }}
              />
            );
          }}
        />
      )}
      {!fits && (
        <p
          role="alert"
          className="text-label text-workbench-danger-soft leading-[18px]"
        >
          That is more than one set can hold. Pick fewer images.
        </p>
      )}
      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="secondary" size="compact" onClick={onImport}>
          <UploadIcon />
          PNG from disk…
        </Button>
        <Button
          size="compact"
          disabled={picks.length === 0 || !fits}
          onClick={() => {
            onAdd(picks);
          }}
        >
          {addLabel(picks.length)}
        </Button>
      </div>
    </>
  );
}

export function AddImageDialog({
  open,
  onClose,
  ...picker
}: Parameters<typeof PicturePicker>[0] & {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[min(680px,calc(100%-2rem))] w-[640px]">
        <PicturePicker {...picker} />
      </DialogContent>
    </Dialog>
  );
}
