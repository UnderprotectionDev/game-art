import {
  REFERENCE_LIMIT,
  trimUnicodeWhitespace,
  vfxErrors,
} from "@gameartcraft/contracts";
import type { Project, ReferenceSetItem } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useSelector } from "@tanstack/react-form";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import { useId, useRef } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";

import type { CoreQueryUtils } from "../../../../ipc/client";
import {
  acceptsShortcuts,
  ariaShortcut,
  referenceShortcuts,
} from "../../../../shortcuts";
import { generationBlocked } from "../../../generation/ui/components/generation-capabilities";
import { recentPrompts } from "../../../generation/ui/components/recent-prompts";
import type { GenerationGate } from "../../../jobs/ui/generation-gate";
import { jobErrorMessage, jobListOptions } from "../../../jobs/ui/job-queries";
import { useReferenceSets } from "../../../references/ui/reference-sets";
import { useReferencePictures } from "../../../references/ui/use-reference-pictures";
import { previewInput, sentParts, shelfSet, withPart } from "./effect-draft";
import type { EffectDraft } from "./effect-draft";
import { EffectRail } from "./effect-rail";
import { EffectShelf } from "./effect-shelf";
import { EffectStage } from "./effect-stage";
import type { StagePart } from "./effect-stage";
import {
  partUnreadable,
  SentDetails,
  sendPreviewOptions,
} from "./sent-details";
import { useEffectForm } from "./use-effect-form";

/** What the draft still needs before Generate turns on. */
function missingInput(
  draft: EffectDraft,
  parts: readonly StagePart[],
  unreadable: boolean
) {
  if (draft.mode === "reference") {
    if (parts.length === 0) {
      return "Add a part, or switch to Text only.";
    }
    if (parts.some(({ picture }) => picture.missing)) {
      return "Take the missing part out.";
    }
    if (parts.some(({ picture }) => picture.src === undefined)) {
      return "Loading the pictures…";
    }
    if (unreadable) {
      return vfxErrors.PART_UNAVAILABLE.message;
    }
  }
  return trimUnicodeWhitespace(draft.prompt) === ""
    ? "Write a prompt to turn on Generate."
    : undefined;
}

export function EffectGenerate({
  orpc,
  projectId,
  records,
  gate,
  referenceLimit = REFERENCE_LIMIT,
  modes,
  openJob,
}: {
  orpc: Pick<CoreQueryUtils, "jobs" | "references" | "library" | "vfx">;
  projectId: string;
  records: Project["generationRecords"];
  gate: GenerationGate;
  /** Images one request can take. */
  referenceLimit?: number;
  modes: ReactNode;
  openJob: (jobId: string) => void;
}) {
  const hintId = useId();
  const surface = useRef<HTMLFormElement>(null);
  const { form, start } = useEffectForm(orpc.jobs, projectId, openJob);
  const draft = useSelector(form.store, ({ values }) => values);
  const { data: jobs = [] } = useQuery(jobListOptions(orpc.jobs, projectId));
  const sets = useReferenceSets(orpc.references, projectId);
  const current = shelfSet(sets.sets ?? [], draft.setId);
  const pictures = useReferencePictures(
    { catalog: orpc.library, projectId, records, listing: jobs },
    current,
    draft.parts.map(({ resultId }) => resultId)
  );
  const parts = sentParts(draft).flatMap(({ resultId, role }) => {
    const picture = pictures.get(resultId);
    return picture ? [{ picture, role }] : [];
  });
  const input = previewInput(projectId, draft);
  // The colour does not depend on the words, so typing asks nothing new.
  const background = useQuery(
    sendPreviewOptions(orpc.vfx, { ...input, prompt: "" })
  );
  const fallback = background.data?.fallbackBackground;
  const pending = start.isPending;
  const hint =
    generationBlocked(gate) ??
    missingInput(draft, parts, partUnreadable(background.error));
  const ready = hint === undefined && !pending;
  useHotkey(
    referenceShortcuts.generate,
    () => {
      surface.current?.requestSubmit();
    },
    {
      enabled: () => acceptsShortcuts(surface.current),
      ignoreInputs: false,
      // The hidden single image form registers it too, and does not listen.
      conflictBehavior: "allow",
    }
  );
  /** Applies a change that removes the focused button, then focuses the
   * control that undoes it. */
  const changeParts = (picked: EffectDraft["parts"], next: string) => {
    flushSync(() => {
      form.setFieldValue("parts", picked);
    });
    surface.current?.querySelector<HTMLElement>(next)?.focus();
  };
  const add = (item: ReferenceSetItem) => {
    const added = current && withPart(draft.parts, current.id, item);
    if (added) {
      form.setFieldValue("mode", "reference");
      changeParts(added, `[data-part="${item.resultId}"]`);
    }
  };
  const requests = draft.count === 1 ? "1 request" : `${draft.count} requests`;
  return (
    <form
      ref={surface}
      aria-label="Generate an effect"
      noValidate
      className="grid min-h-0 min-w-0 flex-1 grid-cols-[320px_minmax(0,1fr)] max-[850px]:flex max-[850px]:flex-none max-[850px]:flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) {
          void form.handleSubmit();
        }
      }}
    >
      <div className="bg-workbench-sidebar border-pixel-edge flex min-h-0 flex-col border-r max-[850px]:border-r-0 max-[850px]:border-b">
        <EffectRail
          modes={modes}
          form={form}
          draft={draft}
          prompts={recentPrompts(jobs.filter(({ request }) => request.vfx))}
          fallback={fallback}
          disabled={pending}
        />
        <div className="border-pixel-edge flex shrink-0 flex-col gap-[9px] border-t px-5 pt-3.5 pb-[18px]">
          {start.isError && (
            <p
              role="alert"
              className="text-label text-workbench-danger-soft leading-[18px]"
            >
              {jobErrorMessage(
                start.error,
                "Could not confirm the request. Open Jobs to check what was accepted, or submit the same draft again."
              )}
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            <p
              aria-live="polite"
              className="text-label text-workbench-text leading-[17px]"
            >
              {requests}, {parts.length > 0 ? "1 image" : "text only"}
            </p>
            <SentDetails
              vfx={orpc.vfx}
              input={input}
              count={draft.count}
              unsent={(current?.items ?? []).flatMap(({ resultId }) => {
                const picture = pictures.get(resultId);
                return picture &&
                  !parts.some((part) => part.picture === picture)
                  ? [picture.name]
                  : [];
              })}
            />
          </div>
          <Button
            type="submit"
            disabled={!ready}
            aria-describedby={hint === undefined ? undefined : hintId}
            aria-keyshortcuts={ariaShortcut(referenceShortcuts.generate)}
            className="px-3.5"
          >
            {pending
              ? "Starting generation…"
              : `Generate ${draft.count} ${draft.count === 1 ? "candidate" : "candidates"}`}
          </Button>
          {hint !== undefined && (
            <p
              id={hintId}
              className="text-caption text-workbench-muted-text leading-4"
            >
              {hint}
            </p>
          )}
        </div>
      </div>
      <EffectStage
        text={draft.mode === "text"}
        parts={parts}
        limit={Math.min(REFERENCE_LIMIT, referenceLimit)}
        count={draft.count}
        fallback={fallback}
        disabled={pending}
        onRole={(resultId, role) => {
          const part = draft.parts.find((item) => item.resultId === resultId);
          form.setFieldValue(
            "parts",
            draft.parts.map((item) =>
              item.resultId === resultId ? { ...item, role } : item
            )
          );
          if (part) {
            sets.setPart(part.setId, resultId, role);
          }
        }}
        onRemove={(resultId) => {
          changeParts(
            draft.parts.filter((item) => item.resultId !== resultId),
            `[data-add="${resultId}"]`
          );
        }}
      >
        <EffectShelf
          sets={sets}
          current={current}
          pictures={pictures}
          draft={draft}
          disabled={pending}
          onSet={(setId) => {
            form.setFieldValue("setId", setId);
          }}
          onAdd={add}
        />
      </EffectStage>
    </form>
  );
}
