import type { DirectionClip, ViewRejection } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { ReactNode } from "react";

import {
  approvalHint,
  Inspector,
  QuestionInspector,
} from "../../../characters/ui/views/view-review-inspector";
import {
  allYes,
  viewQuestions,
} from "../../../characters/ui/views/view-review-model";
import { ApprovedMark } from "../../../characters/ui/views/view-review-pictures";
import type { Crop } from "../../../characters/ui/views/view-review-questions";
import { rejectionWords } from "../../../characters/ui/views/view-words";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import {
  latestAttempt,
  shortCandidateId,
} from "../../../jobs/ui/job-view-model";
import type { Slot } from "../../../jobs/ui/job-view-model";
import { clipTitle, clipWords } from "../clip-direction";
import { clipErrorMessage } from "../clip-editor/use-clip-document";
import {
  clipReviewErrorCode,
  clipReviewErrorMessage,
  drawingJob,
  othersWords,
  replacedWords,
} from "./direction-model";
import type { DirectionReviewProps } from "./direction-review";
import type { DirectionReviewModel } from "./use-direction-review";

interface DecisionProps {
  props: DirectionReviewProps;
  review: DirectionReviewModel;
}

const heading = ({ clip, slot }: DirectionReviewProps) => ({
  label: "Clip review",
  title: shortCandidateId(clip),
  attempt: slot?.attempts.length,
});

const stillDrawn = (slot: Slot | undefined) =>
  slot !== undefined && typeof latestAttempt(slot)?.terminal !== "string";

/** The other things a generated clip can still need. */
function ClipTools({ props }: { props: DirectionReviewProps }) {
  const { ctx, clip, openPoses, openDetail } = props;
  const { openClip } = ctx;
  const { jobId, resultId } = clip;
  const tools = [
    { label: "Fix a frame", open: openPoses },
    {
      label: "Open in clip editor",
      open:
        openClip &&
        (() => {
          openClip({ kind: "candidate", jobId, resultId });
        }),
    },
    { label: "Job details", open: openDetail },
  ];
  return (
    <div className="direction-tools">
      {tools.map(
        ({ label, open }) =>
          open && (
            <Button
              key={label}
              type="button"
              variant="link"
              size={null}
              className="text-workbench-muted-text font-medium"
              onClick={open}
            >
              {label}
            </Button>
          )
      )}
    </div>
  );
}

/** Why the clip is not on screen, and what to do about it. */
export function ClipNotice({
  opened,
  openPoses,
}: Pick<DirectionReviewModel, "opened"> &
  Pick<DirectionReviewProps, "openPoses">) {
  if (opened.isSuccess) {
    return null;
  }
  if (!opened.isError) {
    return <output>Opening the clip…</output>;
  }
  return (
    <div className="view-review-notice" role="alert">
      <p>{clipErrorMessage(opened.error, "Could not open this clip.")}</p>
      <Button
        type="button"
        variant="secondary"
        disabled={opened.isFetching}
        focusableWhenDisabled
        onClick={() => {
          void opened.refetch();
        }}
      >
        Try again
      </Button>
      <Button type="button" variant="secondary" onClick={openPoses}>
        Fix a frame
      </Button>
    </div>
  );
}

/** What a refused decision asks for next. Approve itself tries again. */
function nextStep(
  { ctx, clip, listing, openJob, openPoses }: DirectionReviewProps,
  error: Error
): { label: string; open: () => void } | undefined {
  const { changeSetAside, openClip, openCharacter } = ctx;
  const { jobId, resultId, direction } = clip;
  const { characterName, characterAssetId } = direction.view;
  const code = clipReviewErrorCode(error);
  if (code === "CLIP_OUTDATED" && changeSetAside) {
    return {
      label: "Set aside",
      open: () => {
        changeSetAside([resultId], true);
      },
    };
  }
  const drawing = drawingJob(listing, direction);
  if (code === "CLIP_BEING_MADE" && drawing !== undefined) {
    return {
      label: "Open its job",
      open: () => {
        openJob(drawing);
      },
    };
  }
  if (code === "CLIP_UNFINISHED") {
    return { label: "Fix a frame", open: openPoses };
  }
  if (code === "EDIT_UNREADABLE" && openClip) {
    return {
      label: "Open in clip editor",
      open: () => {
        openClip({ kind: "candidate", jobId, resultId });
      },
    };
  }
  return (code === "CHARACTER_NOT_FOUND" || code === "CHARACTER_UNSUPPORTED") &&
    openCharacter
    ? {
        label: `Open ${characterName}`,
        open: () => {
          openCharacter(characterAssetId);
        },
      }
    : undefined;
}

function DecisionFailure({
  props,
  error,
}: {
  props: DirectionReviewProps;
  error: Error;
}) {
  const step = nextStep(props, error);
  return (
    <>
      <p role="alert">
        {clipReviewErrorMessage(
          error,
          "Could not confirm the change. Try again."
        )}
      </p>
      {step && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            step.open();
          }}
        >
          {step.label}
        </Button>
      )}
    </>
  );
}

/** The questions, and the approval they lead to. */
export function OpenDecision({
  props,
  review,
  crops,
  compared,
}: DecisionProps & {
  crops: readonly Crop[];
  /** The approved clip beside the new one. */
  compared: DirectionClip["facing"] | undefined;
}) {
  const { ctx, clip, slot } = props;
  const { action, view } = clip.direction;
  const { opened, document, answers, approve, reject, droppedEdit } = review;
  const { openClip } = ctx;
  const questions = viewQuestions(
    view,
    compared && {
      facing: compared,
      clip: clipWords(compared, action),
    }
  );
  const finishing = stillDrawn(slot);
  const failure = approve.error ?? reject.error;
  return (
    <QuestionInspector
      {...heading(props)}
      subject={clipWords(view.facing, action)}
      plan={view.plan}
      questions={questions}
      answers={answers}
      crops={crops}
      ready={document !== undefined && !opened.isFetching}
      completed={!finishing}
      approving={approve.isPending}
      rejecting={reject.isPending}
      hint={approvalHint(answers.left, {
        others: othersWords(review.action.items, view.facing),
        blocked: finishing ? "This clip can't be approved now." : undefined,
      })}
      notice={
        <>
          {finishing && (
            <output className="view-review-notice">
              Codex is still finishing this request. You can approve the clip
              when it ends.
            </output>
          )}
          <ClipNotice opened={opened} openPoses={props.openPoses} />
        </>
      }
      failure={
        <>
          {droppedEdit && (
            <div className="direction-warning">
              <p>
                {shortId("A", droppedEdit.assetId)} has an edit that is not
                approved. Approving this clip drops that edit.
              </p>
              {openClip && (
                <Button
                  type="button"
                  variant="link"
                  size={null}
                  className="text-workbench-muted-text font-medium"
                  onClick={() => {
                    openClip({ kind: "asset", assetId: droppedEdit.assetId });
                  }}
                >
                  Open the edit
                </Button>
              )}
            </div>
          )}
          {failure !== null && (
            <DecisionFailure props={props} error={failure} />
          )}
        </>
      }
      onApprove={() => {
        if (document !== undefined) {
          review.approveSeen({
            version: document.version,
            answers: allYes(questions),
          });
        }
      }}
      onReject={(rejection) => {
        approve.reset();
        reject.mutate(rejection);
      }}
    >
      {replacedWords(review.action.saved).map((replaced) => (
        <p key={replaced} className="view-review-replaces">
          Replaces <b>{replaced}</b>
        </p>
      ))}
      <ClipTools props={props} />
    </QuestionInspector>
  );
}

function Rejected({
  props: { ctx, clip },
  rejection,
  onRestore,
}: {
  props: DirectionReviewProps;
  rejection: ViewRejection | null | undefined;
  onRestore?: () => void;
}) {
  const { view } = clip.direction;
  return (
    <div className="view-review-result">
      <strong>
        {rejection ? rejectionWords(rejection, view.plan) : "Set aside"}
      </strong>
      {rejection && rejection.note !== "" && <p>{rejection.note}</p>}
      <p>
        The clip stays in the project.
        {ctx.openCharacter &&
          ` Open ${view.characterName} to make this direction again.`}
      </p>
      {onRestore && (
        <Button type="button" variant="secondary" onClick={onRestore}>
          Review again
        </Button>
      )}
    </div>
  );
}

function Replaced({
  by,
  name,
  openJob,
}: {
  by: DirectionClip;
  name: string;
  openJob: DirectionReviewProps["openJob"];
}): ReactNode {
  const { pending } = by;
  if (pending === null) {
    return (
      <div className="view-review-result">
        <p>The {name} is already approved. This older clip is not used.</p>
      </div>
    );
  }
  return (
    <div className="view-review-result">
      <p>A newer clip of this direction replaced this one.</p>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          openJob(pending.jobId, pending.resultId);
        }}
      >
        Open the newer clip
      </Button>
    </div>
  );
}

/** What was decided, and where to go next. */
export function ClosedDecision({ props, review }: DecisionProps) {
  const { ctx, clip, openJob } = props;
  const { openCharacter, changeSetAside } = ctx;
  const { resultId, direction } = clip;
  const { action, view } = direction;
  const { state, replacedBy, reject, answers } = review;
  const next = review.action.items.find(
    ({ facing, state: at }) => at === "inReview" && facing !== view.facing
  );
  return (
    <Inspector
      {...heading(props)}
      footer={
        <>
          {next?.state === "inReview" && (
            <Button
              type="button"
              onClick={() => {
                openJob(next.clip.jobId, next.clip.resultId);
              }}
            >
              Review {clipWords(next.facing, action)}
            </Button>
          )}
          {openCharacter && (
            <Button
              type="button"
              variant={next ? "secondary" : "default"}
              onClick={() => {
                openCharacter(view.characterAssetId);
              }}
            >
              Open {view.characterName}
            </Button>
          )}
        </>
      }
    >
      {state === "approved" && (
        <div className="view-review-result">
          <ApprovedMark size={15} />
          <p>
            Saved as {clipTitle(direction)}. The other clips did not change.
          </p>
        </div>
      )}
      {state === "rejected" && (
        <Rejected
          props={props}
          rejection={review.rejection}
          onRestore={
            changeSetAside && replacedBy === undefined
              ? () => {
                  reject.reset();
                  answers.reset();
                  changeSetAside([resultId], false);
                }
              : undefined
          }
        />
      )}
      {replacedBy && (
        <Replaced
          by={replacedBy}
          name={clipWords(view.facing, action)}
          openJob={openJob}
        />
      )}
      <ClipTools props={props} />
    </Inspector>
  );
}
