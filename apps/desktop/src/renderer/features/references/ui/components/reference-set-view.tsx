import type { ReferenceSet } from "@gameartcraft/contracts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@gameartcraft/ui/components/alert";
import { Button } from "@gameartcraft/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import { cn } from "@gameartcraft/ui/lib/utils";
import { ChevronDownIcon, FileWarningIcon, PlusIcon } from "lucide-react";
import { useState } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import type { LibraryItem } from "../../../library/ui/library-state";
import { referenceErrorMessage } from "../reference-sets";
import type { ReferenceSetsModel } from "../reference-sets";
import { AddImageDialog } from "./add-image-dialog";
import type { PictureGroup } from "./add-image-dialog";
import { purposeOrder, purposes, PurposeSwatch } from "./purpose";
import { ReferenceSetInspector } from "./reference-set-inspector";
import { PictureView, setPicture } from "./set-picture";
import type { SetPicture } from "./set-picture";

function PictureCard({
  picture,
  selected,
  catalog,
  projectId,
  onSelect,
  onPurpose,
}: {
  picture: SetPicture;
  selected: boolean;
  catalog: CoreQueryUtils["library"];
  projectId: string;
  onSelect: () => void;
  onPurpose: (purpose: SetPicture["item"]["purpose"]) => void;
}) {
  const { item, name, code } = picture;
  const { label } = purposes[item.purpose];
  return (
    <li className="flex min-w-0 flex-col gap-1.5">
      <div
        className={cn(
          "rounded-card bg-workbench-preview border-workbench-border has-[>button:focus-visible]:ring-workbench-focus relative h-[296px] border has-[>button:focus-visible]:ring-2",
          selected && "border-workbench-selection-light border-2"
        )}
      >
        <Button
          id={`reference-picture-${item.resultId}`}
          variant="ghost"
          size={null}
          className="rounded-control flex size-full overflow-clip focus-visible:ring-0 focus-visible:ring-offset-0"
          aria-label={item.available ? name : `${name}, unavailable`}
          aria-pressed={selected}
          onClick={onSelect}
        >
          <PictureView
            picture={picture}
            catalog={catalog}
            projectId={projectId}
            edge={256}
          />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size={null}
                className="rounded-control bg-workbench-panel border-pixel-edge text-label hover:bg-workbench-panel-hover absolute top-3 left-3 h-7 gap-1.5 border px-2.5 leading-[18px]"
                aria-label={`Purpose of ${name}: ${label}`}
              />
            }
          >
            <PurposeSwatch purpose={item.purpose} className="size-[9px]" />
            {label}
            <ChevronDownIcon
              aria-hidden="true"
              className="text-workbench-label-text size-[13px]"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-44">
            <DropdownMenuRadioGroup
              value={item.purpose}
              onValueChange={(value) => {
                const next = purposeOrder.find((purpose) => purpose === value);
                if (next !== undefined) {
                  onPurpose(next);
                }
              }}
            >
              {purposeOrder.map((purpose) => (
                <DropdownMenuRadioItem
                  key={purpose}
                  value={purpose}
                  closeOnClick
                >
                  <PurposeSwatch purpose={purpose} className="size-[9px]" />
                  {purposes[purpose].label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex items-center justify-between gap-2">
        <h2
          className="text-workbench-text truncate text-[17px] leading-6 font-semibold"
          title={name}
        >
          {name}
        </h2>
        <span className="text-label text-workbench-label-text shrink-0 font-mono leading-[18px]">
          {code}
        </span>
      </div>
    </li>
  );
}

function setSummary(count: number) {
  if (count === 0) {
    return "No images yet.";
  }
  return count === 1
    ? "1 image to draw from. It has a job."
    : `${count} images to draw from. Each one has a job.`;
}

function SaveFailure({ save }: Pick<ReferenceSetsModel, "save">) {
  return (
    <Alert variant="destructive">
      <FileWarningIcon aria-hidden="true" />
      <AlertTitle>The change is not saved</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>
          {referenceErrorMessage(save.error)} The set shows what was saved last.
        </span>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            if (save.variables) {
              save.mutate(save.variables);
            }
          }}
        >
          Retry
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function SetMessage({
  title,
  detail,
  action,
  onAction,
}: {
  title: string;
  detail: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="library-empty">
      <h2>{title}</h2>
      <p>{detail}</p>
      <div className="library-empty-actions">
        <Button size="compact" onClick={onAction}>
          {action}
        </Button>
      </div>
    </div>
  );
}

interface ReferenceSetViewProps {
  model: ReferenceSetsModel;
  setId: string;
  catalog: CoreQueryUtils["library"];
  projectId: string;
  /** False until the Library can name its pictures. */
  ready: boolean;
  library: readonly LibraryItem[];
  groups: PictureGroup[];
  search: string;
  selectedId: string | undefined;
  importing: boolean;
  importFailed: boolean;
  onSelect: (resultId: string) => void;
  onClearSearch: () => void;
  onImport: () => void;
  onUse?: (setId: string) => void;
  onLeave: () => void;
}

function OpenSet({
  set,
  sets,
  ...props
}: Omit<ReferenceSetViewProps, "setId" | "ready" | "onLeave"> & {
  set: ReferenceSet;
  sets: readonly ReferenceSet[];
}) {
  const { model, catalog, projectId, search, onSelect, onUse } = props;
  const { save } = model;
  const [adding, setAdding] = useState(false);
  const text = search.trim().toLowerCase();
  const pictures = set.items.map((item) => setPicture(item, props.library));
  const shown = pictures.filter(({ name, code }) =>
    `${name} ${code}`.toLowerCase().includes(text)
  );
  const selected =
    shown.find(({ item }) => item.resultId === props.selectedId) ?? shown.at(0);
  const saving = save.variables?.editingId === set.id ? save : undefined;
  const asked = saving?.isPending === true ? saving.variables.items.length : 0;
  const openPicker = () => {
    setAdding(true);
  };
  return (
    <>
      <div className="reference-set-content">
        <header className="flex flex-wrap items-center gap-2">
          <div className="mr-auto min-w-0">
            <h1
              id="library-gallery-title"
              tabIndex={-1}
              className="text-heading-compact text-workbench-text truncate leading-7 font-semibold outline-none"
              title={set.name}
            >
              {set.name}
            </h1>
            <p className="text-data text-workbench-muted-text leading-[19px]">
              {setSummary(set.items.length)}
            </p>
          </div>
          <Button
            variant="secondary"
            className="text-data h-10 px-4 leading-[18px] has-[>svg:first-child]:pl-4 [&_svg]:size-4!"
            data-import-trigger="reference-set"
            disabled={props.importing || asked > set.items.length}
            focusableWhenDisabled
            onClick={openPicker}
          >
            <PlusIcon aria-hidden="true" />
            {asked > set.items.length ? "Adding…" : "Add image"}
          </Button>
          {onUse && (
            <Button
              className="text-data h-10 px-4 leading-[18px]"
              disabled={!set.items.some(({ available }) => available)}
              focusableWhenDisabled
              onClick={() => {
                onUse(set.id);
              }}
            >
              Use in Generate
            </Button>
          )}
        </header>
        {saving?.isError === true && <SaveFailure save={save} />}
        {props.importFailed && (
          <p
            role="alert"
            className="text-label text-workbench-danger-soft leading-[18px]"
          >
            Could not select a PNG. Try again.
          </p>
        )}
        {set.items.length === 0 && (
          <SetMessage
            title="This set is empty"
            detail="Add images from your Library or a PNG from disk, then say what Codex should take from each one."
            action="Add the first image"
            onAction={openPicker}
          />
        )}
        {set.items.length > 0 && shown.length === 0 && (
          <SetMessage
            title="No matching images"
            detail={`Nothing in ${set.name} matches “${search.trim()}”.`}
            action="Clear search"
            onAction={props.onClearSearch}
          />
        )}
        {shown.length > 0 && (
          <ul
            aria-label={`Images in ${set.name}`}
            className="reference-set-grid"
          >
            {shown.map((picture) => {
              const { resultId } = picture.item;
              return (
                <PictureCard
                  key={resultId}
                  picture={picture}
                  selected={picture === selected}
                  catalog={catalog}
                  projectId={projectId}
                  onSelect={() => {
                    onSelect(resultId);
                  }}
                  onPurpose={(purpose) => {
                    model.setPurpose(set.id, { resultId, purpose });
                  }}
                />
              );
            })}
          </ul>
        )}
      </div>
      {selected && (
        <ReferenceSetInspector
          picture={selected}
          otherSets={sets.flatMap((other) =>
            other.id !== set.id &&
            other.items.some(
              ({ resultId }) => resultId === selected.item.resultId
            )
              ? [other.name]
              : []
          )}
          catalog={catalog}
          projectId={projectId}
          onPurpose={(purpose) => {
            model.setPurpose(set.id, {
              resultId: selected.item.resultId,
              purpose,
            });
          }}
          onRemove={() => {
            const at = shown.indexOf(selected);
            const rest = shown.filter((picture) => picture !== selected);
            const next = rest.at(Math.min(at, rest.length - 1));
            model.removePicture(set.id, selected.item.resultId);
            if (next) {
              onSelect(next.item.resultId);
            } else {
              document
                .querySelector<HTMLElement>("#library-gallery-title")
                ?.focus();
            }
          }}
        />
      )}
      <AddImageDialog
        open={adding}
        onClose={() => {
          setAdding(false);
        }}
        set={set}
        groups={props.groups}
        catalog={catalog}
        projectId={projectId}
        onAdd={(items) => {
          setAdding(false);
          model.add(
            set.id,
            items.map(({ candidate }) => candidate)
          );
          const [first] = items;
          if (first !== undefined) {
            onSelect(first.candidate.resultId);
          }
        }}
        onImport={() => {
          setAdding(false);
          props.onImport();
        }}
      />
    </>
  );
}

/** One Reference Set in the Library: its pictures and what each one is for. */
export function ReferenceSetView({
  setId,
  ready,
  onLeave,
  ...props
}: ReferenceSetViewProps) {
  const { list, sets } = props.model;
  const set = sets?.find(({ id }) => id === setId);
  if (set && sets && ready) {
    return (
      <section className="reference-set-view" aria-label={set.name}>
        <OpenSet key={setId} set={set} sets={sets} {...props} />
      </section>
    );
  }
  return (
    <section className="reference-set-view" aria-label="Reference Set">
      <div className="reference-set-content">
        {sets === undefined || set ? (
          <output className="library-empty">
            <h2>
              {list.isError ? "Reference Sets unavailable" : "Opening the set"}
            </h2>
          </output>
        ) : (
          <SetMessage
            title="This set is gone"
            detail="It was deleted or its file can’t be read. Its images are still in your project."
            action="View all assets"
            onAction={onLeave}
          />
        )}
      </div>
    </section>
  );
}
