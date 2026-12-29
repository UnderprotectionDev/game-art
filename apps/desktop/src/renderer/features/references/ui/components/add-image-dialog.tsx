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
import { CheckIcon, UploadIcon } from "lucide-react";
import { useState } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import type { LibraryItem } from "../../../library/ui/library-state";
import { fitsSet, holdsPicture } from "../reference-sets";
import { PictureView } from "./set-picture";

export interface PictureGroup {
  name: string;
  items: LibraryItem[];
}

/** Each shown picture reads its file, so a large Library opens in steps. */
const step = 48;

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
          className="text-label truncate leading-[18px] font-medium"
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
  const [limit, setLimit] = useState(step);
  const text = search.trim().toLowerCase();
  const matching = groups.map((group) => ({
    ...group,
    items: group.items.filter(({ name }) => name.toLowerCase().includes(text)),
  }));
  const total = matching.reduce((sum, { items }) => sum + items.length, 0);
  const shown = matching
    .map((group, index) => {
      const before = matching
        .slice(0, index)
        .reduce((sum, { items }) => sum + items.length, 0);
      return {
        ...group,
        items: group.items.slice(0, Math.max(0, limit - before)),
      };
    })
    .filter(({ items }) => items.length > 0);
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
            setLimit(step);
          }}
        />
      )}
      <div className="-mx-1 flex min-h-0 flex-1 [scrollbar-width:thin] flex-col gap-5 overflow-y-auto px-1 py-1">
        {shown.map(({ name, items }) => (
          <section key={name} aria-label={name} className="flex flex-col gap-2">
            <h3 className="text-data text-workbench-text leading-[19px] font-semibold">
              {name}
            </h3>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-3">
              {items.map((item) => {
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
              })}
            </ul>
          </section>
        ))}
        {total > limit && (
          <Button
            variant="quiet"
            size="compact"
            className="self-center"
            onClick={() => {
              setLimit(limit + step);
            }}
          >
            Show more
          </Button>
        )}
        {total === 0 && (
          <p className="text-data text-workbench-muted-text py-8 text-center leading-5">
            {empty
              ? "Your Library has no images yet. Import a PNG to start."
              : `Nothing matches “${search.trim()}”.`}
          </p>
        )}
      </div>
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
