import type {
  GenerationJob,
  VfxEffect,
  VfxIntent,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { skipToken, useQuery } from "@tanstack/react-query";

import { clockTime, jobStartedAt } from "../../../animations/ui/clip-clock";
import { Facts } from "../../../editor/ui/workspace/inspector-kit";
import { CancelJob } from "../../../jobs/ui/cancel-job";
import { shortCandidateId } from "../../../jobs/ui/job-view-model";
import type { JobsContext } from "../../../jobs/ui/workspace/types";
import { useReferencePicture } from "../../../references/ui/components/reference-review";
import type { ReferenceReview } from "../../../references/ui/components/reference-review";
import {
  capitalized,
  colourName,
  frameRange,
  framesWith,
  plural,
} from "../../store/effect";
import { Measured } from "../effect-controls";
import type { VfxQueryUtils } from "../effect-queries";

const listed = (names: readonly string[]) =>
  names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

function Part({
  review,
  ctx,
  resultId,
}: {
  review: ReferenceReview;
  ctx: JobsContext;
  resultId: string;
}) {
  const { image, name } = useReferencePicture(
    review,
    ctx.projectId,
    ctx.generationRecords,
    resultId
  );
  return (
    <figure>
      <span className="vfx-part">
        {image.data !== undefined && <img src={image.data} alt="" />}
        {image.isError && <small>not found</small>}
      </span>
      <figcaption title={name}>{name}</figcaption>
    </figure>
  );
}

/** What was sent, while some of it is still being drawn. */
export function SentSide({
  ctx,
  vfx,
  job,
  ready,
}: {
  ctx: JobsContext;
  vfx: VfxQueryUtils;
  job: GenerationJob;
  ready: readonly string[];
}) {
  const { vfx: intent, prompt, settings } = job.request;
  const size = settings?.targetSize?.width;
  const targetSize = ([64, 96, 128] as const).find((side) => side === size);
  const sent = useQuery(
    vfx.sendPreview.queryOptions({
      input:
        intent && targetSize && intent.parts.length > 0
          ? { projectId: ctx.projectId, prompt, targetSize, vfx: intent }
          : skipToken,
      networkMode: "always",
      retry: false,
      staleTime: Number.POSITIVE_INFINITY,
    })
  );
  const { image, pictures } = sent.data ?? {};
  const startedAt = jobStartedAt(job);
  const others = job.slots.length - ready.length;
  const names = ready.map((resultId) => shortCandidateId({ resultId }));
  const stay =
    names.length === 0
      ? ""
      : `${listed(names)} ${names.length === 1 ? "stays" : "stay"}. `;
  return (
    <aside className="vfx-side" aria-label="What was sent">
      <div className="vfx-side-section">
        <h2>
          {startedAt === undefined
            ? "Not sent yet"
            : `Sent at ${clockTime(startedAt)}`}
        </h2>
        {image && pictures?.[image.picture] !== undefined && (
          <span className="vfx-sent">
            <img src={pictures[image.picture]} alt="Your parts, as sent" />
          </span>
        )}
        {sent.isError && (
          <p className="vfx-warning" role="alert">
            {sent.error.message}
          </p>
        )}
        <Facts
          label="Each request"
          rows={[
            [
              "Images in each request",
              intent && intent.parts.length > 0 ? "1" : "0",
            ],
            ["Background asked for", "transparent"],
          ]}
        />
        <p>Locked for this job. Changing the form starts a new job.</p>
      </div>
      <div className="vfx-side-foot">
        <CancelJob
          jobs={ctx.jobs}
          projectId={ctx.projectId}
          job={job}
          label={
            ready.length === 0 ? "Stop drawing" : `Stop the other ${others}`
          }
        />
        <p>{stay}Requests already sent may still count.</p>
      </div>
    </aside>
  );
}

function measuredRows({ frames, loopJump, source, edge }: VfxEffect) {
  const visible = framesWith(frames, (measure) => measure.visible > 0);
  const cut = framesWith(frames, (measure) => measure.touchesEdge);
  const rim = framesWith(frames, (measure) => measure.rim > 0);
  return [
    {
      name: "Visible frames",
      value: `${visible.length} of ${frames.length}`,
      fine: visible.length === frames.length,
    },
    {
      name: "Art touching the frame edge",
      value: cut.length === 0 ? "none" : frameRange(cut),
      fine: cut.length === 0,
    },
    ...(loopJump === null
      ? []
      : [
          {
            name: `Jump from F${frames.length} to F1`,
            value: loopJump ? "visible" : "in step",
            fine: !loopJump,
          },
        ]),
    ...(source.background === null || edge === null
      ? []
      : [
          {
            name: `${capitalized(colourName(source.background))} rim`,
            value: rim.length === 0 ? "none" : plural(rim.length, "frame"),
            fine: rim.length === 0,
          },
        ]),
  ];
}

function StillYourParts({
  ctx,
  review,
  parts,
}: {
  ctx: JobsContext;
  review: ReferenceReview;
  parts: VfxIntent["parts"];
}) {
  return (
    <>
      <h3>
        {parts.length === 1
          ? "Is this still your part?"
          : "Are these still your parts?"}
      </h3>
      <div className="vfx-parts">
        {parts.map(({ resultId }) => (
          <Part key={resultId} review={review} ctx={ctx} resultId={resultId} />
        ))}
      </div>
    </>
  );
}

function BackgroundNote({
  background,
  rim,
}: {
  background: string | null;
  rim: readonly number[];
}) {
  return background === null ? null : (
    <div
      className="vfx-note"
      data-tone={rim.length > 0 ? "warning" : undefined}
    >
      <b>Codex used a {colourName(background)} background</b>
      <p>
        It was removed on this Mac and left{" "}
        {rim.length > 0 ? `a rim in ${frameRange(rim)}.` : "no rim."}
      </p>
    </div>
  );
}

/** The chosen Candidate: what to look at, what was measured, what is next. */
export function ChoiceSide({
  ctx,
  job,
  resultId,
  effect,
  onClean,
  onEdit,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  resultId: string;
  effect: VfxEffect | undefined;
  onClean: () => void;
  onEdit: () => void;
}) {
  const name = shortCandidateId({ resultId });
  const approved = ctx.approved.has(resultId);
  const target = { kind: "candidate", jobId: job.id, resultId } as const;
  const parts = job.request.vfx?.parts ?? [];
  const { referenceReview } = ctx;
  const rim = effect
    ? framesWith(effect.frames, ({ rim: left }) => left > 0)
    : [];
  return (
    <aside className="vfx-side" aria-label={`${name}, your choice`}>
      <div className="vfx-side-section" data-rule="bottom">
        <header>
          <h2>{name}</h2>
          <code>{approved ? "approved" : "not approved"}</code>
        </header>
        {referenceReview && parts.length > 0 && (
          <StillYourParts ctx={ctx} review={referenceReview} parts={parts} />
        )}
      </div>
      {effect && (
        <div className="vfx-side-section">
          <h4>MEASURED</h4>
          <Measured label="Measured" rows={measuredRows(effect)} />
        </div>
      )}
      <div className="vfx-side-foot">
        {effect?.lineage.length === 1 && (
          <BackgroundNote background={effect.source.background} rim={rim} />
        )}
        {rim.length > 0 && <Button onClick={onClean}>Clean the edges</Button>}
        {approved ? (
          <Button
            variant="secondary"
            onClick={() => {
              ctx.openClip?.(target);
            }}
          >
            Open the approved clip
          </Button>
        ) : (
          <Button
            variant={rim.length > 0 ? "secondary" : "default"}
            disabled={!effect || !ctx.approveClip}
            onClick={() => {
              ctx.approveClip?.(target);
            }}
          >
            Approve {name}
          </Button>
        )}
        {rim.length === 0 && (
          <Button variant="secondary" disabled={!effect} onClick={onEdit}>
            Edit the effect
          </Button>
        )}
      </div>
    </aside>
  );
}
