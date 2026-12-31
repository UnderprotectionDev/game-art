import { referenceErrors } from "@gameartcraft/contracts";
import type { ReferenceSet, ReferenceSetItem } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@gameartcraft/ui/components/tooltip";
import { cn } from "@gameartcraft/ui/lib/utils";
import { Check } from "lucide-react";
import { useId } from "react";
import type { ReactNode } from "react";

import {
  damagedSets,
  SetMenu,
} from "../../../references/ui/components/reference-shelf";
import { referenceErrorMessage } from "../../../references/ui/reference-sets";
import type { ReferenceSetsModel } from "../../../references/ui/reference-sets";
import type {
  ReferencePicture,
  ReferencePictures,
} from "../../../references/ui/use-reference-pictures";
import type { EffectDraft } from "./effect-draft";
import { sentParts, withPart } from "./effect-draft";
import { partRoles, RoleSwatch } from "./part-role";

function AddButton({
  item,
  name,
  blocked,
  disabled,
  onAdd,
}: {
  item: ReferenceSetItem;
  name: string;
  /** Why it can't be added now. */
  blocked?: string;
  disabled: boolean;
  onAdd: () => void;
}) {
  const reasonId = useId();
  const button = {
    type: "button",
    variant: "secondary",
    "data-add": item.resultId,
    "aria-label": `Add ${name}`,
    className: "text-label h-8 gap-2 px-3.5",
  } as const;
  if (blocked === undefined) {
    return (
      <Button {...button} disabled={disabled} onClick={onAdd}>
        Add
      </Button>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            {...button}
            disabled
            focusableWhenDisabled
            aria-describedby={reasonId}
            // The reason shows on hover too.
            className={cn(
              button.className,
              "data-disabled:pointer-events-auto"
            )}
          />
        }
      >
        Add
        <span id={reasonId} hidden>
          {blocked}
        </span>
      </TooltipTrigger>
      <TooltipContent>{blocked}</TooltipContent>
    </Tooltip>
  );
}

function ShelfCard({
  item,
  picture,
  draft,
  setId,
  disabled,
  onAdd,
}: {
  item: ReferenceSetItem;
  picture: ReferencePicture;
  draft: EffectDraft;
  setId: string;
  disabled: boolean;
  onAdd: () => void;
}) {
  const { resultId } = item;
  const goes = sentParts(draft).some((part) => part.resultId === resultId);
  const role =
    draft.parts.find((part) => part.resultId === resultId)?.role ?? item.part;
  let blocked: string | undefined;
  if (withPart(draft.parts, setId, item) === null) {
    blocked =
      draft.mode === "text"
        ? "Three parts are kept. Switch to From reference to take one out."
        : "Three parts fit in one image. Take one out first.";
  }
  let status: ReactNode = (
    <AddButton
      item={item}
      name={picture.name}
      blocked={blocked}
      disabled={disabled}
      onAdd={onAdd}
    />
  );
  if (goes) {
    status = (
      <span className="text-label text-workbench-success flex shrink-0 items-center gap-[5px] leading-[17px] font-semibold">
        <Check size={13} strokeWidth={3} aria-hidden="true" />
        Will go
      </span>
    );
  } else if (picture.missing) {
    status = (
      <span className="text-label text-workbench-danger-soft shrink-0 leading-[17px] font-semibold">
        Missing
      </span>
    );
  }
  return (
    <li className="bg-workbench-surface-quiet border-workbench-border rounded-card flex min-w-[240px] flex-1 items-center gap-3 border py-2.5 pr-3 pl-2.5">
      <span className="bg-canvas-checker-dark flex size-16 shrink-0 items-center justify-center overflow-clip rounded-[5px]">
        {picture.src !== undefined && (
          <img
            src={picture.src}
            alt=""
            className="size-16 object-contain [image-rendering:pixelated]"
          />
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <strong
          title={picture.name}
          className="text-data text-workbench-text truncate leading-[18px] font-semibold"
        >
          {picture.name}
        </strong>
        <span className="text-label text-workbench-muted-text flex items-center gap-1.5 leading-[17px]">
          {role && <RoleSwatch role={role} />}
          {role ? partRoles[role].label : "No role yet"}
        </span>
      </div>
      {status}
    </li>
  );
}

function shelfProblem(
  { list }: ReferenceSetsModel,
  current: ReferenceSet | undefined,
  chosen: boolean
) {
  if (list.isError) {
    return referenceErrors.READ_FAILED.message;
  }
  if (list.data === undefined) {
    return "Loading the Reference Set…";
  }
  if (current === undefined) {
    if (chosen) {
      return `${referenceErrors.RECORD_NOT_FOUND.message} Choose another set.`;
    }
    const damaged = list.data.damaged.length;
    return damaged === 0
      ? "No Reference Sets yet. Save pictures as a set in the Library."
      : `${damagedSets(damaged)}. The files stay unchanged in the project.`;
  }
  return current.items.length === 0
    ? "This set has no pictures yet. Add some in the Library."
    : undefined;
}

function Problem({
  failed,
  children,
  onRetry,
}: {
  failed: boolean;
  children: ReactNode;
  onRetry: () => void;
}) {
  return (
    <div className="text-label text-workbench-muted-text flex items-center gap-3 leading-[18px]">
      <p
        role={failed ? "alert" : "status"}
        className={cn(failed && "text-workbench-danger-soft")}
      >
        {children}
      </p>
      {failed && (
        <Button type="button" size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** The saved parts under the stage. */
export function EffectShelf({
  sets,
  current,
  pictures,
  draft,
  disabled,
  onSet,
  onAdd,
}: {
  sets: ReferenceSetsModel;
  current?: ReferenceSet;
  pictures: ReferencePictures;
  draft: EffectDraft;
  disabled: boolean;
  onSet: (setId: string) => void;
  onAdd: (item: ReferenceSetItem) => void;
}) {
  const { list, save } = sets;
  const problem = shelfProblem(sets, current, draft.setId !== undefined);
  return (
    <section
      aria-label="Reference Set"
      className="bg-workbench-sidebar border-pixel-edge flex shrink-0 flex-col gap-3 border-t px-7 pt-[18px] pb-[22px]"
    >
      <div className="flex h-5 min-w-0 items-center justify-between gap-4">
        {(list.data?.sets.length ?? 0) > 0 ? (
          <SetMenu
            small
            sets={list.data?.sets ?? []}
            damaged={list.data?.damaged.length ?? 0}
            current={current}
            disabled={disabled}
            onSet={onSet}
          />
        ) : (
          <h3 className="text-data text-workbench-muted-text leading-[18px]">
            Reference Set
          </h3>
        )}
        {problem === undefined && (
          <p className="text-label text-workbench-muted-text leading-[17px]">
            {draft.mode === "text"
              ? "Adding one switches to From reference."
              : "Saved in this project. The parts stay unchanged."}
          </p>
        )}
      </div>
      {save.isError && (
        <Problem
          failed
          onRetry={() => {
            save.mutate(save.variables);
          }}
        >
          The role is not saved in the set. {referenceErrorMessage(save.error)}
        </Problem>
      )}
      {problem !== undefined && (
        <Problem
          failed={list.isError}
          onRetry={() => {
            void list.refetch();
          }}
        >
          {problem}
        </Problem>
      )}
      {current && current.items.length > 0 && (
        <ul
          aria-label={`Parts in ${current.name}`}
          className="-m-1 flex items-stretch gap-3 overflow-x-auto p-1 max-[850px]:flex-wrap"
        >
          {current.items.flatMap((item) => {
            const picture = pictures.get(item.resultId);
            return picture === undefined
              ? []
              : [
                  <ShelfCard
                    key={item.resultId}
                    item={item}
                    picture={picture}
                    draft={draft}
                    setId={current.id}
                    disabled={disabled}
                    onAdd={() => {
                      onAdd(item);
                    }}
                  />,
                ];
          })}
        </ul>
      )}
    </section>
  );
}
