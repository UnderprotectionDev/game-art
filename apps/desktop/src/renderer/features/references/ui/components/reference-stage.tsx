import { referencePurposeSchema } from "@gameartcraft/contracts";
import type {
  JobReferences,
  PickedReference,
  ReferencePurpose,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import { cn } from "@gameartcraft/ui/lib/utils";
import { ArrowRight, Check, ChevronDown, Plus, X } from "lucide-react";
import { Fragment } from "react";
import type { ReactNode } from "react";

import {
  byPurpose,
  changePurpose,
  pairLabel,
  referenceMode,
  sendOnly,
  takeOut,
} from "../reference-picks";
import type {
  ReferencePicture,
  ReferencePictures,
} from "../use-reference-pictures";
import { PurposeSwatch, purposeOrder, purposes } from "./purpose";

type StageMode = ReturnType<typeof referenceMode>;

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-workbench-focus";

function stageCopy(
  mode: StageMode,
  picks: JobReferences,
  limit: number,
  missing: number
) {
  if (mode === "over") {
    return {
      title: "Take one image out",
      text: `Codex takes ${limit} images. Nothing is sent until you choose.`,
    };
  }
  if (missing > 0) {
    return {
      title: missing === 1 ? "One image is missing" : "Images are missing",
      text: "Swap it or take it out. Nothing is sent until then.",
    };
  }
  if (mode === "choice") {
    const other = picks.kept.length === 1 ? "one" : "ones";
    return {
      title: "Codex takes 1 image this time. Which one goes?",
      text: `Pick one, then describe what the other ${other} showed.`,
    };
  }
  return {
    title: "Will go to Codex",
    text: "Sent with your description when you generate.",
  };
}

function PurposeMenu({
  item,
  name,
  disabled,
  onChange,
}: {
  item: PickedReference;
  name: string;
  disabled: boolean;
  onChange: (purpose: ReferencePurpose) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        aria-label={`${purposes[item.purpose].label}: purpose of ${name}`}
        className={cn(
          "bg-workbench-panel border-pixel-edge rounded-control text-label text-workbench-text hover:bg-workbench-panel-hover absolute top-3 left-3 flex h-7 items-center gap-1.5 border px-2.5 leading-[18px] font-semibold",
          focusRing
        )}
      >
        <PurposeSwatch purpose={item.purpose} className="size-[9px]" />
        {purposes[item.purpose].label}
        <ChevronDown size={13} className="text-workbench-label-text" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-44">
        <DropdownMenuRadioGroup
          aria-label={`Purpose of ${name}`}
          value={item.purpose}
          onValueChange={(value) => {
            onChange(referencePurposeSchema.parse(value));
          }}
        >
          {purposeOrder.map((purpose) => (
            <DropdownMenuRadioItem key={purpose} value={purpose} closeOnClick>
              {purposes[purpose].label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PictureCard({
  item,
  picture,
  mode,
  small,
  goes,
  excess,
  disabled,
  caption,
  onPurpose,
  onSend,
  onRemove,
}: {
  item: PickedReference;
  picture: ReferencePicture;
  mode: StageMode;
  small: boolean;
  /** It is part of what Generate sends now. */
  goes: boolean;
  /** One image more than Codex takes. */
  excess: boolean;
  disabled: boolean;
  caption: string;
  onPurpose: (purpose: ReferencePurpose) => void;
  onSend: () => void;
  onRemove: () => void;
}) {
  const choice = mode === "choice";
  const frame = excess
    ? "border-2 border-workbench-danger-soft"
    : cn(
        "border-workbench-border border border-t-[3px]",
        purposes[item.purpose].edge
      );
  return (
    <li
      className={cn(
        "flex shrink-0 flex-col gap-1.5",
        small ? "w-[236px]" : "w-[300px] @max-[1060px]:w-[236px]"
      )}
    >
      <div
        className={cn(
          "bg-workbench-preview rounded-card relative flex shrink-0 items-center justify-center overflow-clip",
          small ? "h-[260px]" : "h-[324px] @max-[1060px]:h-[260px]",
          choice && goes ? "border-workbench-selection-light border-2" : frame
        )}
      >
        {picture.missing ? (
          <p
            role="alert"
            className="text-data text-workbench-danger-soft px-6 text-center leading-5"
          >
            This picture is missing or damaged. Check the project files.
          </p>
        ) : (
          picture.src !== undefined && (
            <img
              src={picture.src}
              alt={picture.name}
              className={cn(
                "shrink-0 object-contain [image-rendering:pixelated]",
                small
                  ? "size-[211.2px]"
                  : "size-[256px] @max-[1060px]:size-[211.2px]",
                choice && !goes && "opacity-55"
              )}
            />
          )
        )}
        {choice && (
          <button
            type="button"
            aria-pressed={goes}
            aria-label={`Send ${picture.name}`}
            disabled={disabled}
            onClick={onSend}
            className={cn(
              "rounded-card absolute inset-0 focus-visible:ring-inset",
              focusRing
            )}
          />
        )}
        <PurposeMenu
          item={item}
          name={picture.name}
          disabled={disabled}
          onChange={onPurpose}
        />
        {choice ? (
          <p
            className={cn(
              "text-data pointer-events-none absolute left-3.5 flex items-center gap-1.5 leading-[19px]",
              small ? "bottom-1.5" : "bottom-[21px] @max-[1060px]:bottom-1.5",
              goes
                ? "text-workbench-text font-semibold"
                : "text-workbench-muted-text font-medium"
            )}
          >
            {goes && <Check size={16} strokeWidth={2.8} aria-hidden="true" />}
            {goes ? "This one goes" : "Stays on this device"}
          </p>
        ) : (
          <button
            type="button"
            aria-label={`Take out ${picture.name}`}
            disabled={disabled}
            onClick={onRemove}
            className={cn(
              "text-workbench-muted-text hover:text-workbench-text rounded-control absolute flex h-7 w-[26px] items-center justify-center",
              small ? "top-[7px]" : "top-3 right-2.5",
              small && (excess ? "right-[13px]" : "right-[15px]"),
              focusRing
            )}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <strong
          title={picture.name}
          className="text-workbench-text truncate text-[17px] leading-6 font-semibold"
        >
          {picture.name}
        </strong>
        <span
          title={picture.path}
          className="text-label text-workbench-label-text shrink-0 font-mono leading-[18px]"
        >
          {picture.version}
        </span>
      </div>
      <p className="text-data text-workbench-muted-text leading-5">{caption}</p>
    </li>
  );
}

/** A narrow stage gives the room to the three pictures and the counter. */
const waitingClass = "@max-[1020px]:hidden";

function Joint({
  small,
  className,
  children,
}: {
  small: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <li
      aria-hidden="true"
      className={cn(
        "text-workbench-label-text flex shrink-0 items-center justify-center",
        small
          ? "h-[260px] w-[42px]"
          : "h-[324px] w-[60px] @max-[1060px]:h-[260px] @max-[1060px]:w-[42px]",
        className
      )}
    >
      {children}
    </li>
  );
}

const slotClass =
  "bg-workbench-surface-quiet border-workbench-border-strong text-data text-workbench-label-text rounded-card flex items-center justify-center border border-dashed font-mono leading-[19px]";

/** What came of the request on the stage, once it was sent. */
export interface SentResult {
  slots: readonly { id: string; content: ReactNode }[];
  title: string;
  action?: ReactNode;
}

function ResultSlots({
  small,
  count: asked,
  note,
  result,
}: {
  small: boolean;
  count: number;
  note: string;
  result: SentResult | null;
}) {
  const slots =
    result?.slots ??
    Array.from({ length: asked }, (_, index) => ({
      id: String(index),
      content: `S${index + 1}`,
    }));
  const count = slots.length;
  return (
    <li
      className={cn(
        "flex shrink-0 flex-col gap-1.5",
        small ? "w-[146px]" : "w-[300px] @max-[1060px]:w-[146px]"
      )}
    >
      <div
        aria-hidden={result === undefined}
        className={cn(
          "grid shrink-0 auto-rows-fr grid-cols-2 gap-3",
          small ? "h-[260px]" : "h-[324px] @max-[1060px]:h-[260px]"
        )}
      >
        {slots.map(({ id, content }, index) => (
          <div
            key={id}
            className={cn(
              slotClass,
              "min-h-0 min-w-0 overflow-clip text-center",
              count % 2 === 1 && index === count - 1 && "col-span-2"
            )}
          >
            {content}
          </div>
        ))}
      </div>
      <strong className="text-workbench-text text-[17px] leading-6 font-semibold">
        {result?.title ??
          (count === 1 ? "1 new candidate" : `${count} new candidates`)}
      </strong>
      {result?.action ?? (
        <p className="text-data text-workbench-muted-text leading-5">{note}</p>
      )}
    </li>
  );
}

function pairs(items: readonly PickedReference[], limit: number) {
  // The stage never holds more than one picture over the limit.
  return items
    .map((out) => items.filter((item) => item !== out))
    .filter((kept) => kept.length === limit)
    .toReversed();
}

function StageHeader({
  title,
  text,
  sent,
  limit,
  over,
}: {
  title: string;
  text: string;
  sent: readonly PickedReference[];
  limit: number;
  over: boolean;
}) {
  return (
    <header className="flex items-center gap-2.5">
      <div aria-live="polite" className="min-w-0 flex-1">
        <h2 className="text-heading-compact text-workbench-text leading-7 font-semibold">
          {title}
        </h2>
        <p className="text-data text-workbench-muted-text leading-[19px]">
          {text}
        </p>
      </div>
      <div
        aria-hidden="true"
        className={cn("flex", over ? "gap-[5px]" : "gap-1")}
      >
        {sent.map((item, index) => (
          <span
            key={item.resultId}
            className={cn(
              "h-2 w-[26px] rounded-[2px]",
              index < limit
                ? purposes[item.purpose].swatch
                : "bg-workbench-danger-soft"
            )}
          />
        ))}
      </div>
      <p
        className={cn(
          "text-data shrink-0 leading-[19px] font-medium",
          over ? "text-workbench-danger-soft" : "text-workbench-text"
        )}
      >
        {sent.length} of {limit} {limit === 1 ? "image" : "images"}
      </p>
    </header>
  );
}

export function ReferenceStage({
  picks,
  pictures,
  limit,
  count,
  disabled,
  problem,
  result,
  onChange,
  children,
}: {
  picks?: JobReferences;
  pictures: ReferencePictures;
  limit: number;
  /** The latest job with References sent two. Only a turn that used one of
   * them lowers the limit to one. */
  count: number;
  disabled: boolean;
  /** Shown while there is no picture to send. */
  problem: ReactNode;
  /** This very request was sent already. */
  result: SentResult | null;
  onChange: (picks: JobReferences) => void;
  /** The Reference Set below the stage. */
  children: ReactNode;
}) {
  const shownPictures = (items: readonly PickedReference[]) =>
    items.flatMap((item) => {
      const picture = pictures.get(item.resultId);
      return picture === undefined ? [] : [{ item, picture }];
    });
  const mode = picks === undefined ? "ready" : referenceMode(picks, limit);
  const over = mode === "over";
  const cards =
    picks === undefined
      ? []
      : shownPictures(
          mode === "choice"
            ? byPurpose([...picks.sent, ...picks.kept])
            : picks.sent
        );
  // Three pictures fit beside the result only at the smaller size.
  const small = over || cards.length > 2;
  const names = cards.map(({ picture }) => picture.name);
  const caption = (item: PickedReference, name: string, index: number) => {
    if (over) {
      return index < limit
        ? purposes[item.purpose].short
        : "One image too many";
    }
    if (mode === "ready") {
      return purposes[item.purpose].gives;
    }
    if (picks?.sent.includes(item) !== true) {
      return `The ${item.purpose} is in your description instead.`;
    }
    return item.purpose === "character"
      ? `Suggested. Keeps ${name} the same.`
      : purposes[item.purpose].gives;
  };
  const left = mode === "choice" ? picks?.kept[0]?.purpose : undefined;
  return (
    <section
      aria-label="Images for Codex"
      className="bg-workbench-background @container flex min-h-0 min-w-0 flex-col"
    >
      <div className="flex min-h-0 flex-1 overflow-auto">
        {picks === undefined || cards.length === 0 ? (
          <div className="text-data text-workbench-muted-text m-auto grid max-w-md justify-items-center gap-3 p-6 text-center leading-5">
            {problem}
          </div>
        ) : (
          <div className="m-auto flex flex-col gap-[22px] px-5 py-4">
            <StageHeader
              {...stageCopy(
                mode,
                picks,
                limit,
                shownPictures(picks.sent).filter(
                  ({ picture }) => picture.missing
                ).length
              )}
              sent={picks.sent}
              limit={limit}
              over={over}
            />
            <ul className="flex items-start">
              {cards.map(({ item, picture }, index) => (
                <Fragment key={item.resultId}>
                  {index > 0 && (
                    <Joint small={small}>
                      {mode === "choice" ? (
                        <span className="text-subhead leading-doc-body font-medium">
                          or
                        </span>
                      ) : (
                        <Plus size={28} strokeWidth={2.2} />
                      )}
                    </Joint>
                  )}
                  <PictureCard
                    item={item}
                    picture={picture}
                    mode={mode}
                    small={small}
                    goes={picks.sent.includes(item)}
                    excess={over && index >= limit}
                    disabled={disabled}
                    caption={caption(item, picture.name, index)}
                    onPurpose={(purpose) => {
                      onChange(changePurpose(picks, item.resultId, purpose));
                    }}
                    onSend={() => {
                      onChange(sendOnly(picks, [item.resultId]));
                    }}
                    onRemove={() => {
                      onChange(takeOut(picks, item.resultId, limit));
                    }}
                  />
                </Fragment>
              ))}
              <Joint small={small} className={over ? waitingClass : undefined}>
                <ArrowRight size={28} strokeWidth={2.2} />
              </Joint>
              {over ? (
                <li
                  className={cn(
                    slotClass,
                    waitingClass,
                    "h-[260px] w-[146px] shrink-0"
                  )}
                >
                  Waiting
                </li>
              ) : (
                <ResultSlots
                  small={small}
                  count={count}
                  result={result}
                  note={
                    left === undefined
                      ? `You approve ${count === 1 ? "it" : "them"} in Jobs.`
                      : `Check the ${left} closely in Jobs.`
                  }
                />
              )}
            </ul>
            {over && (
              <fieldset
                aria-label="Keep"
                className="flex items-center justify-center gap-2.5"
              >
                <span className="text-data text-workbench-muted-text leading-[19px]">
                  Keep
                </span>
                {pairs(picks.sent, limit).map((pair) => (
                  <Button
                    key={pair.map(({ resultId }) => resultId).join(",")}
                    type="button"
                    variant="secondary"
                    disabled={disabled}
                    className="text-data h-10 px-4 leading-[18px]"
                    onClick={() => {
                      onChange(
                        sendOnly(
                          picks,
                          pair.map(({ resultId }) => resultId)
                        )
                      );
                    }}
                  >
                    {pairLabel(
                      shownPictures(pair).map(({ picture }) => picture.name),
                      names
                    )}
                  </Button>
                ))}
              </fieldset>
            )}
          </div>
        )}
      </div>
      {children}
    </section>
  );
}
