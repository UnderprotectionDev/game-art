import type { ViewPlan, ViewRejection } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import { acceptsShortcuts } from "../../../../shortcuts";
import type { ViewQuestion } from "./view-review-model";
import { QuestionList } from "./view-review-questions";
import type { Crop, ReviewAnswers } from "./view-review-questions";

interface ReviewDraft extends ReviewAnswers {
  /** What the answers are about. */
  subject?: string;
}
const noAnswers: ReviewDraft = {
  yes: [],
  open: 0,
  rejecting: false,
  note: "",
};

/** The answers of one review. They end when its subject changes. */
export function useAnswers(subject: string | undefined, count: number) {
  const store = useCreateStore<ReviewDraft>(noAnswers);
  const draft = useSelector(store, (state) =>
    state.subject === subject ? state : noAnswers
  );
  const change = (next: Partial<ReviewDraft>) => {
    store.setState(() => ({ ...draft, ...next, subject }));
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

export function approvalHint(
  left: number,
  { others, blocked }: { others: string; blocked?: string }
) {
  if (blocked !== undefined) {
    return `${blocked} ${others}`;
  }
  if (left > 0) {
    return `${left === 1 ? "Answer the last question first." : "Answer every question first."} ${others}`;
  }
  return others;
}

/** The right column of a direction review. */
export function Inspector({
  label,
  title,
  attempt,
  children,
  footer,
  decided = false,
}: {
  label: string;
  title: string;
  /** Missing once the job left the journal. */
  attempt: number | undefined;
  children: ReactNode;
  footer: ReactNode;
  /** The questions are over and the footer says where to go. */
  decided?: boolean;
}) {
  const next = useRef<HTMLElement>(null);
  useEffect(() => {
    // The pressed decision is gone, so Enter goes on from here.
    if (decided && document.activeElement === document.body) {
      next.current?.querySelector("button")?.focus();
    }
  }, [decided]);
  return (
    <aside className="view-review-inspector" aria-label={label}>
      <div>
        <header>
          <h3>{title}</h3>
          {attempt !== undefined && <span>Attempt {attempt}</span>}
        </header>
        {children}
      </div>
      <footer ref={next}>{footer}</footer>
    </aside>
  );
}

const keys = [
  { hotkey: "Y", yes: true },
  { hotkey: "N", yes: false },
] as const;

/** One question at a time, and the approval they lead to. */
export function QuestionInspector({
  label,
  title,
  attempt,
  subject,
  plan,
  questions,
  answers,
  crops,
  ready,
  completed,
  approving,
  rejecting,
  hint,
  notice,
  failure,
  children,
  onApprove,
  onReject,
}: Pick<Parameters<typeof Inspector>[0], "label" | "title" | "attempt"> & {
  /** What is approved or rejected: "north-west view". */
  subject: string;
  plan: ViewPlan;
  questions: readonly ViewQuestion[];
  answers: ReturnType<typeof useAnswers>;
  crops: readonly Crop[];
  /** The picture is on screen, so it can be judged. */
  ready: boolean;
  /** The core accepts an approval now. */
  completed: boolean;
  approving: boolean;
  rejecting: boolean;
  hint: string;
  /** Above the questions. */
  notice?: ReactNode;
  /** Why the last decision was refused, and what to do about it. */
  failure?: ReactNode;
  /** Below the questions. */
  children?: ReactNode;
  onApprove: () => void;
  onReject: (rejection: ViewRejection) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const approveButton = useRef<HTMLButtonElement>(null);
  const { draft } = answers;
  const pending = approving || rejecting;
  const canAnswer =
    ready && !pending && !draft.rejecting && draft.open !== null;
  const canApprove = ready && !pending && answers.left === 0 && completed;
  // The answered question closes, so the focus moves to the next one or to the
  // approval.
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
  useHotkeys(
    keys.map(({ hotkey, yes }) => ({
      hotkey,
      callback: () => {
        answers.handleAnswer(yes);
        if (yes) {
          moveFocus();
        }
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
  return (
    <Inspector
      label={label}
      title={title}
      attempt={attempt}
      footer={
        <>
          {failure}
          <Button
            ref={approveButton}
            type="button"
            disabled={!canApprove}
            onClick={() => {
              if (canApprove) {
                onApprove();
              }
            }}
          >
            {approving ? "Approving…" : `Approve ${subject}`}
          </Button>
          <p>{hint}</p>
        </>
      }
    >
      <div ref={surface} className="view-review-body" tabIndex={-1}>
        {notice}
        {ready && (
          <QuestionList
            subject={subject}
            plan={plan}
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
                onReject({ reason, note: draft.note });
              }
            }}
          />
        )}
        {children}
      </div>
    </Inspector>
  );
}
