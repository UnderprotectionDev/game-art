import {
  ASSET_NAME_MAX_LENGTH,
  PROMPT_MAX_UTF16_UNITS,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { useForm, useSelector } from "@tanstack/react-form";
import { useId, useState } from "react";

import {
  KitCandidateCount,
  KitPiecePicker,
  KitReference,
  KitRequestDetails,
  KitResolutionPicker,
  KitTargetCard,
  UiKitGenerateMode,
} from "./composer-controls";
import type { GenerationType } from "./composer-controls";
import {
  composerPlan,
  composerSubmission,
  defaultDraft,
  pieceLabel,
} from "./composer-model";
import type {
  UiKitComposerSubmission,
  UiKitComposerTarget,
} from "./composer-model";
import { KitComposerStage } from "./composer-stage";

import "./composer-style.css";

export { UiKitGenerateMode } from "./composer-controls";
export type { GenerationType } from "./composer-controls";
export type {
  UiKitComposerSubmission,
  UiKitComposerTarget,
} from "./composer-model";

interface UiKitComposerProps {
  onMode: (mode: GenerationType) => void;
  onSubmit: (draft: UiKitComposerSubmission) => Promise<void> | void;
  blockedReason?: string;
  artDirection?: string;
  target?: UiKitComposerTarget;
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

function ComposerForm({
  artDirection = "Independent",
  blockedReason,
  onChangeTarget,
  onMode,
  onSubmit,
  target,
}: UiKitComposerProps) {
  const promptId = useId();
  const nameId = useId();
  const [submitError, setSubmitError] = useState<string>();
  const form = useForm({
    defaultValues: defaultDraft,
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
        disabled={submitting}
        id={promptId}
        maxLength={PROMPT_MAX_UTF16_UNITS}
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
            <UiKitGenerateMode mode="kit" onMode={onMode} />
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
                  disabled={submitting}
                  id={nameId}
                  maxLength={ASSET_NAME_MAX_LENGTH}
                  onChange={(event) => {
                    form.setFieldValue("name", event.target.value);
                  }}
                  placeholder="Brass UI"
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
            <p className="ui-kit-compose-error">{blockedReason}</p>
          )}
          <div className="ui-kit-compose-summary">
            <strong aria-live="polite">
              {requestCount}{" "}
              {requestCount === 1 ? "request" : "separate requests"}
            </strong>
            <KitRequestDetails count={count} plan={plan} target={target} />
          </div>
          <Button type="submit" disabled={!canSubmit}>
            {submitting
              ? "Starting generation…"
              : generateLabel(plan, count, target)}
          </Button>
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
