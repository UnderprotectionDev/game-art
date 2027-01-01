import type {
  JobReferences,
  LibraryRecord,
  PickedReference,
  Project,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { cn } from "@gameartcraft/ui/lib/utils";
import { ArrowRight, Check, Minus, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { purposes, PurposeSwatch } from "./purpose";
import { referenceEvidence, useReferencePicture } from "./reference-review";
import type { ReferenceReview } from "./reference-review";

/** How far the selected attempt got: still working, ended without a finished
 * Candidate, or finished with one whose record can be read. */
export type SentStage =
  | { kind: "waiting" }
  | { kind: "working" }
  | { kind: "ended"; sent: boolean }
  | { kind: "reading" }
  | { kind: "unreadable"; retry: () => void }
  | { kind: "recorded"; generation: NonNullable<LibraryRecord["generation"]> };

interface Pictures {
  review: ReferenceReview;
  projectId: string;
  records: Project["generationRecords"] | undefined;
}

const outcomes = {
  confirmed: {
    title: "Codex confirms it",
    text: "Same file, same version.",
    tone: "success",
  },
  noAnswer: {
    title: "No answer from Codex",
    text: "Sent, but not confirmed.",
    tone: "warning",
  },
  unrecorded: {
    title: "No record of this image",
    text: "The Candidate’s record does not list it.",
    tone: "warning",
  },
  pending: {
    title: "Not confirmed yet",
    text: "The confirmation comes with the Candidate.",
    tone: "quiet",
  },
  ended: {
    title: "No confirmation",
    text: "This attempt ended without a Candidate.",
    tone: "quiet",
  },
  reading: {
    title: "Reading the record…",
    text: "The confirmation is saved with the Candidate.",
    tone: "quiet",
  },
  unreadable: {
    title: "Couldn’t read the record",
    text: "Check the project files.",
    tone: "warning",
  },
} as const;
const marks = {
  success: { Icon: Check, className: "text-workbench-success", stroke: 2.8 },
  warning: {
    Icon: TriangleAlert,
    className: "text-workbench-warning",
    stroke: 2,
  },
  quiet: { Icon: Minus, className: "text-workbench-label-text", stroke: 2 },
};

function pictureStatus(
  stage: SentStage,
  picked: PickedReference,
  sha256: string | undefined
): { sent: string; outcome: keyof typeof outcomes; confirmedSha?: string } {
  if (stage.kind === "recorded") {
    const evidence = referenceEvidence(stage.generation, picked, sha256);
    if (evidence.sent === undefined) {
      return { sent: "Not recorded", outcome: "unrecorded" };
    }
    return evidence.confirmed
      ? {
          sent: "Sent",
          outcome: "confirmed",
          confirmedSha: evidence.confirmed.sha256,
        }
      : { sent: "Sent", outcome: "noAnswer" };
  }
  if (stage.kind === "ended") {
    return { sent: stage.sent ? "Sent" : "Not sent", outcome: "ended" };
  }
  if (stage.kind === "reading" || stage.kind === "unreadable") {
    return { sent: "Sent", outcome: stage.kind };
  }
  return {
    sent: stage.kind === "waiting" ? "Waiting to send" : "Sent",
    outcome: "pending",
  };
}

const shaText = "text-label text-workbench-muted-text font-mono leading-[18px]";

function Sha({ value }: { value: string }) {
  return (
    <p className={shaText} title={value}>
      sha {value.slice(0, 4)}…{value.slice(-4)}
    </p>
  );
}

function SentRow({
  picked,
  stage,
  ...pictures
}: Pictures & { picked: PickedReference; stage: SentStage }) {
  const picture = useReferencePicture(
    pictures.review,
    pictures.projectId,
    pictures.records,
    picked.resultId
  );
  const status = pictureStatus(stage, picked, picture.sha256);
  const outcome = outcomes[status.outcome];
  const mark = marks[outcome.tone];
  const sha256 =
    (stage.kind === "recorded"
      ? referenceEvidence(stage.generation, picked, picture.sha256).sent?.sha256
      : undefined) ?? picture.sha256;
  return (
    <li className={rowGrid}>
      <div className="rounded-card border-workbench-border bg-workbench-preview relative grid h-[250px] place-items-center overflow-hidden border @max-[768px]:h-[176px]">
        {picture.image.data !== undefined && (
          <img
            src={picture.image.data}
            alt={picture.name}
            className="size-[204.8px] object-contain [image-rendering:pixelated] @max-[768px]:size-[128px]"
          />
        )}
        {picture.image.isError && (
          <p
            role="alert"
            className="text-label text-workbench-danger-soft px-3 text-center"
          >
            This image can’t be shown. Check the project files.
          </p>
        )}
        <span className="rounded-card border-pixel-edge bg-workbench-sidebar text-label absolute top-3 left-3 flex h-7 items-center gap-[7px] border px-2.5 leading-[18px] font-semibold">
          <PurposeSwatch purpose={picked.purpose} className="size-[9px]" />
          {purposes[picked.purpose].label}
        </span>
      </div>
      <div className="grid gap-1.5">
        <h3 className="text-[17px] leading-6 wrap-anywhere">{picture.name}</h3>
        <p className="text-label text-workbench-label-text font-mono leading-[18px]">
          {picture.version}
        </p>
        {sha256 !== undefined && <Sha value={sha256} />}
        <p className="text-data flex items-center gap-1.5 leading-[19px] font-medium">
          {status.sent === "Sent" && (
            <Check
              aria-hidden="true"
              className="size-3.5 shrink-0"
              strokeWidth={2.6}
            />
          )}
          {status.sent}
        </p>
      </div>
      <ArrowRight
        aria-hidden="true"
        className="text-workbench-label-text size-6"
      />
      <div className="rounded-card border-workbench-border bg-workbench-surface-quiet grid gap-1.5 border p-3.5">
        <h4 className="text-subhead flex items-center gap-2 leading-[22px]">
          <mark.Icon
            aria-hidden="true"
            className={cn("size-[17px] shrink-0", mark.className)}
            strokeWidth={mark.stroke}
          />
          {outcome.title}
        </h4>
        <p
          className={cn(
            "text-data text-workbench-muted-text",
            status.confirmedSha === undefined ? "leading-5" : "leading-[19px]"
          )}
        >
          {outcome.text}
        </p>
        {status.confirmedSha !== undefined && (
          <Sha value={status.confirmedSha} />
        )}
        {stage.kind === "unreadable" && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="justify-self-start"
            onClick={() => {
              stage.retry();
            }}
          >
            Read again
          </Button>
        )}
      </div>
    </li>
  );
}

function KeptPicture({
  picked,
  review,
  projectId,
  records,
}: Pictures & { picked: PickedReference }) {
  const { image, name } = useReferencePicture(
    review,
    projectId,
    records,
    picked.resultId
  );
  return (
    <li className="text-data text-workbench-muted-text flex items-center gap-3 leading-[19px]">
      <span className="rounded-control border-pixel-edge grid size-11 shrink-0 place-items-center overflow-hidden border bg-(image:--jobs-checker) bg-size-[8px_8px]">
        {image.data !== undefined && (
          <img
            src={image.data}
            alt=""
            className="size-[41.6px] object-contain [image-rendering:pixelated]"
          />
        )}
      </span>
      {name}, {purposes[picked.purpose].label.toLowerCase()}
    </li>
  );
}

const rowGrid =
  "grid grid-cols-[240px_150px_24px_minmax(0,300px)] items-center gap-x-[18px] @max-[768px]:grid-cols-[168px_minmax(0,150px)_24px_minmax(0,1fr)]";
const columnTitle = "text-body leading-[21px]";

/** What left this Mac, beside what Codex says it used. */
export function SentImages({
  references,
  stage,
  ...pictures
}: Pictures & { references: JobReferences; stage: SentStage }): ReactNode {
  return (
    <div className="@container grid gap-[22px]">
      <div className={rowGrid}>
        <h3 className={cn(columnTitle, "col-span-3")}>Sent from this device</h3>
        <h3 className={columnTitle}>Confirmed by Codex</h3>
      </div>
      <ul className="grid gap-[22px]" aria-label="Sent images">
        {references.sent.map((picked) => (
          <SentRow
            key={picked.resultId}
            {...pictures}
            picked={picked}
            stage={stage}
          />
        ))}
      </ul>
      {references.kept.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-data text-workbench-label-text leading-[19px] font-normal!">
            Stayed on this device
          </h3>
          <ul
            className="flex flex-wrap gap-3"
            aria-label="Stayed on this device"
          >
            {references.kept.map((picked) => (
              <KeptPicture
                key={picked.resultId}
                {...pictures}
                picked={picked}
              />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
