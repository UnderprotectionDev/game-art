import { vfxTargetSizes } from "@gameartcraft/contracts";
import type {
  GenerationJob,
  VfxEffect,
  VfxIntent,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";

import { clockTime, jobStartedAt } from "../../../animations/ui/clip-clock";
import { Facts } from "../../../editor/ui/workspace/inspector-kit";
import { CancelJob } from "../../../jobs/ui/cancel-job";
import {
  shortCandidateId,
  slotCandidate,
} from "../../../jobs/ui/job-view-model";
import type { JobsContext } from "../../../jobs/ui/workspace/types";
import { useReferencePicture } from "../../../references/ui/components/reference-review";
import type { ReferenceReview } from "../../../references/ui/components/reference-review";
import {
  capitalized,
  colourName,
  frameRange,
  framesWith,
  matteColour,
  plural,
  rimIsGuess,
} from "../../store/effect";
import { Measured, playbackRows } from "../effect-controls";
import { sendPreviewOptions } from "../effect-queries";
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
  drawn,
}: {
  ctx: JobsContext;
  vfx: VfxQueryUtils;
  job: GenerationJob;
  /** The results that came, whether they can play or not. */
  drawn: readonly string[];
}) {
  const { vfx: intent, prompt, settings } = job.request;
  const size = settings?.targetSize?.width;
  const targetSize = vfxTargetSizes.find((side) => side === size);
  const sent = useQuery({
    ...sendPreviewOptions(
      vfx,
      intent && targetSize && intent.parts.length > 0
        ? { projectId: ctx.projectId, prompt, targetSize, vfx: intent }
        : undefined
    ),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const { image, pictures } = sent.data ?? {};
  const startedAt = jobStartedAt(job);
  const others = job.slots.length - drawn.length;
  const names = drawn.map((resultId) => shortCandidateId({ resultId }));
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
            // Codex can still be finishing a picture that is already here.
            drawn.length === 0 || others === 0
              ? "Stop drawing"
              : `Stop the other ${others}`
          }
        />
        <p>{stay}Requests already sent may still count.</p>
      </div>
    </aside>
  );
}

function measuredRows(effect: VfxEffect) {
  const { frames, edge } = effect;
  const matte = matteColour(effect);
  const { edge: cut, jump } = playbackRows(effect);
  const visible = framesWith(frames, (measure) => measure.visible > 0);
  const fadesOut =
    effect.plays === "once" &&
    visible.length === frames.length - 1 &&
    frames.at(-1)?.measure.visible === 0;
  const rim = framesWith(frames, (measure) => measure.rim > 0);
  const noRim = rimIsGuess(effect) ? "none found" : "none";
  return [
    {
      name: "Visible frames",
      value: fadesOut
        ? "Fades to clear"
        : `${visible.length} of ${frames.length}`,
      fine: fadesOut || visible.length === frames.length,
    },
    cut,
    ...jump,
    ...(matte === null || edge === null
      ? []
      : [
          {
            name: `${capitalized(colourName(matte))} rim`,
            value: rim.length === 0 ? noRim : plural(rim.length, "frame"),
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
  effect,
  rim,
}: {
  effect: VfxEffect;
  rim: readonly number[];
}) {
  const { background } = effect.source;
  const embedded = effect.edge?.embeddedMatte;
  if (background === null) {
    return embedded !== undefined && rim.length > 0 ? (
      <div className="vfx-note" data-tone="warning">
        <b>{capitalized(colourName(embedded))} rim in the transparent sheet</b>
        <p>Edge color can clean {frameRange(rim)} while keeping the alpha.</p>
      </div>
    ) : null;
  }
  let outcome = "It was removed on this device and left no rim.";
  if (rim.length > 0) {
    outcome = `It was removed on this device and left a rim in ${frameRange(rim)}.`;
  } else if (rimIsGuess(effect)) {
    outcome =
      "It was removed on this device. No rim was found, but a thick one can pass for your art. Look at the edges.";
  }
  return (
    <div
      className="vfx-note"
      data-tone={rim.length > 0 ? "warning" : undefined}
    >
      <b>Codex used a {colourName(background)} background</b>
      <p>{outcome}</p>
    </div>
  );
}

/** A picture no effect can come from, and the two ways on. */
function UnusableSide({
  ctx: { reuseRequest, changeSetAside, setAside },
  job,
  resultId,
  others,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  resultId: string;
  others: boolean;
}) {
  const name = shortCandidateId({ resultId });
  // With nothing left to pick, the whole job leaves the review list.
  const ids = others
    ? [resultId]
    : job.slots.flatMap((slot) => slotCandidate(slot)?.resultId ?? []);
  const aside = ids.every((id) => setAside.has(id));
  const which = ids.length > 1 ? `all ${ids.length}` : name;
  return (
    <aside className="vfx-side" aria-label={`${name}, your choice`}>
      <div className="vfx-side-section">
        <header>
          <h2>{name}</h2>
          <code>can’t be used</code>
        </header>
        <p>
          {others
            ? "Pick a Candidate that plays, or ask for new ones."
            : "No Candidate here plays. Ask for new ones with the same words, or change them first."}
        </p>
      </div>
      <div className="vfx-side-foot">
        {reuseRequest && (
          <>
            <Button
              variant={others ? "secondary" : "default"}
              onClick={() => {
                reuseRequest(job);
              }}
            >
              Draw again…
            </Button>
            <p>Opens Generate filled in. Nothing is sent yet.</p>
          </>
        )}
        {changeSetAside && (
          <Button
            variant="secondary"
            onClick={() => {
              changeSetAside(ids, !aside);
            }}
          >
            {aside ? "Bring back" : `Set aside ${which}`}
          </Button>
        )}
      </div>
    </aside>
  );
}

function SetAside({
  ctx: { changeSetAside, setAside },
  resultId,
  onDecide,
}: {
  ctx: JobsContext;
  resultId: string;
  onDecide: (setAside: boolean) => void;
}) {
  const aside = setAside.has(resultId);
  return (
    changeSetAside && (
      <Button
        variant="secondary"
        onClick={() => {
          changeSetAside([resultId], !aside);
          onDecide(!aside);
        }}
      >
        {aside ? "Bring back" : `Set aside ${shortCandidateId({ resultId })}`}
      </Button>
    )
  );
}

function decisionLabel(approved: boolean, aside: boolean) {
  if (approved) {
    return "approved";
  }
  return aside ? "set aside" : "not approved";
}

/** The chosen Candidate: what to look at, what was measured, what is next. */
export function ChoiceSide({
  ctx,
  job,
  resultId,
  effect,
  invalid,
  others,
  onDecide,
  onClean,
  onEdit,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  resultId: string;
  effect: VfxEffect | undefined;
  /** The picture has no frames to cut, so it can't be approved. */
  invalid: boolean;
  /** Another Candidate plays. */
  others: boolean;
  /** Approval was asked for, or the Candidate was set aside. */
  onDecide: (setAside: boolean) => void;
  onClean: () => void;
  onEdit: () => void;
}) {
  const name = shortCandidateId({ resultId });
  const approved = ctx.approved.has(resultId);
  if (invalid && !approved) {
    return (
      <UnusableSide ctx={ctx} job={job} resultId={resultId} others={others} />
    );
  }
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
          <code>{decisionLabel(approved, ctx.setAside.has(resultId))}</code>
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
          <BackgroundNote effect={effect} rim={rim} />
        )}
        {rim.length > 0 && <Button onClick={onClean}>Clean the edges</Button>}
        {approved ? (
          <>
            {ctx.openClipGodot && (
              <Button
                onClick={() => {
                  ctx.openClipGodot?.(target);
                }}
              >
                Deliver to Godot…
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => {
                ctx.openClip?.(target);
              }}
            >
              Open the approved clip
            </Button>
          </>
        ) : (
          <Button
            variant={rim.length > 0 ? "secondary" : "default"}
            disabled={!effect || !ctx.approveClip}
            onClick={() => {
              onDecide(false);
              ctx.approveClip?.(target);
            }}
          >
            Approve {name}
          </Button>
        )}
        {effect && rim.length === 0 && (
          <Button variant="secondary" onClick={onEdit}>
            Edit the effect
          </Button>
        )}
        {!approved && (
          <SetAside ctx={ctx} resultId={resultId} onDecide={onDecide} />
        )}
      </div>
    </aside>
  );
}
