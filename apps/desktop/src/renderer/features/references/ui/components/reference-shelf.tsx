import type {
  JobReferences,
  ReferenceSet,
  ReferenceSetItem,
  ReferenceSetList,
} from "@gameartcraft/contracts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import { cn } from "@gameartcraft/ui/lib/utils";
import { ArrowLeftRight, Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

import {
  addPicture,
  referenceMode,
  shelfOrder,
  swapPicture,
} from "../reference-picks";
import type {
  ReferencePicture,
  ReferencePictures,
} from "../use-reference-pictures";
import { PurposeSwatch, purposes } from "./purpose";

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-workbench-focus";
const notes = {
  ready: "Saved in this project. Changes above are for this generation only.",
  choice: "Saved in this project. Nothing was removed.",
  over: "Taking one out here keeps it in the set.",
};

export function damagedSets(count: number) {
  return `${count} ${count === 1 ? "set" : "sets"} can't be read`;
}

export function SetMenu({
  sets,
  damaged,
  current,
  disabled,
  onSet,
  onLeave,
  small = false,
}: {
  sets: readonly ReferenceSet[];
  damaged: number;
  current?: ReferenceSet;
  disabled: boolean;
  onSet: (setId: string) => void;
  /** Goes back to one approved Revision, where that is offered. */
  onLeave?: () => void;
  small?: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        className={cn(
          "rounded-control flex min-w-0 items-center gap-2",
          focusRing
        )}
      >
        <span
          className={cn(
            "text-data shrink-0",
            small
              ? "text-workbench-muted-text leading-[18px]"
              : "text-workbench-label-text leading-[19px]"
          )}
        >
          Reference Set
        </span>
        <span
          className={cn(
            "text-workbench-text truncate font-semibold",
            small ? "text-body leading-5" : "text-subhead leading-doc-body"
          )}
        >
          {current?.name ?? "Choose a set"}
        </span>
        <ChevronDown
          size={small ? 12 : 15}
          className="text-workbench-label-text shrink-0"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" className="w-72">
        <DropdownMenuRadioGroup
          aria-label="Reference Set"
          value={current?.id ?? ""}
          onValueChange={(value) => {
            onSet(String(value));
          }}
        >
          {sets.map((set) => (
            <DropdownMenuRadioItem key={set.id} value={set.id} closeOnClick>
              <span className="truncate">{set.name}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {damaged > 0 && (
          <DropdownMenuItem disabled>{damagedSets(damaged)}</DropdownMenuItem>
        )}
        {onLeave && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onLeave}>
              Use one approved Revision
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Brings a picture that stays in the set into this generation. */
function UseMenu({
  item,
  name,
  picks,
  pictures,
  limit,
  onChange,
  ...trigger
}: {
  item: ReferenceSetItem;
  name: string;
  picks: JobReferences;
  pictures: ReferencePictures;
  limit: number;
  disabled: boolean;
  onChange: (picks: JobReferences) => void;
  className: string;
  "aria-label"?: string;
  children: ReactNode;
}) {
  const choice = referenceMode(picks, limit) === "choice";
  const room = picks.sent.length < limit;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger {...trigger} />
      <DropdownMenuContent side="top" align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="truncate">Use {name}</span>
          </DropdownMenuLabel>
          {(choice ? [...picks.sent, ...picks.kept] : picks.sent).map((out) => (
            <DropdownMenuItem
              key={out.resultId}
              onClick={() => {
                onChange(
                  swapPicture(picks, out.resultId, {
                    ...item,
                    expectedSha256: item.sha256,
                  })
                );
              }}
            >
              <PurposeSwatch purpose={out.purpose} />
              <span className="truncate">
                Swap for {pictures.get(out.resultId)?.name}
              </span>
            </DropdownMenuItem>
          ))}
          {limit > 1 && (
            <DropdownMenuItem
              onClick={() => {
                onChange(
                  addPicture(picks, { ...item, expectedSha256: item.sha256 })
                );
              }}
            >
              {room ? "Add to this generation" : "Add without swapping"}
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function shelfStatus(
  item: ReferenceSetItem,
  picture: ReferencePicture,
  picks: JobReferences,
  limit: number
) {
  const mode = referenceMode(picks, limit);
  if (picks.sent.some(({ resultId }) => resultId === item.resultId)) {
    return mode === "over" ? "Picked" : "Will go";
  }
  if (picture.missing) {
    return "Missing";
  }
  // One picture over the limit has to be settled before another is added.
  if (
    mode === "over" ||
    (mode === "choice" &&
      picks.kept.some(({ resultId }) => resultId === item.resultId))
  ) {
    return "Stays here";
  }
  return "free";
}

function ShelfPicture({ picture }: { picture: ReferencePicture }) {
  return (
    picture.src !== undefined && (
      <img
        src={picture.src}
        alt=""
        className="size-[67.2px] shrink-0 object-contain [image-rendering:pixelated]"
      />
    )
  );
}

interface EntryProps {
  item: ReferenceSetItem;
  picture: ReferencePicture;
  picks: JobReferences;
  pictures: ReferencePictures;
  limit: number;
  disabled: boolean;
  onChange: (picks: JobReferences) => void;
}

function ShelfRow({ wide, ...props }: EntryProps & { wide: boolean }) {
  const { item, picture, picks, limit } = props;
  const status = shelfStatus(item, picture, picks, limit);
  const choice = referenceMode(picks, limit) === "choice";
  const full = picks.sent.length >= limit;
  return (
    <li
      className={cn(
        "bg-workbench-surface-quiet border-workbench-border rounded-card flex shrink-0 items-center gap-2.5 border py-2.5 pr-3 pl-2.5",
        wide ? "w-[330px]" : "w-[300px]"
      )}
    >
      <span className="border-pixel-edge rounded-control flex size-[72px] shrink-0 items-center justify-center overflow-clip border [background:repeating-conic-gradient(var(--color-canvas-checker-dark)_0_25%,var(--color-canvas-checker-dark-alt)_0_50%)_0_0/8px_8px]">
        <ShelfPicture picture={picture} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <strong
          title={picture.name}
          className="text-body text-workbench-text truncate leading-[21px] font-semibold"
        >
          {picture.name}
        </strong>
        <span className="text-label text-workbench-muted-text flex items-center gap-1.5 leading-[18px]">
          <PurposeSwatch purpose={item.purpose} />
          {purposes[item.purpose].label}
        </span>
      </div>
      {status === "free" ? (
        <UseMenu
          {...props}
          name={picture.name}
          className={
            choice
              ? cn(
                  "text-label text-workbench-label-text hover:text-workbench-text rounded-control leading-[18px] font-medium",
                  focusRing
                )
              : cn(
                  "bg-workbench-control border-pixel-edge rounded-button text-data text-workbench-text shadow-raised-sm hover:bg-workbench-utility-hover disabled:bg-workbench-utility-disabled disabled:text-workbench-utility-disabled-text flex h-8 shrink-0 items-center gap-2 border px-4 leading-[18px] font-semibold disabled:shadow-none",
                  focusRing
                )
          }
        >
          {choice ? (
            "Stays here"
          ) : (
            <>
              {full && <ArrowLeftRight size={16} aria-hidden="true" />}
              {full ? "Swap for…" : "Add…"}
            </>
          )}
          <span className="sr-only">, {picture.name}</span>
        </UseMenu>
      ) : (
        <span
          className={cn(
            "text-label flex shrink-0 items-center gap-[5px] leading-[18px] font-medium",
            status === "Will go" && "text-workbench-success",
            status === "Missing" && "text-workbench-danger-soft",
            (status === "Picked" || status === "Stays here") &&
              "text-workbench-label-text"
          )}
        >
          {status === "Will go" && (
            <Check size={14} strokeWidth={2.8} aria-hidden="true" />
          )}
          {status}
        </span>
      )}
    </li>
  );
}

function ShelfTile(props: EntryProps) {
  const { item, picture, picks, limit } = props;
  const status = shelfStatus(item, picture, picks, limit);
  const label = `${picture.name}, ${purposes[item.purpose].label}`;
  const tile =
    "border-workbench-border-strong rounded-card flex h-[94px] w-[72px] items-center justify-center overflow-clip border border-dashed";
  return (
    <li className="shrink-0">
      {status === "free" ? (
        <UseMenu
          {...props}
          name={picture.name}
          aria-label={`${label}. Swap or add`}
          className={cn(tile, "hover:border-workbench-text", focusRing)}
        >
          <ShelfPicture picture={picture} />
        </UseMenu>
      ) : (
        <div
          title={`${label}. ${status}`}
          className={cn(
            tile,
            status === "Will go" && "border-workbench-success border-solid",
            status === "Missing" && "border-workbench-danger-soft"
          )}
        >
          <span className="sr-only">{`${label}. ${status}`}</span>
          <ShelfPicture picture={picture} />
        </div>
      )}
    </li>
  );
}

/** The saved set under the stage. Nothing here writes to it. */
export function ReferenceShelf({
  list,
  current,
  picks,
  pictures,
  limit,
  disabled,
  onChange,
  onSet,
  onLeave,
}: {
  list?: ReferenceSetList;
  current?: ReferenceSet;
  picks: JobReferences;
  pictures: ReferencePictures;
  limit: number;
  disabled: boolean;
  onChange: (picks: JobReferences) => void;
  onSet: (setId: string) => void;
  onLeave: () => void;
}) {
  const entries = shelfOrder(current?.items ?? []).items.flatMap((item) => {
    const picture = pictures.get(item.resultId);
    return picture === undefined
      ? []
      : [
          {
            item,
            picture,
            picks,
            pictures,
            limit,
            disabled,
            onChange,
          },
        ];
  });
  return (
    <section
      aria-label="Reference Set"
      className="bg-workbench-sidebar border-pixel-edge flex shrink-0 flex-col gap-3.5 border-t px-[30px] pt-5 pb-[22px]"
    >
      <div className="flex items-center justify-between gap-4">
        <SetMenu
          sets={list?.sets ?? []}
          damaged={list?.damaged.length ?? 0}
          current={current}
          disabled={disabled}
          onSet={onSet}
          onLeave={onLeave}
        />
        {current && (
          <p className="text-data text-workbench-muted-text leading-[19px]">
            {notes[referenceMode(picks, limit)]}
          </p>
        )}
      </div>
      {entries.length > 0 && (
        <ul className="-m-1 flex items-center gap-3 overflow-x-auto p-1">
          {entries.map((entry, index) =>
            index < 3 ? (
              <ShelfRow
                key={entry.item.resultId}
                {...entry}
                wide={index === 2}
              />
            ) : (
              <ShelfTile key={entry.item.resultId} {...entry} />
            )
          )}
        </ul>
      )}
    </section>
  );
}
