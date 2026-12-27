import type { ClipPreview } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { ReactNode } from "react";

import { joinLabels } from "../store/join-labels";
import { poseLabel } from "./clip-frame-state";
import type { PoseState } from "./clip-frame-state";

/** The approved Revision every frame of the clip is drawn from. */
export interface ClipReferenceView {
  data?: string;
  failed: boolean;
  name: string;
  /** Such as "A-01/R2"; absent when the record is not in this project. */
  revision?: string;
}

type StepTone = "current" | "done" | "failed" | "open";

/** The two steps of a fix: choose it, then check what came back. */
export function FixSteps({
  steps,
}: {
  steps: readonly [
    first: { label: string; tone: StepTone },
    second: { label: string; tone: StepTone },
  ];
}) {
  return (
    <ol className="clip-fix-steps" aria-label="Fix steps">
      {steps.map(({ label, tone }, index) => (
        <li
          key={label}
          data-tone={tone}
          aria-current={
            tone === "current" || tone === "failed" ? "step" : undefined
          }
        >
          <span aria-hidden="true">{tone === "done" ? "✓" : index + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

export function InspectorHeading({
  label,
  pose,
  children,
}: {
  label: string;
  pose: number;
  children?: ReactNode;
}) {
  return (
    <div className="clip-inspector-heading">
      <h3>
        {label} <span>· Pose {pose + 1}</span>
      </h3>
      {children}
    </div>
  );
}

const problemWords: Partial<Record<PoseState["kind"], string>> = {
  missing: "missing",
  marked: "marked",
};

/** Walks through the poses that still need a fix. */
export function ProblemStepper({
  clip,
  states,
  pose,
  inspect,
}: {
  clip: ClipPreview;
  states: readonly PoseState[];
  pose: number;
  inspect: (pose: number) => void;
}) {
  const problems = states.flatMap(({ kind }, index) =>
    problemWords[kind] === undefined ? [] : [index]
  );
  const position = problems.indexOf(pose);
  if (position === -1) {
    return null;
  }
  const previous = problems[position - 1];
  const next = problems[position + 1];
  return (
    <div className="clip-problem-stepper">
      <p>
        Problem{" "}
        <strong>
          {position + 1} of {problems.length}
        </strong>
      </p>
      {problems.length > 1 && (
        <>
          <Button
            type="button"
            variant="ghost"
            aria-label="Previous problem"
            disabled={previous === undefined}
            onClick={() => {
              if (previous !== undefined) {
                inspect(previous);
              }
            }}
          >
            ◀{" "}
            {previous === undefined
              ? "prev"
              : poseLabel(clip.playbackCells, previous)}
          </Button>
          <Button
            type="button"
            variant="ghost"
            aria-label="Next problem"
            disabled={next === undefined}
            onClick={() => {
              if (next !== undefined) {
                inspect(next);
              }
            }}
          >
            {next === undefined ? "next" : poseLabel(clip.playbackCells, next)}{" "}
            ▶
          </Button>
        </>
      )}
    </div>
  );
}

export function ProblemCard({
  clip,
  pose,
  label,
  reference,
}: {
  clip: ClipPreview;
  pose: number;
  label: string;
  reference: ClipReferenceView;
}) {
  const frame = clip.poses[pose];
  return (
    <div className="clip-problem-card">
      <div>
        <span className="clip-tile">
          {reference.data !== undefined && <img alt="" src={reference.data} />}
        </span>
        <span className="clip-tile" data-tone="warning">
          {frame && <img alt="" src={frame.png} />}
        </span>
      </div>
      <div>
        <strong>
          {frame ? `You marked ${label}` : `${label} has no drawing`}
        </strong>
        <p>
          {frame
            ? `Compare it with ${reference.name}, then choose a fix.`
            : `The sheet cell for pose ${pose + 1} came back empty.`}
        </p>
      </div>
    </div>
  );
}

/** What a redraw sends and what it leaves alone. Only the approved Revision
 * and the description go to the AI; the neighbours are shown as locked. */
export function RedrawContext({
  clip,
  pose,
  label,
  reference,
  heading,
}: {
  clip: ClipPreview;
  pose: number;
  label: string;
  reference: ClipReferenceView;
  heading: string;
}) {
  const neighbour = (index: number) => {
    const frame = clip.poses[index];
    return frame === undefined ? null : (
      <li>
        <span className="clip-tile">
          {frame && <img alt="" src={frame.png} />}
        </span>
        {poseLabel(clip.playbackCells, index)} · lock
      </li>
    );
  };
  return (
    <div className="clip-redraw-context">
      <p>{heading}</p>
      <ul>
        {neighbour(pose - 1)}
        <li data-target>
          <span className="clip-tile" data-tone="target" aria-hidden="true">
            ?
          </span>
          {label} new
        </li>
        {neighbour(pose + 1)}
        <li className="clip-redraw-plus" aria-hidden="true">
          +
        </li>
        <li data-reference>
          <span className="clip-tile" data-tone="reference">
            {reference.data !== undefined && (
              <img alt="Approved character Revision" src={reference.data} />
            )}
          </span>
          {reference.revision ?? "Reference"}
        </li>
      </ul>
      {reference.failed && (
        <p role="alert">Approved Revision preview unavailable.</p>
      )}
    </div>
  );
}

/** The way to the clip editor opens once every frame is decided. */
export function InspectorFooter({
  clip,
  states,
  pose,
  children,
  note,
  editClip,
}: {
  clip: ClipPreview;
  states: readonly PoseState[];
  pose: number;
  children?: ReactNode;
  note?: string;
  /** Opens this clip in the clip editor. */
  editClip?: () => void;
}) {
  const label = (index: number) => poseLabel(clip.playbackCells, index);
  const others = clip.poses.flatMap((_, index) =>
    index === pose ? [] : [label(index)]
  );
  const open = states.flatMap(({ kind }, index) =>
    kind === "ready" ? [] : [label(index)]
  );
  return (
    <div className="clip-inspector-footer">
      {children}
      <Button
        type="button"
        variant="secondary"
        disabled={open.length > 0 || editClip === undefined}
        onClick={editClip}
      >
        Continue to clip edit
      </Button>
      <p>
        {note ?? `${joinLabels(others)} stay exactly as they are.`}{" "}
        {open.length > 0 && `Decide ${joinLabels(open)} first.`}
      </p>
    </div>
  );
}
