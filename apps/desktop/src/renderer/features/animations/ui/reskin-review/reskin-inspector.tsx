import type {
  ClipOptions,
  ClipTarget,
  GenerationJob,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { ReactNode } from "react";

import { canApprove } from "../../../jobs/ui/job-view-model";
import type { Slot } from "../../../jobs/ui/job-view-model";
import type { JobsContext } from "../../../jobs/ui/workspace/types";
import {
  clipErrorMessage,
  useClipApproval,
} from "../clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "../clip-editor/use-clip-document";
import type { clipReference } from "../clip-reference";
import { frameImage, frameNumber } from "./reskin-playback";
import type { ActiveTrack } from "./reskin-playback";
import { ReskinEvidence, ReskinQuestion } from "./reskin-question";
import type { ReviewCheck } from "./reskin-question";

export type Reskin = NonNullable<ClipOptions["reskin"]>;
export type CandidateTarget = Extract<ClipTarget, { kind: "candidate" }>;

type Character = ReturnType<typeof clipReference>;
type Answers = Record<
  ReviewCheck,
  { answer: boolean | null; reasons: readonly string[] }
>;

function useReskinAnswers() {
  const state = useCreateStore<Answers>({
    identity: { answer: null, reasons: [] },
    motion: { answer: null, reasons: [] },
  });
  return {
    ...useSelector(state, (value) => value),
    answer: (kind: ReviewCheck, next: boolean | null) => {
      state.setState((current) => ({
        ...current,
        [kind]: { answer: next, reasons: [] },
      }));
    },
    chooseReason: (kind: ReviewCheck, reason: string, checked: boolean) => {
      state.setState((current) => ({
        ...current,
        [kind]: {
          ...current[kind],
          reasons: checked
            ? [...current[kind].reasons, reason]
            : current[kind].reasons.filter((other) => other !== reason),
        },
      }));
    },
  };
}

function ReviewQuestions({
  checks,
  character,
  reference,
  candidateLabel,
  source,
  result,
  disabled,
}: {
  checks: ReturnType<typeof useReskinAnswers>;
  character: Character;
  reference: string | undefined;
  candidateLabel: string;
  source: ActiveTrack;
  result: ActiveTrack;
  disabled: boolean;
}) {
  const { identity, motion, answer, chooseReason } = checks;
  const resultPicture = frameImage(result, result.frame);
  return (
    <>
      <ReskinQuestion
        question={`Is this still ${character?.name ?? "the target character"}?`}
        kind="identity"
        {...identity}
        active={identity.answer === null}
        compact={identity.answer === true && motion.answer === false}
        disabled={disabled}
        onAnswer={(next) => {
          answer("identity", next);
        }}
        onReason={(reason, checked) => {
          chooseReason("identity", reason, checked);
        }}
        evidence={
          <ReskinEvidence
            pair={[
              {
                caption: `${character?.revision ?? "Character"}, approved`,
                image: reference,
              },
              { caption: `${candidateLabel}, new`, image: resultPicture },
            ]}
          />
        }
      />
      <ReskinQuestion
        question={`Does it step like ${source.name}?`}
        kind="motion"
        {...motion}
        active={identity.answer !== null && motion.answer === null}
        compact={false}
        disabled={disabled}
        onAnswer={(next) => {
          answer("motion", next);
        }}
        onReason={(reason, checked) => {
          chooseReason("motion", reason, checked);
        }}
        evidence={
          <ReskinEvidence
            feet
            pair={[
              {
                caption: `${source.name}, frame ${frameNumber(source)}`,
                image: frameImage(source, source.frame),
              },
              {
                caption: `${result.name}, frame ${frameNumber(result)}`,
                image: resultPicture,
              },
            ]}
          />
        }
      />
    </>
  );
}

function SentInputs({
  reskin,
  character,
  title,
}: {
  reskin: Reskin;
  character: Character;
  title: string;
}) {
  const identity = [character?.name ?? "Character", character?.revision]
    .filter(Boolean)
    .join(" ");
  const motion = `${title}, frame ${reskin.frame.frame}`;
  const choices = {
    both: `${identity} and ${motion}`,
    character: identity,
    motion,
  };
  return (
    <p className="reskin-sent">
      Sent <strong>{choices[reskin.send]}</strong>
    </p>
  );
}

function ReviewFooter({
  ctx,
  slot,
  job,
  target,
  result,
  checks,
  review,
  reference,
  character,
}: {
  ctx: JobsContext;
  slot: Slot;
  job: GenerationJob;
  target: CandidateTarget;
  result: ActiveTrack;
  checks: Answers;
  review: ReturnType<typeof useClipApproval>;
  reference: { data: string | undefined; isError: boolean };
  character: Character;
}) {
  const image = result.opened.document;
  const { identity, motion } = checks;
  const { approval, approve } = review;
  const rejected = [identity, motion].filter(({ answer }) => answer === false);
  if (rejected.length > 0) {
    const needsReason = rejected.some(({ reasons }) => reasons.length === 0);
    return (
      <div className="clip-inspector-footer reskin-footer">
        <Button
          type="button"
          disabled={needsReason || !ctx.reuseRequest || !ctx.changeSetAside}
          onClick={() => {
            ctx.changeSetAside?.([target.resultId], true);
            ctx.reuseRequest?.(
              job,
              rejected.flatMap(({ reasons }) => reasons)
            );
          }}
        >
          Reject and redo in Generate
        </Button>
        <p>
          {needsReason
            ? "Choose what to fix."
            : "Opens Generate with your reasons filled in."}
        </p>
      </div>
    );
  }
  const checked = identity.answer === true && motion.answer === true;
  const available =
    reference.data !== undefined &&
    canApprove(slot) &&
    !image.editUnreadable &&
    image.unsaved === null;
  return (
    <div className="clip-inspector-footer reskin-footer">
      {approval.isError && (
        <p role="alert">
          {clipErrorMessage(approval.error, "Could not approve this clip.")}
        </p>
      )}
      <Button
        type="button"
        disabled={!checked || !available || approval.isPending}
        onClick={() => {
          approve({
            as: { kind: "asset", name: image.name },
            operationId:
              approval.variables?.version === image.version
                ? approval.variables.operationId
                : crypto.randomUUID(),
            reskinReview: { identityApproved: true, motionApproved: true },
          });
        }}
      >
        {character ? `Approve new ${character.name} clip` : "Approve new clip"}
      </Button>
      {reference.isError && (
        <p role="alert">Approved character Revision unavailable.</p>
      )}
      {!checked && <p>Check both identity and motion to approve.</p>}
    </div>
  );
}

export function ReskinInspector({
  ctx,
  clips,
  job,
  slot,
  target,
  character,
  candidateLabel,
  reskin,
  source,
  result,
}: {
  ctx: JobsContext;
  clips: ClipsQueryUtils;
  job: GenerationJob;
  slot: Slot;
  target: CandidateTarget;
  character: Character;
  candidateLabel: string;
  reskin: Reskin;
  source: ActiveTrack;
  result: ActiveTrack;
}) {
  const image = result.opened.document;
  const revisionId = job.request.referenceRevisionId;
  const reference = useQuery(
    ctx.jobs.referencePreview.queryOptions({
      input:
        revisionId === undefined
          ? skipToken
          : { projectId: ctx.projectId, revisionId },
      networkMode: "always",
      retry: false,
    })
  );
  const checks = useReskinAnswers();
  const review = useClipApproval({
    clips,
    projectId: ctx.projectId,
    opened: target,
    document: image,
    openTarget: (opened) => {
      ctx.openClip?.(opened);
    },
  });
  const approved =
    review.approval.data?.target ??
    (image.target.kind === "asset" ? image.target : undefined);
  let content: ReactNode;
  if (approved) {
    content = (
      <>
        <p>Approved clip</p>
        {ctx.openClip && (
          <Button
            type="button"
            onClick={() => {
              ctx.openClip?.(approved);
            }}
          >
            Open clip editor
          </Button>
        )}
      </>
    );
  } else if (ctx.setAside.has(target.resultId)) {
    content = (
      <>
        <p>Candidate set aside</p>
        {ctx.changeSetAside && (
          <Button
            variant="secondary"
            type="button"
            onClick={() => {
              ctx.changeSetAside?.([target.resultId], false);
            }}
          >
            Return to review
          </Button>
        )}
      </>
    );
  } else {
    content = (
      <>
        <ReviewQuestions
          checks={checks}
          character={character}
          reference={reference.data}
          candidateLabel={candidateLabel}
          source={source}
          result={result}
          disabled={review.approval.isPending}
        />
        <SentInputs
          reskin={reskin}
          character={character}
          title={source.opened.document.name}
        />
        <ReviewFooter
          ctx={ctx}
          slot={slot}
          job={job}
          target={target}
          result={result}
          checks={checks}
          review={review}
          reference={reference}
          character={character}
        />
      </>
    );
  }
  return (
    <aside
      className="clip-inspector reskin-inspector"
      aria-label="Reskin review"
    >
      <div className="clip-inspector-heading">
        <h3>{candidateLabel}</h3>
        <span>Attempt {slot.attempts.length}</span>
      </div>
      {content}
    </aside>
  );
}
