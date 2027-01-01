import type {
  ApproveViewInput,
  CharacterView,
  CharacterViews,
  Facing,
  GenerationJob,
  RejectViewInput,
  ViewRejection,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { useCandidateImage } from "../../../generation/ui/components/generation-stage-preview";
import {
  latestAttempt,
  shortCandidateId,
  targetLabel,
} from "../../../jobs/ui/job-view-model";
import type { Candidate, Slot } from "../../../jobs/ui/job-view-model";
import {
  FocusHeader,
  PersistenceAlert,
} from "../../../jobs/ui/workspace/job-detail";
import type { JobsContext } from "../../../jobs/ui/workspace/types";
import {
  approvalHint,
  Inspector,
  QuestionInspector,
  useAnswers,
} from "./view-review-inspector";
import {
  allYes,
  bestComparison,
  neighbour,
  nextReview,
  refreshAfterDecision,
  replacedCandidate,
  replacement,
  viewErrorCode,
  viewErrorMessage,
  viewPreviewReads,
  viewQuestions,
} from "./view-review-model";
import type { OpenJob, ViewJob } from "./view-review-model";
import {
  ApprovedMark,
  GroundRow,
  LocalChecks,
  pictureWords,
  ReviewStrip,
  useApprovedPicture,
} from "./view-review-pictures";
import type { NewView, ReviewState } from "./view-review-pictures";
import type { Crop } from "./view-review-questions";
import { startingCount } from "./view-tiles";
import {
  cameraWords,
  facingWords,
  rejectionWords,
  viewTitle,
} from "./view-words";

import "./view-review.css";

type Characters = CoreQueryUtils["characters"];

function useDecision(
  characters: Characters,
  target: { projectId: string; resultId: string },
  /** The core prepared another picture since this one was shown. */
  onChanged: () => void
) {
  const queries = useQueryClient();
  const settled = {
    networkMode: "always",
    retry: false,
    onSuccess: async () => {
      await refreshAfterDecision(queries);
    },
    onError: async (error: Error) => {
      const code = viewErrorCode(error);
      if (code === "VIEW_CHANGED") {
        onChanged();
      } else if (code === "ALREADY_APPROVED") {
        await refreshAfterDecision(queries);
      }
    },
  } as const;
  const approve = useMutation({
    ...settled,
    mutationFn: async (
      seen: Pick<ApproveViewInput, "expectedSha256" | "answers">
    ) => await characters.approveView.call({ ...target, ...seen }),
  });
  const reject = useMutation({
    ...settled,
    mutationFn: async (rejection: RejectViewInput["rejection"]) =>
      await characters.rejectView.call({ ...target, rejection }),
  });
  return { approve, reject };
}

function Rejected({
  view,
  rejection,
  onRestore,
}: {
  view: ViewJob["request"]["view"];
  rejection: ViewRejection | null | undefined;
  onRestore?: () => void;
}) {
  return (
    <div className="view-review-result">
      <strong>
        {rejection ? rejectionWords(rejection, view.plan) : "Set aside"}
      </strong>
      {rejection && rejection.note !== "" && <p>{rejection.note}</p>}
      <p>
        The picture stays in the project. Make this direction again from the
        character&apos;s views.
      </p>
      {onRestore && (
        <Button type="button" variant="secondary" onClick={onRestore}>
          Review again
        </Button>
      )}
    </div>
  );
}

function viewName(facing: Facing) {
  return `${facingWords[facing].name.toLowerCase()} view`;
}

const inspected = (candidate: Candidate, slot: Slot) => ({
  label: "View review",
  title: shortCandidateId(candidate),
  attempt: slot.attempts.length,
});

export interface ViewReviewProps {
  ctx: JobsContext;
  job: ViewJob;
  slot: Slot;
  candidate: Candidate;
  listing: readonly GenerationJob[];
  back: () => void;
  openJob: OpenJob;
}

/** What the project says about this picture now. */
function useReviewState(
  { ctx, job, slot, candidate }: ViewReviewProps,
  characters: Characters
) {
  const { projectId } = ctx;
  const { view } = job.request;
  const { resultId } = candidate;
  const views = useQuery(
    characters.views.queryOptions({
      input: { projectId, assetId: view.characterAssetId },
      networkMode: "always",
      retry: false,
    })
  );
  const preview = useQuery(
    characters.viewPreview.queryOptions({
      ...viewPreviewReads,
      input: { projectId, resultId },
    })
  );
  const questions = viewQuestions(view);
  const answers = useAnswers(preview.data?.sha256, questions.length);
  const decision = useDecision(characters, { projectId, resultId }, () => {
    answers.reset();
    void preview.refetch();
  });
  const saved = views.data?.views.find(({ facing }) => facing === view.facing);
  const approved = ctx.approved.has(resultId) || decision.approve.isSuccess;
  const rejected =
    !approved && (ctx.setAside.has(resultId) || decision.reject.isSuccess);
  const taken = approved
    ? undefined
    : replacement(
        views.data,
        view,
        resultId,
        views.isFetching || views.isError
      );
  let state: ReviewState = "new";
  if (approved) {
    state = "approved";
  } else if (rejected) {
    state = "rejected";
  }
  return {
    views,
    preview,
    answers,
    ...decision,
    state,
    taken,
    approvedRevisionId:
      approved && saved?.state === "approved"
        ? saved.revision.revisionId
        : undefined,
    rejection:
      saved?.state === "rejected" && saved.resultId === resultId
        ? saved.rejection
        : decision.reject.data,
    completed:
      preview.data?.completed === true ||
      typeof latestAttempt(slot)?.terminal === "string",
  };
}

type ReviewModel = ReturnType<typeof useReviewState>;

/** The prepared picture, or the answer as Codex drew it when it can't be. */
function useFreshPicture(
  { ctx, job, candidate }: ViewReviewProps,
  { preview, approvedRevisionId }: ReviewModel
) {
  const approved = useApprovedPicture(ctx, approvedRevisionId);
  const raw = useCandidateImage(
    ctx.jobs,
    ctx.projectId,
    job.id,
    preview.isError ? candidate : undefined
  );
  return (
    approved.data ??
    (preview.isSuccess ? preview.data.png : undefined) ??
    raw.data
  );
}

interface InspectorProps {
  props: ViewReviewProps;
  review: ReviewModel;
}

/** The one way on from an unusable picture, also for the keyboard. */
function focusWhenFree(button: HTMLButtonElement | null) {
  if (button && document.activeElement === document.body) {
    button.focus();
  }
}

function PreviewNotice({
  preview,
  onSetAside,
}: {
  preview: ReviewModel["preview"];
  onSetAside?: () => void;
}) {
  if (preview.isSuccess) {
    return null;
  }
  if (!preview.isError) {
    return <output>Preparing the picture…</output>;
  }
  const unusable = viewErrorCode(preview.error) === "VIEW_FRAME_INVALID";
  return (
    <div className="view-review-notice" role="alert">
      <p>{viewErrorMessage(preview.error, "Could not prepare the picture.")}</p>
      {!unusable && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            void preview.refetch();
          }}
        >
          Try again
        </Button>
      )}
      {onSetAside && (
        <Button
          ref={unusable ? focusWhenFree : undefined}
          type="button"
          variant={unusable ? "default" : "secondary"}
          onClick={onSetAside}
        >
          Set aside
        </Button>
      )}
    </div>
  );
}

/** Why no answer can lead to an approval. */
function blockedWords(completed: boolean, error: Error | null) {
  if (viewErrorCode(error) === "VIEW_FRAME_INVALID") {
    return "Set this picture aside, then make the view again.";
  }
  return completed ? undefined : "This view can’t be approved now.";
}

/** The questions, and the approval they lead to. */
function OpenReview({
  props: { ctx, job, slot, candidate, listing },
  review: { preview, answers, approve, reject, completed },
  crops,
  compared,
}: InspectorProps & {
  crops: readonly Crop[];
  compared: Facing | undefined;
}) {
  const { view } = job.request;
  const { changeSetAside } = ctx;
  const questions = viewQuestions(view, compared && { facing: compared });
  // A picture that can no longer be prepared is not judged from memory.
  const sha256 = preview.isSuccess ? preview.data.sha256 : undefined;
  const replaced = replacedCandidate(listing, job, ctx.setAside);
  const failure = approve.error ?? reject.error;
  const setAside =
    changeSetAside &&
    (() => {
      changeSetAside([candidate.resultId], true);
    });
  return (
    <QuestionInspector
      {...inspected(candidate, slot)}
      subject={viewName(view.facing)}
      plan={view.plan}
      questions={questions}
      answers={answers}
      crops={crops}
      ready={sha256 !== undefined}
      completed={completed}
      approving={approve.isPending}
      rejecting={reject.isPending}
      hint={approvalHint(answers.left, {
        others: "The other views do not change.",
        blocked: blockedWords(completed, preview.error),
      })}
      failure={
        <>
          {failure !== null && (
            <p role="alert">
              {viewErrorMessage(
                failure,
                "Could not confirm the change. Try again."
              )}
            </p>
          )}
          {viewErrorCode(failure) === "VIEW_OUTDATED" && setAside && (
            <Button type="button" variant="secondary" onClick={setAside}>
              Set aside
            </Button>
          )}
        </>
      }
      notice={
        <>
          {!completed && (
            <output className="view-review-notice">
              Codex is still finishing this request. You can approve the view
              when it ends.
            </output>
          )}
          <PreviewNotice preview={preview} onSetAside={setAside} />
        </>
      }
      onApprove={() => {
        if (sha256 !== undefined) {
          reject.reset();
          approve.mutate({
            expectedSha256: sha256,
            answers: allYes(questions),
          });
        }
      }}
      onReject={(rejection) => {
        approve.reset();
        reject.mutate(rejection);
      }}
    >
      {replaced && (
        <p className="view-review-replaces">
          Replaces <b>{shortCandidateId(replaced)}, set aside</b>
        </p>
      )}
    </QuestionInspector>
  );
}

function Taken({
  by,
  facing,
  openJob,
}: {
  by: CharacterView;
  facing: Facing;
  openJob: OpenJob;
}) {
  if (by.state === "approved") {
    return (
      <div className="view-review-result">
        <p>
          The {viewName(facing)} is already approved. This older picture is not
          used.
        </p>
      </div>
    );
  }
  return (
    <div className="view-review-result">
      <p>A newer picture of this direction replaced this one.</p>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          openJob(by.jobId);
        }}
      >
        Open the newer picture
      </Button>
    </div>
  );
}

/** What was decided, and where to go next. */
function DecidedReview({ props, review }: InspectorProps) {
  const { ctx, job, slot, candidate, listing, openJob } = props;
  const { state, taken, rejection, reject, answers } = review;
  const { view } = job.request;
  const { openViews, changeSetAside } = ctx;
  const { resultId } = candidate;
  const next = nextReview(
    listing,
    job,
    ctx.approved.union(ctx.setAside).union(new Set([resultId]))
  );
  return (
    <Inspector
      {...inspected(candidate, slot)}
      decided
      footer={
        <>
          {next && (
            <Button
              type="button"
              onClick={() => {
                openJob(next.id);
              }}
            >
              Review {viewName(next.request.view.facing)}
            </Button>
          )}
          {openViews && (
            <Button
              type="button"
              variant={next ? "secondary" : "default"}
              onClick={() => {
                openViews(view.characterAssetId);
              }}
            >
              Open all views
            </Button>
          )}
        </>
      }
    >
      {state === "approved" && (
        <div className="view-review-result">
          <ApprovedMark size={15} />
          <p>
            Saved as {viewTitle(view.characterName, view.facing)}. The other
            views did not change.
          </p>
        </div>
      )}
      {state === "rejected" && (
        <Rejected
          view={view}
          rejection={rejection}
          onRestore={
            changeSetAside && taken === undefined
              ? () => {
                  reject.reset();
                  answers.reset();
                  changeSetAside([resultId], false);
                }
              : undefined
          }
        />
      )}
      {taken && <Taken by={taken} facing={view.facing} openJob={openJob} />}
    </Inspector>
  );
}

function OtherViews({
  views,
  children,
}: {
  views: ReviewModel["views"];
  children: (data: CharacterViews) => ReactNode;
}): ReactNode {
  if (views.data !== undefined) {
    return children(views.data);
  }
  if (!views.isError) {
    return <output>Loading the other views…</output>;
  }
  return (
    <div className="view-review-notice" role="alert">
      <p>{viewErrorMessage(views.error, "Could not read the other views.")}</p>
      <Button
        type="button"
        variant="secondary"
        size="compact"
        onClick={() => {
          void views.refetch();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

function Review({
  characters,
  ...props
}: ViewReviewProps & { characters: Characters }) {
  const { ctx, job, candidate, listing, back } = props;
  const { view } = job.request;
  const { facing, plan, characterName, characterAssetId } = view;
  const review = useReviewState(props, characters);
  const { views, preview, state } = review;
  const png = useFreshPicture(props, review);
  const saved = views.data?.views ?? [];
  const count = startingCount({ characterAssetId, views: saved }, listing);
  const before = neighbour(saved, facing, -1, count);
  const after = neighbour(saved, facing, 1, count);
  const [compared] = [before, after]
    .flatMap(({ item, distance }) =>
      item?.state === "approved" ? [{ item, distance }] : []
    )
    .toSorted(bestComparison(facing));
  const comparison = useApprovedPicture(
    ctx,
    (compared?.item ?? views.data)?.revision.revisionId
  );
  const fresh: NewView = {
    facing,
    label: shortCandidateId(candidate),
    state,
    picture:
      png === undefined ? (
        <p>{pictureWords(preview.error)}</p>
      ) : (
        <img src={png} alt={`New ${facingWords[facing].name} view`} />
      ),
  };
  const { short } = facingWords[facing];
  const crops = [
    ...(png === undefined
      ? []
      : [{ label: `New ${short}`, picture: <img src={png} alt="" /> }]),
    ...(comparison.data === undefined
      ? []
      : [
          {
            label:
              compared === undefined
                ? `Approved ${characterName}`
                : `Approved ${facingWords[compared.item.facing].short}`,
            picture: <img src={comparison.data} alt="" />,
          },
        ]),
  ];
  const source = { jobs: ctx.jobs, characters, projectId: ctx.projectId };
  return (
    <>
      <section
        className="jobs-focus view-review"
        aria-label="Direction view review"
        data-result-id={candidate.resultId}
      >
        <FocusHeader
          job={job}
          meta={`Direction view · ${targetLabel(job) ?? ""}`}
          title={viewTitle(characterName, facing)}
          back={back}
        >
          <p className="view-review-camera">
            {cameraWords[plan.camera]} camera
          </p>
        </FocusHeader>
        <PersistenceAlert job={job} />
        <ReviewStrip
          source={source}
          fresh={fresh}
          before={before}
          after={after}
        />
        {preview.data && (
          <LocalChecks
            artHeight={preview.data.artHeight}
            referenceArtHeight={preview.data.referenceArtHeight}
            checks={preview.data.checks}
            palette={job.artDirection?.palette}
          />
        )}
        <OtherViews views={views}>
          {(data) => (
            <GroundRow
              source={source}
              views={data}
              count={count}
              fresh={fresh}
            />
          )}
        </OtherViews>
      </section>
      {state === "new" && review.taken === undefined ? (
        <OpenReview
          props={props}
          review={review}
          crops={crops}
          compared={compared?.item.facing}
        />
      ) : (
        <DecidedReview props={props} review={review} />
      )}
    </>
  );
}

/** One direction, judged next to the views that are already approved. */
export function ViewReview(props: ViewReviewProps) {
  const { characters } = props.ctx;
  return characters === undefined ? null : (
    <Review key={props.candidate.resultId} {...props} characters={characters} />
  );
}
