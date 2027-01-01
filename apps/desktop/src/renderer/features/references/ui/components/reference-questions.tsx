import { referenceErrors, referenceErrorSchema } from "@gameartcraft/contracts";
import type {
  AnswerReferenceCheckInput,
  JobReferences,
  LibraryRecord,
  Project,
  ReferenceCheck,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { cn } from "@gameartcraft/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";

import { acceptsShortcuts, referenceShortcuts } from "../../../../shortcuts";
import { referenceEvidence, useReferencePicture } from "./reference-review";
import type { ReferenceReview } from "./reference-review";

type Purpose = ReferenceCheck["purpose"];
type Answer = NonNullable<ReferenceCheck["answer"]>;

const lookAt: Record<Purpose, string> = {
  character: "face, armour and colours",
  pose: "arm and feet",
};

/** "Knight, thrust" names its pose after the comma. */
function questionText(purpose: Purpose, name: string) {
  if (purpose === "character") {
    return `Is this still ${name}?`;
  }
  const comma = name.lastIndexOf(",");
  const pose = comma === -1 ? "" : name.slice(comma + 1).trim();
  return pose === "" ? `Is this the pose of ${name}?` : `Is this the ${pose}?`;
}

const box =
  "rounded-card bg-workbench-surface-quiet w-full border-solid p-3.5 text-left";
const titleText = "text-subhead leading-[22px] font-semibold wrap-anywhere";

function GivenAnswer({ answer }: { answer: Answer }) {
  const Icon = answer === "yes" ? Check : X;
  return (
    <span
      className={cn(
        "text-data flex shrink-0 items-center gap-[5px] leading-[19px] font-semibold",
        answer === "yes"
          ? "text-workbench-success"
          : "text-workbench-danger-soft"
      )}
    >
      <Icon aria-hidden="true" className="size-[15px]" strokeWidth={2.8} />
      {answer === "yes" ? "Yes" : "No"}
    </span>
  );
}

function PicturePair({
  purpose,
  reference,
  candidate,
}: {
  purpose: Purpose;
  reference?: string;
  candidate?: string;
}) {
  const pictures = [
    {
      label: purpose === "pose" ? "Pose image" : "Character image",
      src: reference,
    },
    { label: "Candidate", src: candidate },
  ];
  return (
    <div className="grid grid-cols-2 gap-2">
      {pictures.map(({ label, src }) => (
        <figure key={label} className="m-0 grid gap-1">
          <span className="rounded-control border-workbench-border bg-workbench-preview grid h-28 place-items-center overflow-hidden border">
            {src !== undefined && (
              <img
                src={src}
                alt={label}
                className="size-24 object-contain [image-rendering:pixelated]"
              />
            )}
          </span>
          <figcaption className="text-caption text-workbench-label-text">
            {label}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

function Question({
  review,
  projectId,
  records,
  check,
  position,
  open,
  locked,
  note,
  candidateImage,
  saving,
  failure,
  onOpen,
  onAnswer,
}: {
  review: ReferenceReview;
  projectId: string;
  records: Project["generationRecords"] | undefined;
  check: ReferenceCheck;
  position?: string;
  open: boolean;
  locked: boolean;
  note?: (sha256: string | undefined) => string | undefined;
  /** Shows the Reference and the Candidate side by side. */
  candidateImage?: { src?: string };
  saving: boolean;
  failure?: string;
  onOpen: () => void;
  onAnswer: (answer: Answer) => void;
}) {
  const titleId = useId();
  const picture = useReferencePicture(
    review,
    projectId,
    records,
    check.resultId
  );
  const title = questionText(check.purpose, picture.name);
  if (!open) {
    const content = (
      <>
        <span className={cn(titleText, "min-w-0 flex-1")}>{title}</span>
        {check.answer === null ? (
          <span className="text-label text-workbench-label-text font-mono leading-[18px]">
            {position}
          </span>
        ) : (
          <GivenAnswer answer={check.answer} />
        )}
      </>
    );
    const row = cn(
      box,
      "border-workbench-border flex items-center gap-2 border"
    );
    return locked ? (
      <div className={row}>{content}</div>
    ) : (
      <Button
        type="button"
        variant="ghost"
        title={check.answer === null ? undefined : "Change this answer"}
        className={cn(
          row,
          "hover:bg-workbench-panel h-auto justify-start whitespace-normal"
        )}
        onClick={onOpen}
      >
        {content}
      </Button>
    );
  }
  const hint = note?.(picture.sha256);
  return (
    <section
      aria-labelledby={titleId}
      data-open-question
      tabIndex={-1}
      className={cn(
        box,
        "border-workbench-selection-light grid gap-2.5 border-2 outline-none"
      )}
    >
      <header className="flex items-center gap-2">
        <h4 id={titleId} className={cn(titleText, "min-w-0 flex-1")}>
          {title}
        </h4>
        <span className="text-label text-workbench-label-text font-mono leading-[18px]">
          {position}
        </span>
      </header>
      {candidateImage && (
        <PicturePair
          purpose={check.purpose}
          reference={picture.image.data}
          candidate={candidateImage.src}
        />
      )}
      {hint !== undefined && (
        <p className="text-data text-workbench-muted-text leading-5">{hint}</p>
      )}
      <div className="flex gap-2">
        {(["yes", "no"] as const).map((answer) => (
          <Button
            key={answer}
            type="button"
            variant="secondary"
            className="text-data h-10 flex-1 basis-0 px-4 leading-[18px]"
            aria-keyshortcuts={referenceShortcuts[answer]}
            aria-pressed={check.answer === answer}
            disabled={saving}
            focusableWhenDisabled
            onClick={() => {
              onAnswer(answer);
            }}
          >
            {answer === "yes" ? "Yes" : "No"}
            <kbd
              aria-hidden="true"
              className="text-caption text-workbench-faint-text font-mono leading-[17px] font-normal"
            >
              {answer === "yes" ? "Y" : "N"}
            </kbd>
          </Button>
        ))}
      </div>
      {failure !== undefined && (
        <p role="alert" className="text-label text-workbench-danger-soft">
          {failure}
        </p>
      )}
    </section>
  );
}

function answerFailure(error: unknown) {
  const code = referenceErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  ).data;
  return code === undefined
    ? "The answer couldn’t be saved. Try again."
    : referenceErrors[code].message;
}

/** Tells the reviewer when Codex gave no proof that it used a picture. */
function unconfirmedNote(
  generation: LibraryRecord["generation"] | undefined,
  references: JobReferences,
  { purpose, resultId }: ReferenceCheck,
  sha256: string | undefined
) {
  const look = `so look at the ${lookAt[purpose]} yourself.`;
  if (references.kept.some((item) => item.resultId === resultId)) {
    return `The ${purpose} image stayed on this device, ${look}`;
  }
  return !generation ||
    referenceEvidence(generation, { purpose, resultId }, sha256).confirmed
    ? undefined
    : `Codex did not confirm the ${purpose} image, ${look}`;
}

export function ReferenceQuestions({
  review,
  projectId,
  records,
  resultId,
  references,
  generation,
  locked,
  candidateImage,
}: {
  review: ReferenceReview;
  projectId: string;
  records: Project["generationRecords"] | undefined;
  resultId: string;
  references: JobReferences;
  generation: LibraryRecord["generation"] | undefined;
  /** An approved Candidate keeps the answers it was approved with. */
  locked: boolean;
  candidateImage?: { src?: string };
}): ReactNode {
  const surface = useRef<HTMLDivElement>(null);
  const [reopened, setReopened] = useState<string>();
  const queries = useQueryClient();
  const input = { projectId, resultId };
  const checks = useQuery(
    review.references.checks.queryOptions({
      input,
      networkMode: "always",
      retry: false,
    })
  );
  const save = useMutation(
    review.references.answerCheck.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: (saved) => {
        queries.setQueryData(
          review.references.checks.queryKey({ input }),
          saved
        );
        setReopened(undefined);
        // An edited copy of this Candidate shares its answers.
        void queries.invalidateQueries({
          queryKey: review.references.checks.key(),
        });
      },
    })
  );
  const questions = checks.data ?? [];
  const current = locked
    ? undefined
    : (questions.find((check) => check.resultId === reopened) ??
      questions.find(({ answer }) => answer === null));
  const answerWith = (answer: AnswerReferenceCheckInput["answer"]) => {
    if (current !== undefined && !save.isPending) {
      save.mutate({
        ...input,
        purpose: current.purpose,
        referenceResultId: current.resultId,
        answer,
      });
    }
  };
  useHotkeys(
    (["yes", "no"] as const).map((answer) => ({
      hotkey: referenceShortcuts[answer],
      callback: (event) => {
        // A held key must not answer the next question too.
        if (!event.repeat) {
          answerWith(answer);
        }
      },
    })),
    {
      enabled: () => current !== undefined && acceptsShortcuts(surface.current),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      conflictBehavior: "allow",
    }
  );
  // The answered card's buttons are gone; keep the keyboard on the questions.
  const settledAt =
    save.isSuccess || save.isError ? save.submittedAt : undefined;
  useEffect(() => {
    if (settledAt !== undefined && document.activeElement === document.body) {
      surface.current
        ?.querySelector<HTMLElement>("[data-open-question], button")
        ?.focus({ preventScroll: true });
    }
  }, [settledAt]);
  if (checks.data !== undefined && questions.length === 0) {
    return null;
  }
  return (
    <div
      ref={surface}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A fieldset would announce every answer button with the full legend.
      role="group"
      aria-label="Compare with the Reference images"
      className={cn(
        "grid shrink-0 gap-3.5",
        candidateImage && "border-workbench-divider border-b p-5"
      )}
    >
      {checks.isPending && (
        <output className="text-data text-workbench-muted-text">
          Reading the questions…
        </output>
      )}
      {checks.data === undefined && checks.isError && (
        <div role="alert" className="grid justify-items-start gap-2.5">
          <p className="text-data text-workbench-danger-soft leading-5">
            The questions couldn’t be read. Check the project files.
          </p>
          <Button
            type="button"
            variant="secondary"
            size="compact"
            disabled={checks.isFetching}
            focusableWhenDisabled
            onClick={() => {
              void checks.refetch();
            }}
          >
            Read again
          </Button>
        </div>
      )}
      {questions.map((check, index) => (
        <Question
          key={check.resultId}
          review={review}
          projectId={projectId}
          records={records}
          check={check}
          position={
            questions.length > 1
              ? `${index + 1}/${questions.length}`
              : undefined
          }
          open={check === current}
          locked={locked}
          note={(sha256) =>
            unconfirmedNote(generation, references, check, sha256)
          }
          candidateImage={candidateImage}
          saving={save.isPending}
          failure={save.isError ? answerFailure(save.error) : undefined}
          onOpen={() => {
            save.reset();
            setReopened(check.resultId);
          }}
          onAnswer={answerWith}
        />
      ))}
    </div>
  );
}
