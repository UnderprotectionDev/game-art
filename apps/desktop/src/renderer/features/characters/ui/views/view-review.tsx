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
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useRef } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { acceptsShortcuts } from "../../../../shortcuts";
import { useCandidateImage } from "../../../generation/ui/components/generation-stage-preview";
import {
  latestAttempt,
  shortCandidateId,
  targetLabel,
} from "../../../jobs/ui/job-view-model";
import type { Candidate, Slot } from "../../../jobs/ui/job-view-model";
import { RetryAction } from "../../../jobs/ui/workspace/inspector";
import {
  FocusHeader,
  PersistenceAlert,
} from "../../../jobs/ui/workspace/job-detail";
import type { JobsContext } from "../../../jobs/ui/workspace/types";
import {
  neighbour,
  nextReview,
  refreshAfterDecision,
  replacedCandidate,
  replacement,
  viewErrorCode,
  viewErrorMessage,
  sameSides,
  viewQuestions,
} from "./view-review-model";
import type { OpenJob, ViewJob } from "./view-review-model";
import {
  ApprovedMark,
  GroundRow,
  LocalChecks,
  ReviewStrip,
  useApprovedPicture,
} from "./view-review-pictures";
import type { NewView, ReviewState } from "./view-review-pictures";
import { QuestionList } from "./view-review-questions";
import type { Crop, ReviewAnswers } from "./view-review-questions";
import { startingCount } from "./view-tiles";
import {
  cameraWords,
  facingWords,
  rejectionWords,
  viewTitle,
} from "./view-words";

import "./view-review.css";

type Characters = CoreQueryUtils["characters"];

interface ReviewDraft extends ReviewAnswers {
  /** The prepared picture the answers are about. */
  sha256?: string;
}
const noAnswers: ReviewDraft = {
  yes: [],
  open: 0,
  rejecting: false,
  note: "",
};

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

function useAnswers(sha256: string | undefined, count: number) {
  const store = useCreateStore<ReviewDraft>(noAnswers);
  const draft = useSelector(store, (state) =>
    state.sha256 === sha256 ? state : noAnswers
  );
  const change = (next: Partial<ReviewDraft>) => {
    store.setState(() => ({ ...draft, ...next, sha256 }));
  };
  return {
    draft,
    change,
    left: count - draft.yes.filter(Boolean).length,
    reset: () => {
      store.setState(() => noAnswers);
    },
    handleAnswer: (yes: boolean) => {
      if (draft.open === null) {
        return;
      }
      if (!yes) {
        change({ rejecting: true });
        return;
      }
      const answered = Array.from(
        { length: count },
        (_, index) => index === draft.open || (draft.yes[index] ?? false)
      );
      const next = answered.indexOf(false);
      change({ yes: answered, open: next === -1 ? null : next });
    },
  };
}

/** Why the picture can be judged but not approved yet. */
function TurnNotice({
  ctx,
  job,
  slot,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
}) {
  if (latestAttempt(slot)?.terminal === null) {
    return (
      <output className="view-review-notice">
        Codex is still finishing this request. You can approve the view when it
        ends.
      </output>
    );
  }
  return (
    <div className="view-review-notice" role="alert">
      <p>
        The request ended early, so this picture can&apos;t be approved. Reject
        it or make it again.
      </p>
      <RetryAction ctx={ctx} job={job} slot={slot} primary={false} />
    </div>
  );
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

function approvalHint(left: number, completed: boolean) {
  const others = "The other views do not change.";
  if (!completed) {
    return `This view can't be approved now. ${others}`;
  }
  if (left > 0) {
    return `${left === 1 ? "Answer the last question first." : "Answer every question first."} ${others}`;
  }
  return others;
}

function viewName(facing: Facing) {
  return `${facingWords[facing].name.toLowerCase()} view`;
}

function Inspector({
  candidate,
  slot,
  children,
  footer,
}: {
  candidate: Candidate;
  slot: Slot;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <aside className="view-review-inspector" aria-label="View review">
      <div>
        <header>
          <h3>{shortCandidateId(candidate)}</h3>
          <span>Attempt {slot.attempts.length}</span>
        </header>
        {children}
      </div>
      <footer>{footer}</footer>
    </aside>
  );
}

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
      input: { projectId, resultId },
      networkMode: "always",
      retry: false,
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
      latestAttempt(slot)?.terminal === "completed",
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
        <Button type="button" variant="secondary" onClick={onSetAside}>
          Set aside
        </Button>
      )}
    </div>
  );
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
  const surface = useRef<HTMLDivElement>(null);
  const approveButton = useRef<HTMLButtonElement>(null);
  const { view } = job.request;
  const { changeSetAside } = ctx;
  const { draft } = answers;
  const questions = viewQuestions(view, compared);
  const pending = approve.isPending || reject.isPending;
  // A picture that can no longer be prepared is not judged from memory.
  const sha256 = preview.isSuccess ? preview.data.sha256 : undefined;
  const canAnswer =
    sha256 !== undefined && !pending && !draft.rejecting && draft.open !== null;
  const canApprove =
    sha256 !== undefined && !pending && answers.left === 0 && completed;
  const keys = [
    { hotkey: "Y", yes: true },
    { hotkey: "N", yes: false },
  ] as const;
  useHotkeys(
    keys.map(({ hotkey, yes }) => ({
      hotkey,
      callback: () => {
        answers.handleAnswer(yes);
      },
    })),
    {
      enabled: () => canAnswer && acceptsShortcuts(surface.current),
      ignoreInputs: true,
      // A held key answers one question, not the next ones too.
      requireReset: true,
      conflictBehavior: "allow",
    }
  );
  const replaced = replacedCandidate(listing, job, ctx.setAside);
  const failure = approve.error ?? reject.error;
  const setAside =
    changeSetAside &&
    (() => {
      changeSetAside([candidate.resultId], true);
    });
  // The pressed button goes away with its question, so the focus moves on.
  const moveFocus = () => {
    requestAnimationFrame(() => {
      const next = surface.current?.querySelector<HTMLButtonElement>(
        "[aria-current=step] .view-review-answers button"
      );
      const { current: approval } = approveButton;
      (
        next ?? (approval?.disabled === false ? approval : surface.current)
      )?.focus();
    });
  };
  return (
    <Inspector
      candidate={candidate}
      slot={slot}
      footer={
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
          <Button
            ref={approveButton}
            type="button"
            disabled={!canApprove}
            onClick={() => {
              if (canApprove) {
                reject.reset();
                approve.mutate({
                  expectedSha256: sha256,
                  answers: {
                    facing: true,
                    camera: true,
                    equipment: questions
                      .filter(({ reason }) => reason.kind === "equipment")
                      .map(() => true as const),
                  },
                });
              }
            }}
          >
            {approve.isPending
              ? "Approving…"
              : `Approve ${viewName(view.facing)}`}
          </Button>
          <p>{approvalHint(answers.left, completed)}</p>
        </>
      }
    >
      <div ref={surface} className="view-review-body" tabIndex={-1}>
        {!completed && <TurnNotice ctx={ctx} job={job} slot={slot} />}
        <PreviewNotice preview={preview} onSetAside={setAside} />
        {sha256 !== undefined && (
          <QuestionList
            view={view}
            questions={questions}
            answers={draft}
            crops={crops}
            pending={pending}
            onOpen={(index) => {
              answers.change({
                open: index,
                rejecting: false,
                yes: draft.yes.map((yes, place) => yes && place !== index),
              });
              moveFocus();
            }}
            onAnswer={(yes) => {
              answers.handleAnswer(yes);
              if (yes) {
                moveFocus();
              }
            }}
            onNote={(note) => {
              answers.change({ note });
            }}
            onCancel={() => {
              answers.change({ rejecting: false });
              moveFocus();
            }}
            onReject={() => {
              const reason = questions[draft.open ?? -1]?.reason;
              if (reason !== undefined && !pending) {
                approve.reset();
                reject.mutate({ reason, note: draft.note });
              }
            }}
          />
        )}
        {replaced && (
          <p className="view-review-replaces">
            Replaces <b>{shortCandidateId(replaced)}, rejected</b>
          </p>
        )}
      </div>
    </Inspector>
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
      candidate={candidate}
      slot={slot}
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
    .flatMap(({ view: item, distance }) =>
      item?.state === "approved" ? [{ item, distance }] : []
    )
    .toSorted(
      (a, b) =>
        Number(sameSides(b.item.facing, facing)) -
          Number(sameSides(a.item.facing, facing)) || a.distance - b.distance
    );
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
        <p>{preview.isError ? "Picture not readable" : "Loading…"}</p>
      ) : (
        <img src={png} alt={`New ${facingWords[facing].name} view`} />
      ),
  };
  const { short } = facingWords[facing];
  const crops = [
    ...(png === undefined ? [] : [{ label: `New ${short}`, png }]),
    ...(comparison.data === undefined
      ? []
      : [
          {
            label:
              compared === undefined
                ? `Approved ${characterName}`
                : `Approved ${facingWords[compared.item.facing].short}`,
            png: comparison.data,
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
