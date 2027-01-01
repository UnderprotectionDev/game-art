import {
  ASSET_NAME_MAX_LENGTH,
  PROMPT_MAX_UTF16_UNITS,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { useForm, useSelector } from "@tanstack/react-form";
import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";

import {
  ariaShortcut,
  referenceShortcuts,
  useSubmitShortcut,
} from "../../../shortcuts";
import { SubmitKeys } from "../../generation/ui/components/submit-keys";
import {
  KitCandidateCount,
  KitPiecePicker,
  KitReference,
  KitRequestDetails,
  KitResolutionPicker,
  KitTargetCard,
} from "./composer-controls";
import {
  composerPlan,
  composerSubmission,
  pieceLabel,
  startingDraft,
} from "./composer-model";
import type {
  UiKitComposerSubmission,
  UiKitComposerTarget,
} from "./composer-model";
import { KitComposerStage } from "./composer-stage";

import "./composer-style.css";

export type {
  UiKitComposerSubmission,
  UiKitComposerTarget,
} from "./composer-model";

interface UiKitComposerProps {
  onSubmit: (draft: UiKitComposerSubmission) => Promise<void> | void;
  blockedReason?: string;
  /** Leads out of a reason that AI Connection settles. */
  connection?: ReactNode;
  artDirection?: string;
  target?: UiKitComposerTarget;
  /** How many candidates a new draft starts with. */
  candidates?: number;
  onChangeTarget?: () => void;
}

function generateLabel(
  plan: ReturnType<typeof composerPlan>,
  count: number,
  target?: UiKitComposerTarget
) {
  if (target) {
    return count
      ? `Generate ${count} ${count === 1 ? "candidate" : "candidates"}`
      : "Generate candidates";
  }
  const pieces = plan.pieces.map(({ piece }) =>
    piece === "ready" ? pieceLabel.ready : piece
  );
  return pieces.length ? `Generate ${pieces.join(", ")}` : "Generate UI kit";
}

/** The first thing that keeps Generate off, in the order of the form. */
function MissingField({
  silent,
  draft,
  pieces,
  target,
}: {
  /** Another reason is shown already. */
  silent: boolean;
  draft: ReturnType<typeof startingDraft>;
  pieces: number;
  target?: UiKitComposerTarget;
}) {
  let text: string | undefined;
  if (draft.prompt.trim() === "") {
    text = `Describe ${target ? "what changes" : "the look"} to turn on Generate.`;
  } else if (!target && pieces === 0) {
    text = "Pick at least one piece.";
  } else if (!target && draft.name.trim() === "") {
    text = "Name the kit to turn on Generate.";
  }
  return (
    !silent &&
    text !== undefined && <p className="ui-kit-compose-hint">{text}</p>
  );
}

function ComposerForm({
  artDirection = "Independent",
  blockedReason,
  candidates,
  connection,
  onChangeTarget,
  onSubmit,
  target,
}: UiKitComposerProps) {
  const surface = useRef<HTMLFormElement>(null);
  useSubmitShortcut(surface);
  const promptId = useId();
  const nameId = useId();
  const [submitError, setSubmitError] = useState<string>();
  const form = useForm({
    defaultValues: startingDraft(target, candidates),
    onSubmit: async ({ value }) => {
      const submission = composerSubmission(value, target);
      if (!submission || blockedReason !== undefined) {
        return;
      }
      setSubmitError(undefined);
      try {
        await onSubmit(submission);
      } catch (error) {
        setSubmitError(
          error instanceof Error ? error.message : "Could not start generation."
        );
      }
    },
  });

  const draft = useSelector(form.store, ({ values }) => values);
  const submitting = useSelector(
    form.store,
    ({ isSubmitting }) => isSubmitting
  );
  const plan = composerPlan(draft);
  const { candidateCount } = draft;
  const count =
    Number.isInteger(candidateCount) &&
    candidateCount >= 1 &&
    candidateCount <= 4
      ? candidateCount
      : 0;
  const requestCount = count * (target ? 1 : plan.pieces.length);
  const canSubmit =
    blockedReason === undefined &&
    !submitting &&
    composerSubmission(draft, target) !== undefined;
  const prompt = (
    <>
      <h2>
        <label htmlFor={promptId}>
          {target ? "What changes" : "Describe the look"}
        </label>
      </h2>
      <Textarea
        className="ui-kit-compose-prompt"
        aria-required="true"
        // The button that opened this form asked for these words.
        autoFocus={target !== undefined}
        disabled={submitting}
        id={promptId}
        maxLength={PROMPT_MAX_UTF16_UNITS}
        onFocus={({ currentTarget }) => {
          // The suggested words are there to be typed over.
          if (target && draft.prompt === startingDraft(target).prompt) {
            currentTarget.select();
          }
        }}
        onChange={(event) => {
          form.setFieldValue("prompt", event.target.value);
        }}
        placeholder={
          target
            ? "Describe how this state should look."
            : "Worn brass edges with round corner studs, dark plum leather inside. Forest fantasy."
        }
        value={draft.prompt}
      />
    </>
  );
  return (
    <div className="ui-kit-compose">
      <form
        ref={surface}
        className="ui-kit-compose-form"
        aria-label="Generate UI kit"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) {
            void form.handleSubmit();
          }
        }}
      >
        <div className="ui-kit-compose-scroll">
          <div className="ui-kit-compose-section ui-kit-compose-header">
            <h1>Generate</h1>
            {target ? (
              <KitTargetCard target={target} onChangeTarget={onChangeTarget} />
            ) : (
              prompt
            )}
          </div>
          {target ? (
            <>
              <div className="ui-kit-compose-section">{prompt}</div>
              <KitReference reference={target.reference} />
            </>
          ) : (
            <KitPiecePicker
              available={plan.available}
              disabled={submitting}
              initial={draft.initial}
              later={draft.later}
              onInitialChange={(value) => {
                form.setFieldValue("initial", value);
              }}
              onLaterChange={(value) => {
                form.setFieldValue("later", value);
              }}
            />
          )}
          <div className="ui-kit-compose-settings">
            {!target && (
              <div className="ui-kit-compose-row">
                <label htmlFor={nameId}>Kit name</label>
                <Input
                  className="ui-kit-compose-name"
                  aria-required="true"
                  disabled={submitting}
                  id={nameId}
                  maxLength={ASSET_NAME_MAX_LENGTH}
                  onChange={(event) => {
                    form.setFieldValue("name", event.target.value);
                  }}
                  placeholder="e.g. Brass UI"
                  value={draft.name}
                />
              </div>
            )}
            {!target && (
              <KitResolutionPicker
                disabled={submitting}
                value={draft.resolution}
                onChange={(value) => {
                  form.setFieldValue("resolution", value);
                }}
              />
            )}
            <KitCandidateCount
              label={target ? "Candidates" : "Candidates for each"}
              disabled={submitting}
              count={candidateCount}
              onChange={(value) => {
                form.setFieldValue("candidateCount", value);
              }}
            />
            <div className="ui-kit-compose-row">
              <span>Art direction</span>
              <span>{artDirection}</span>
            </div>
          </div>
        </div>
        <div className="ui-kit-compose-footer">
          {submitError !== undefined && (
            <p className="ui-kit-compose-error" role="alert">
              {submitError}
            </p>
          )}
          {blockedReason !== undefined && (
            <p className="ui-kit-compose-error">
              {blockedReason}
              {connection}
            </p>
          )}
          <div className="ui-kit-compose-summary">
            <strong aria-live="polite">
              {requestCount}{" "}
              {requestCount === 1 ? "request" : "separate requests"}
            </strong>
            <KitRequestDetails count={count} plan={plan} target={target} />
          </div>
          <Button
            type="submit"
            disabled={!canSubmit}
            aria-keyshortcuts={ariaShortcut(referenceShortcuts.generate)}
          >
            {submitting
              ? "Starting generation…"
              : generateLabel(plan, count, target)}
            <SubmitKeys shown={canSubmit} />
          </Button>
          <MissingField
            silent={submitting || blockedReason !== undefined}
            draft={draft}
            pieces={plan.pieces.length}
            target={target}
          />
        </div>
      </form>
      <KitComposerStage plan={plan} target={target} />
    </div>
  );
}

export function UiKitComposer(props: UiKitComposerProps) {
  const { target } = props;
  return (
    <ComposerForm
      key={
        target
          ? `${target.kitId}:${target.piece}:${target.reference.revisionId}`
          : "new-kit"
      }
      {...props}
    />
  );
}
