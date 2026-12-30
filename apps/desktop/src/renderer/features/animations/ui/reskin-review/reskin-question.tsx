import { Button } from "@gameartcraft/ui/components/button";
import { Checkbox } from "@gameartcraft/ui/components/checkbox";
import type { KeyboardEvent, ReactNode } from "react";

export const reviewReasons = {
  identity: [
    "Silhouette changed",
    "Colors changed",
    "Clothing or equipment changed",
    "Face or identifying details changed",
  ],
  motion: [
    "Steps are too small",
    "Wrong foot in front",
    "Arms do not swing",
    "Feet slide on the ground",
  ],
} as const;

export type ReviewCheck = keyof typeof reviewReasons;

export function ReskinQuestion({
  question,
  kind,
  answer,
  reasons,
  active,
  compact,
  disabled,
  evidence,
  onAnswer,
  onReason,
}: {
  question: string;
  kind: ReviewCheck;
  answer: boolean | null;
  reasons: readonly string[];
  active: boolean;
  compact: boolean;
  disabled: boolean;
  evidence: ReactNode;
  onAnswer: (result: boolean | null) => void;
  onReason: (reason: string, checked: boolean) => void;
}) {
  const pickByKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (
      !active ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    ) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === "y" || key === "n") {
      event.preventDefault();
      onAnswer(key === "y");
    }
  };
  return (
    <fieldset
      className="reskin-question"
      aria-label={question}
      disabled={disabled}
      data-active={active ? true : undefined}
      data-answer={answer ?? undefined}
    >
      <div className="reskin-question-heading">
        <h4>{question}</h4>
        {answer === null && active && (
          <span className="reskin-question-step">
            {kind === "identity" ? "1/2" : "2/2"}
          </span>
        )}
        {answer !== null && (
          <Button
            type="button"
            variant="ghost"
            size="compact"
            aria-label={`Change answer to: ${question}`}
            onClick={() => {
              onAnswer(null);
            }}
          >
            {answer ? "✓ Yes" : "× No"}
          </Button>
        )}
      </div>
      {!compact && evidence}
      {answer === null && (
        <>
          {kind === "motion" && (
            <p>Play it and watch the feet, stride and timing.</p>
          )}
          <div className="reskin-answers">
            <Button
              type="button"
              variant="secondary"
              aria-keyshortcuts={active ? "Y" : undefined}
              onKeyDown={pickByKey}
              onClick={() => {
                onAnswer(true);
              }}
            >
              Yes <kbd aria-hidden="true">Y</kbd>
            </Button>
            <Button
              type="button"
              variant="secondary"
              aria-keyshortcuts={active ? "N" : undefined}
              onKeyDown={pickByKey}
              onClick={() => {
                onAnswer(false);
              }}
            >
              No <kbd aria-hidden="true">N</kbd>
            </Button>
          </div>
        </>
      )}
      {answer === false && (
        <fieldset className="reskin-reasons">
          <legend>What is off?</legend>
          {reviewReasons[kind].map((reason) => (
            <label key={reason}>
              <Checkbox
                checked={reasons.includes(reason)}
                onCheckedChange={(checked) => {
                  onReason(reason, checked);
                }}
              />
              {reason}
            </label>
          ))}
        </fieldset>
      )}
    </fieldset>
  );
}

export interface ReviewPicture {
  caption: string;
  image: string | undefined;
}

export function ReskinEvidence({
  pair,
  feet,
}: {
  pair: readonly [ReviewPicture, ReviewPicture];
  feet?: boolean;
}) {
  return (
    <div
      className="reskin-evidence"
      data-feet={feet === true ? true : undefined}
    >
      {pair.map(({ caption, image }) => (
        <figure key={caption}>
          <div>
            {image === undefined ? (
              <span>Preview unavailable</span>
            ) : (
              <img alt="" src={image} />
            )}
          </div>
          <figcaption title={caption}>{caption}</figcaption>
        </figure>
      ))}
    </div>
  );
}
