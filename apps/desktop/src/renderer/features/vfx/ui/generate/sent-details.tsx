import { vfxErrors } from "@gameartcraft/contracts";
import type { VfxPartRole, VfxSendPreviewInput } from "@gameartcraft/contracts";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@gameartcraft/ui/components/popover";
import { cn } from "@gameartcraft/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { partCount } from "./effect-draft";
import { RoleSwatch } from "./part-role";

export function sendPreviewOptions(
  vfx: Pick<CoreQueryUtils["vfx"], "sendPreview">,
  input: VfxSendPreviewInput
) {
  return vfx.sendPreview.queryOptions({
    input,
    networkMode: "always",
    retry: false,
  });
}

/** True when the core can't read one of the parts it would join. */
export function partUnreadable(error: unknown) {
  return error instanceof ORPCError && error.code === "PART_UNAVAILABLE";
}

function stays(names: readonly string[]) {
  const rest = "the snow and cave scenes, and every edit you make later.";
  if (names.length > 3) {
    return `${names.length} other parts, ${rest}`;
  }
  const sentence = [...names, rest].join(", ");
  return sentence.charAt(0).toLocaleUpperCase() + sentence.slice(1);
}

const headingClass =
  "text-data text-workbench-text leading-[18px] font-semibold";

function Details({
  vfx,
  input,
  unsent,
}: {
  vfx: Pick<CoreQueryUtils["vfx"], "sendPreview">;
  input: VfxSendPreviewInput;
  unsent: readonly string[];
}) {
  const { data, error } = useQuery(sendPreviewOptions(vfx, input));
  if (error !== null) {
    return (
      <p
        role="alert"
        className="text-label text-workbench-danger-soft leading-[18px]"
      >
        {partUnreadable(error)
          ? vfxErrors.PART_UNAVAILABLE.message
          : "Could not read what would be sent. Close this and try again."}
      </p>
    );
  }
  if (data === undefined) {
    return (
      <output className="text-label text-workbench-muted-text leading-[18px]">
        Reading what would be sent…
      </output>
    );
  }
  const { image, text, pictures } = data;
  const roles: readonly VfxPartRole[] = input.vfx.parts.map(({ role }) => role);
  return (
    <>
      <section className="flex flex-wrap items-center gap-3.5">
        {image && (
          <div className="rounded-control border-pixel-edge bg-canvas-checker-dark flex h-[58px] w-[252px] shrink-0 items-center justify-center overflow-clip border">
            <img
              src={pictures[image.picture]}
              alt="The joined parts"
              className="h-14 max-w-full object-contain [image-rendering:pixelated]"
            />
          </div>
        )}
        <div className="flex flex-col gap-0.5">
          <h3 className={headingClass}>{image ? "1 image" : "No image"}</h3>
          {image && (
            <p className="text-caption text-workbench-label-text font-mono leading-4">
              {image.name} · {image.width} × {image.height}
            </p>
          )}
          <p className="text-label text-workbench-muted-text leading-[17px]">
            {image
              ? `Made from ${partCount[roles.length].toLowerCase()} on this Mac`
              : "Only your words go to Codex"}
          </p>
        </div>
      </section>
      <section className="flex flex-col gap-2">
        <h3 className={headingClass}>Text, word for word</h3>
        <div className="rounded-card border-pixel-edge bg-workbench-preview shadow-recessed text-label text-workbench-text flex flex-col gap-1.5 border px-3.5 py-3 font-mono [overflow-wrap:anywhere] select-text">
          {text.map((line, index) => {
            const role = roles[index];
            return (
              <div
                // oxlint-disable-next-line react/no-array-index-key -- The text is an ordered list of paragraphs.
                key={index}
                className={cn(
                  role === undefined
                    ? "pl-3 leading-5 whitespace-pre-wrap"
                    : "flex items-center gap-[9px] leading-[17px]"
                )}
              >
                {role && (
                  <RoleSwatch role={role} className="h-[18px] w-[3px]" />
                )}
                <p>{line}</p>
              </div>
            );
          })}
        </div>
      </section>
      <section className="flex flex-col gap-1.5">
        <h3 className={headingClass}>Stays on this Mac</h3>
        <p className="text-label text-workbench-muted-text leading-[18px]">
          {stays(unsent)}
        </p>
      </section>
    </>
  );
}

export function SentDetails({
  count,
  ...details
}: Parameters<typeof Details>[0] & { count: number }) {
  return (
    <Popover>
      <PopoverTrigger className="text-label text-workbench-link focus-visible:ring-workbench-focus rounded-tag shrink-0 leading-[17px] font-semibold outline-none focus-visible:ring-2">
        What’s sent <span aria-hidden="true">›</span>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="end"
        sideOffset={37}
        alignOffset={-51}
        className="border-workbench-border-strong max-h-(--available-height) w-[620px] max-w-(--available-width) gap-3.5 overflow-y-auto border px-5 pt-[18px] pb-5 shadow-[0_12px_32px_#000000a0]"
      >
        <div className="flex items-center gap-2">
          <PopoverTitle className="leading-doc-body flex-1 text-[17px]">
            What’s sent
          </PopoverTitle>
          <p className="text-caption text-workbench-label-text font-mono leading-4">
            {count === 1 ? "one request" : `the same in all ${count} requests`}
          </p>
          <PopoverClose
            aria-label="Close"
            className="text-workbench-muted-text hover:text-workbench-text focus-visible:ring-workbench-focus rounded-control -m-[5px] flex size-6 items-center justify-center outline-none focus-visible:ring-2"
          >
            <X size={14} aria-hidden="true" />
          </PopoverClose>
        </div>
        <Details {...details} />
      </PopoverContent>
    </Popover>
  );
}
