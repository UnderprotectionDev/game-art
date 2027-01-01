import type { VfxCandidate } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import { Fragment } from "react";

import { ariaShortcut, saveShortcut } from "../../../../shortcuts";
import { ArrowIcon } from "../../../editor/ui/workspace/tool-icons";
import {
  jobTitle,
  shortCandidateId,
  shortJobId,
  slotCandidate,
  slotName,
} from "../../../jobs/ui/job-view-model";
import { emptyDraft, isDirty, stepCount, shownRecipe } from "../../store/draft";
import {
  capitalized,
  isVariant,
  plural,
  recipeDetail,
  recipeResult,
  total,
} from "../../store/effect";
import { effectOptions } from "../effect-queries";
import { useEffectEditor } from "./effect-editor-env";
import { useShownFrame } from "./effect-page";

interface Chip {
  name: string;
  detail: string;
  thumb?: string;
  current?: boolean;
  open?: () => void;
}

function useParentThumb(parent: VfxCandidate | undefined, index: number) {
  const { ctx, vfx, effect } = useEffectEditor();
  const opened = useQuery({
    ...effectOptions(vfx, {
      projectId: ctx.projectId,
      jobId: effect.jobId,
      resultId: parent?.resultId ?? effect.resultId,
    }),
    enabled: parent !== undefined,
  });
  return opened.data?.pictures[opened.data.frames[index]?.picture ?? ""];
}

/** From the AI sheet to what is on screen. */
function Lineage({ saved }: { saved: boolean }) {
  const { recipeForm, effect, base, source, onOpen } = useEffectEditor();
  const draft = useSelector(recipeForm.store, ({ values }) => values.draft);
  const { index } = useShownFrame();
  const { lineage, frames, pictures, source: sheet } = effect;
  const self = lineage.at(-1);
  const parent = saved ? lineage.at(-2) : undefined;
  const parentThumb = useParentThumb(parent, index);
  const thumb = pictures[frames[index]?.picture ?? ""];
  const drawn = lineage.length === 1;
  const steps = stepCount(draft);
  const variant = self?.recipe ? isVariant(self.recipe) : false;
  const chips: Chip[] = [
    {
      name: source,
      detail: drawn
        ? `AI sheet · ${sheet.width}×${sheet.height}`
        : "AI sheet · unchanged",
      thumb: pictures[frames[0]?.source ?? ""],
    },
    ...(parent
      ? [
          {
            name: shortCandidateId(parent),
            detail: variant ? "unchanged" : "input",
            thumb: parentThumb,
            open: () => {
              onOpen({ resultId: parent.resultId, tool: "inspect" });
            },
          },
        ]
      : []),
    saved
      ? { name: base, detail: "saved Candidate", thumb, current: true }
      : {
          name: base,
          detail: self?.recipe
            ? recipeResult(self.recipe)
            : `input · ${plural(frames.length, "frame")}`,
          thumb,
        },
    ...(saved
      ? []
      : [
          {
            name: `Draft · ${plural(steps, "step")}`,
            detail: recipeDetail(shownRecipe(draft)) ?? "nothing changed",
          },
        ]),
  ];
  return (
    <fieldset className="editor-lineage" aria-label="Lineage">
      {chips.map(({ name, detail, thumb: picture, current, open }, place) => {
        const content = (
          <>
            {picture === undefined ? (
              <span className="editor-dot" data-tone="warning" />
            ) : (
              <img className="editor-chip-thumb" src={picture} alt="" />
            )}
            <span>
              <b>{name}</b>
              <small>{detail}</small>
            </span>
          </>
        );
        return (
          <Fragment key={name}>
            {place > 0 && <ArrowIcon />}
            {open ? (
              <button
                type="button"
                className="editor-chip"
                aria-label={`Open ${name}`}
                onClick={open}
              >
                {content}
              </button>
            ) : (
              <span
                className="editor-chip"
                data-saved={current}
                aria-current={current === true ? "step" : undefined}
              >
                {content}
              </span>
            )}
          </Fragment>
        );
      })}
    </fieldset>
  );
}

function SavedActions() {
  const { ctx, effect, base, onOpen } = useEffectEditor();
  const { jobId, resultId, lineage } = effect;
  const parent = lineage.at(-2);
  const recipe = lineage.at(-1)?.recipe;
  const target = { kind: "candidate", jobId, resultId } as const;
  return (
    <>
      {parent && recipe && (
        <Button
          size="compact"
          variant="secondary"
          onClick={() => {
            onOpen(
              isVariant(recipe)
                ? { resultId: parent.resultId, tool: "inspect" }
                : { resultId: parent.resultId, tool: "alpha", recipe }
            );
          }}
        >
          {isVariant(recipe)
            ? `Open ${shortCandidateId(parent)}`
            : "Back to edges"}
        </Button>
      )}
      {ctx.approved.has(resultId) ? (
        <Button
          size="compact"
          onClick={() => {
            ctx.openClip?.(target);
          }}
        >
          Open the approved clip
        </Button>
      ) : (
        <Button
          size="compact"
          disabled={!ctx.approveClip}
          onClick={() => {
            ctx.approveClip?.(target);
          }}
        >
          Approve {base}…
        </Button>
      )}
    </>
  );
}

function DraftButtons({ onReview }: { onReview: () => void }) {
  const { recipeForm, preview, saving } = useEffectEditor();
  const draft = useSelector(recipeForm.store, ({ values }) => values.draft);
  const unapplied =
    draft.pending !== undefined && total(preview.frames, "ownColourLost") > 0;
  const untouched = stepCount(draft) === 0 && draft.undone.length === 0;
  return (
    <>
      <Button
        size="compact"
        variant="secondary"
        disabled={saving.pending}
        onClick={() => {
          if (untouched) {
            onReview();
          } else {
            recipeForm.setFieldValue("draft", emptyDraft);
          }
        }}
      >
        {untouched ? "Back to review" : "Discard draft"}
      </Button>
      {/* Saving is the next step once the edit is applied. */}
      <Button
        size="compact"
        variant={
          isDirty(draft) && draft.pending === undefined
            ? "default"
            : "secondary"
        }
        aria-keyshortcuts={ariaShortcut(saveShortcut)}
        disabled={
          !isDirty(draft) ||
          preview.state !== "ready" ||
          unapplied ||
          saving.pending
        }
        title={
          unapplied
            ? "This edit takes your own color. Go back, or apply it anyway."
            : undefined
        }
        onClick={() => {
          saving.save();
        }}
      >
        {saving.pending ? "Saving…" : "Save as new Candidate"}
      </Button>
    </>
  );
}

export function EffectHeader({
  saved,
  onJobs,
  onReview,
}: {
  /** The page shows a saved Candidate and no edit. */
  saved: boolean;
  onJobs: () => void;
  onReview: () => void;
}) {
  const { store, job, effect, base } = useEffectEditor();
  const tool = useSelector(store, (state) => state.tool);
  const { frames, pictureSize, lineage } = effect;
  const recipe = lineage.at(-1)?.recipe;
  const title = capitalized(jobTitle(job));
  const slot = job.slots.find(
    (each) => slotCandidate(each)?.resultId === effect.resultId
  );
  const size = `${plural(frames.length, "frame")} · ${pictureSize} × ${pictureSize}`;
  const editing = tool === "variant" ? `Variant of ${base}` : `Edit ${base}`;
  const result = recipe ? recipeResult(recipe) : "";
  const savedAs =
    recipe && isVariant(recipe)
      ? `${title}, ${result}`
      : `${title} · ${result}`;
  const about = tool === "variant" ? size : `Effect clip · ${size}`;
  return (
    <header className="editor-identity vfx-identity">
      <div className="editor-identity-text">
        <nav aria-label="Editor location" className="editor-breadcrumb">
          <Button
            variant="ghost"
            className="editor-breadcrumb-root"
            onClick={onJobs}
          >
            Jobs
          </Button>
          <span className="editor-breadcrumb-step"> › </span>
          <Button
            variant="ghost"
            className="editor-breadcrumb-root editor-breadcrumb-name"
            title="Back to the Candidates"
            onClick={onReview}
          >
            <span className="truncate">
              {shortJobId(job)} {title}
            </span>
          </Button>
          <span className="editor-breadcrumb-step">
            {" "}
            › {slot ? slotName(slot) : base}
          </span>
        </nav>
        <div className="editor-title">
          <h1>{saved ? base : editing}</h1>
          <span>{saved ? savedAs : about}</span>
        </div>
      </div>
      <Lineage saved={saved} />
      <div className="editor-identity-actions">
        {saved ? <SavedActions /> : <DraftButtons onReview={onReview} />}
      </div>
    </header>
  );
}
