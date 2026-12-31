import { vfxPartRoleSchema } from "@gameartcraft/contracts";
import type { VfxPartRole } from "@gameartcraft/contracts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import { cn } from "@gameartcraft/ui/lib/utils";
import { ArrowRight, ChevronDown, X } from "lucide-react";
import type { ReactNode } from "react";

import type { ReferencePicture } from "../../../references/ui/use-reference-pictures";
import { fallbackText } from "./background";
import { partCount } from "./effect-draft";
import { partRoles, RoleSwatch } from "./part-role";

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-workbench-focus";

export interface StagePart {
  picture: ReferencePicture;
  role: VfxPartRole;
}

function RoleMenu({
  part: { picture, role },
  disabled,
  onRole,
}: {
  part: StagePart;
  disabled: boolean;
  onRole: (role: VfxPartRole) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        data-part={picture.resultId}
        aria-label={`${partRoles[role].label}: role of ${picture.name}`}
        className={cn(
          "bg-workbench-control border-pixel-edge rounded-control text-label text-workbench-text hover:bg-workbench-utility-hover absolute top-3 left-3 flex h-7 items-center gap-[7px] border px-[9px] leading-[17px] font-semibold",
          focusRing
        )}
      >
        <RoleSwatch role={role} />
        {partRoles[role].label}
        <ChevronDown size={11} className="text-workbench-label-text" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-40">
        <DropdownMenuRadioGroup
          aria-label={`Role of ${picture.name}`}
          value={role}
          onValueChange={(value) => {
            onRole(vfxPartRoleSchema.parse(value));
          }}
        >
          {vfxPartRoleSchema.options.map((option) => (
            <DropdownMenuRadioItem key={option} value={option} closeOnClick>
              <RoleSwatch role={option} />
              {partRoles[option].label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PartTile({
  part,
  disabled,
  onRole,
  onRemove,
}: {
  part: StagePart;
  disabled: boolean;
  onRole: (role: VfxPartRole) => void;
  onRemove: () => void;
}) {
  const { picture, role } = part;
  return (
    <div
      className={cn(
        "bg-workbench-preview relative flex h-[300px] min-w-0 flex-1 items-center justify-center border-t-[3px]",
        partRoles[role].edge
      )}
    >
      {picture.missing ? (
        <p
          role="alert"
          className="text-label text-workbench-danger-soft px-4 text-center leading-[18px]"
        >
          This picture is missing or damaged. Check the project files.
        </p>
      ) : (
        picture.src !== undefined && (
          <img
            src={picture.src}
            alt={picture.name}
            className="mt-[22px] size-[192px] shrink-0 object-contain [image-rendering:pixelated] @max-[660px]:size-24"
          />
        )
      )}
      <RoleMenu part={part} disabled={disabled} onRole={onRole} />
      <button
        type="button"
        aria-label={`Take out ${picture.name}`}
        disabled={disabled}
        onClick={onRemove}
        className={cn(
          "text-workbench-text hover:bg-workbench-panel-hover rounded-control absolute top-[15px] right-[7px] flex size-7 items-center justify-center",
          focusRing
        )}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

function PartCaption({ picture, role }: StagePart) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1 px-1">
      <div className="flex items-center gap-2">
        <strong
          title={picture.name}
          className="text-body text-workbench-text min-w-0 flex-1 truncate leading-5 font-semibold"
        >
          {picture.name}
        </strong>
        <span className="text-caption text-workbench-label-text shrink-0 font-mono leading-4">
          {picture.version}
        </span>
      </div>
      <p className="text-label text-workbench-muted-text leading-[18px]">
        {partRoles[role].gives}
      </p>
    </div>
  );
}

const slotClass =
  "border-workbench-border-strong flex flex-1 items-center justify-center border border-dashed";

function EmptyParts({ note }: { note: string }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      {(["glow", "ring", "sparks"] as const).map((role) => (
        <div
          key={role}
          className={cn(
            slotClass,
            "rounded-card h-[300px] min-w-0 flex-col gap-1.5 px-2 text-center"
          )}
        >
          <strong className="text-subhead text-workbench-text leading-[21px] font-semibold">
            {partRoles[role].label}
          </strong>
          <span className="text-label text-workbench-muted-text leading-[17px]">
            {note}
          </span>
        </div>
      ))}
    </div>
  );
}

function ResultSlots({ count, caption }: { count: number; caption: boolean }) {
  return (
    <div className="flex w-[150px] shrink-0 flex-col gap-3 @max-[866px]:w-full">
      <div
        aria-hidden="true"
        className={cn(
          "flex flex-col gap-2 @max-[866px]:h-16 @max-[866px]:flex-row",
          caption ? "h-[303px]" : "h-[300px]"
        )}
      >
        {Array.from({ length: count }, (_, index) => (
          <div
            key={index}
            className={cn(
              slotClass,
              "rounded-control text-label text-workbench-label-text font-mono leading-[17px]"
            )}
          >
            S{index + 1}
          </div>
        ))}
      </div>
      {caption && (
        <div className="flex flex-col gap-1">
          <strong className="text-body text-workbench-text leading-5 font-semibold">
            {count === 1 ? "1 new candidate" : `${count} new candidates`}
          </strong>
          <p className="text-label text-workbench-muted-text leading-[17px]">
            You pick one in Jobs.
          </p>
        </div>
      )}
    </div>
  );
}

function stageCopy(text: boolean, count: number) {
  if (text) {
    return {
      title: "Only your words go to Codex",
      detail: "Add a saved part if the new spell should match an old one.",
    };
  }
  if (count === 0) {
    return {
      title: "Add a part to send",
      detail: "Pick a saved part below, or switch to Text only.",
    };
  }
  return {
    title: "Will go to Codex",
    detail: `${partCount[count]}${count === 1 ? " in one image" : ", joined into one image"}. Sent with your description when you generate.`,
  };
}

function BackgroundNotice({
  fallback,
  parts,
}: {
  fallback?: string;
  parts: number;
}) {
  return (
    <div className="border-workbench-border rounded-card flex items-center gap-3 border px-3.5 py-[11px]">
      <div aria-hidden="true" className="flex gap-1">
        <span className="rounded-tag border-pixel-edge size-[22px] border [background:repeating-conic-gradient(var(--color-canvas-checker-dark)_0_25%,var(--color-canvas-checker-dark-alt)_0_50%)_0_0/22px_22px]" />
        {fallback !== undefined && (
          <span
            className="rounded-tag border-pixel-edge size-[22px] border"
            style={{ backgroundColor: fallback }}
          />
        )}
      </div>
      <p className="text-label text-workbench-muted-text min-w-0 flex-1 leading-[17px]">
        {fallbackText(fallback, parts)}
      </p>
    </div>
  );
}

export function EffectStage({
  text,
  parts,
  limit,
  count,
  fallback,
  disabled,
  onRole,
  onRemove,
  children,
}: {
  /** Only words go. */
  text: boolean;
  /** From left to right in the joined picture. */
  parts: readonly StagePart[];
  /** Images one request can take. */
  limit: number;
  count: number;
  /** The colour behind the effect when it can't be transparent. */
  fallback?: string;
  disabled: boolean;
  onRole: (resultId: string, role: VfxPartRole) => void;
  onRemove: (resultId: string) => void;
  /** The shelf below the stage. */
  children: ReactNode;
}) {
  const { title, detail } = stageCopy(text, parts.length);
  const joined = parts.length > 0;
  return (
    <div className="bg-workbench-background flex min-h-0 min-w-0 flex-1 flex-col">
      <section
        aria-label="Parts for Codex"
        className="@container flex min-h-0 flex-1 overflow-auto max-[850px]:flex-none"
      >
        <div className="my-auto flex w-full min-w-0 flex-col gap-[18px] px-8 py-4">
          <header className="flex items-center gap-3">
            <div
              aria-live="polite"
              className="flex min-w-0 flex-1 flex-col gap-[3px]"
            >
              <h2 className="text-heading-compact text-workbench-text leading-[26px] font-semibold">
                {title}
              </h2>
              <p className="text-data text-workbench-muted-text leading-[18px]">
                {detail}
              </p>
            </div>
            {parts.map(({ picture, role }) => (
              <RoleSwatch
                key={picture.resultId}
                role={role}
                className="h-[7px] w-[22px]"
              />
            ))}
            <p
              className={cn(
                "text-data shrink-0 leading-[18px] font-semibold",
                joined ? "text-workbench-text" : "text-workbench-muted-text"
              )}
            >
              {joined ? 1 : 0} of {limit} {limit === 1 ? "image" : "images"}
            </p>
          </header>
          <div
            className={cn(
              "flex gap-[18px] @max-[866px]:flex-col @max-[866px]:items-stretch",
              joined ? "items-start" : "items-center"
            )}
          >
            {joined ? (
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <div className="rounded-card border-workbench-border bg-pixel-edge flex gap-px overflow-clip border">
                  {parts.map((part) => (
                    <PartTile
                      key={part.picture.resultId}
                      part={part}
                      disabled={disabled}
                      onRole={(role) => {
                        onRole(part.picture.resultId, role);
                      }}
                      onRemove={() => {
                        onRemove(part.picture.resultId);
                      }}
                    />
                  ))}
                </div>
                <div className="flex items-start gap-3">
                  {parts.map((part) => (
                    <PartCaption key={part.picture.resultId} {...part} />
                  ))}
                </div>
              </div>
            ) : (
              <EmptyParts
                note={text ? "Drawn from your words" : "No part added"}
              />
            )}
            <ArrowRight
              size={22}
              aria-hidden="true"
              className={cn(
                "text-workbench-label-text shrink-0 @max-[866px]:mt-0 @max-[866px]:rotate-90 @max-[866px]:self-center",
                joined && "mt-[140px]"
              )}
            />
            <ResultSlots count={count} caption={joined} />
          </div>
          {joined && (
            <BackgroundNotice fallback={fallback} parts={parts.length} />
          )}
        </div>
      </section>
      {children}
    </div>
  );
}
