import { VIEW_NOTE_MAX_LENGTH } from "@gameartcraft/contracts";
import type { ViewPlan, ViewRejection } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { CheckIcon } from "lucide-react";
import { useId } from "react";
import type { ReactNode } from "react";

import type { ViewQuestion } from "./view-review-model";
import { rejectionWords } from "./view-words";

export interface Crop {
  label: string;
  picture: ReactNode;
}

function Crops({ crops }: { crops: readonly Crop[] }) {
  return (
    <ul className="view-review-crops">
      {crops.map(({ label, picture }) => (
        <li key={label}>
          <span>{picture}</span>
          {label}
        </li>
      ))}
    </ul>
  );
}

function RejectForm({
  subject,
  plan,
  reason,
  note,
  pending,
  onNote,
  onReject,
  onCancel,
}: {
  subject: string;
  plan: ViewPlan;
  reason: ViewRejection["reason"];
  note: string;
  pending: boolean;
  onNote: (note: string) => void;
  onReject: () => void;
  onCancel: () => void;
}) {
  const noteId = useId();
  return (
    <form
      className="view-review-reject"
      onSubmit={(event) => {
        event.preventDefault();
        onReject();
      }}
    >
      <p>
        Reason: <b>{rejectionWords({ reason, note }, plan)}</b>
      </p>
      <label htmlFor={noteId}>What should change? (optional)</label>
      <Textarea
        id={noteId}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- Answering No opens this field.
        autoFocus
        value={note}
        maxLength={VIEW_NOTE_MAX_LENGTH}
        disabled={pending}
        onChange={(event) => {
          onNote(event.target.value);
        }}
      />
      <Button type="submit" variant="destructive" disabled={pending}>
        {pending ? "Rejecting…" : `Reject ${subject}`}
      </Button>
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={onCancel}
      >
        Cancel
      </Button>
    </form>
  );
}

export interface ReviewAnswers {
  yes: readonly boolean[];
  /** The question that is open, if any is left. */
  open: number | null;
  /** The open question was answered with No. */
  rejecting: boolean;
  note: string;
}

export function QuestionList({
  subject,
  plan,
  questions,
  answers,
  crops,
  pending,
  onOpen,
  onAnswer,
  onNote,
  onReject,
  onCancel,
}: {
  /** "north-west view" */
  subject: string;
  plan: ViewPlan;
  questions: readonly ViewQuestion[];
  answers: ReviewAnswers;
  crops: readonly Crop[];
  pending: boolean;
  onOpen: (index: number) => void;
  onAnswer: (yes: boolean) => void;
  onNote: (note: string) => void;
  onReject: () => void;
  onCancel: () => void;
}) {
  return (
    <ol className="view-review-questions" aria-label="Questions">
      {questions.map(({ text, hint, reason }, index) => {
        if (index !== answers.open) {
          return (
            <li key={text}>
              <button
                type="button"
                disabled={pending}
                title="Answer again"
                onClick={() => {
                  onOpen(index);
                }}
              >
                <strong>{text}</strong>
                {answers.yes[index] && (
                  <span className="view-review-mark" data-tone="success">
                    <CheckIcon size={15} strokeWidth={2.8} aria-hidden="true" />{" "}
                    Yes
                  </span>
                )}
              </button>
            </li>
          );
        }
        return (
          <li key={text} aria-current="step">
            <div className="view-review-question">
              <strong>{text}</strong>
              <span>
                {index + 1}/{questions.length}
              </span>
            </div>
            {reason.kind === "equipment" && <Crops crops={crops} />}
            {hint !== undefined && <p>{hint}</p>}
            {answers.rejecting ? (
              <RejectForm
                subject={subject}
                plan={plan}
                reason={reason}
                note={answers.note}
                pending={pending}
                onNote={onNote}
                onReject={onReject}
                onCancel={onCancel}
              />
            ) : (
              <div className="view-review-answers">
                {[true, false].map((yes) => (
                  <Button
                    key={String(yes)}
                    type="button"
                    variant="secondary"
                    disabled={pending}
                    aria-keyshortcuts={yes ? "Y" : "N"}
                    onClick={() => {
                      onAnswer(yes);
                    }}
                  >
                    {yes ? "Yes" : "No"}
                    <kbd aria-hidden="true">{yes ? "Y" : "N"}</kbd>
                  </Button>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
