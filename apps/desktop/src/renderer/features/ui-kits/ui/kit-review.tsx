import { startJobInputSchema } from "@gameartcraft/contracts";
import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Switch } from "@gameartcraft/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useId, useRef } from "react";

import { isRevisionEntry } from "../../candidates/ui/import-session";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import { useCandidateImage } from "../../generation/ui/components/generation-stage-preview";
import { jobErrorMessage, jobListOptions } from "../../jobs/ui/job-queries";
import {
  canApprove,
  latestAttempt,
  shortCandidateId,
  shortJobId,
  slotCandidate,
  slotName,
} from "../../jobs/ui/job-view-model";
import type { Candidate, Slot } from "../../jobs/ui/job-view-model";
import { RetrySlotAction } from "../../jobs/ui/retry-slot";
import type { JobsContext } from "../../jobs/ui/workspace/types";
import {
  KitImage,
  KitInspectorSection,
  KitLayout,
  kitPieces,
} from "./kit-layout";
import type { KitPiece } from "./kit-layout";

interface ReviewImageProps {
  ctx: JobsContext;
  job: GenerationJob;
  candidate?: Candidate;
  zoom?: number;
  alt?: string;
}

function ReviewImage({ ctx, job, candidate, zoom, alt }: ReviewImageProps) {
  const image = useCandidateImage(ctx.jobs, ctx.projectId, job.id, candidate);
  return (
    <KitImage
      picture={candidate && { ...candidate, src: image.data }}
      zoom={zoom}
      alt={alt}
    />
  );
}

function PanelStage({
  candidate,
  src,
}: {
  candidate: Candidate;
  src?: string;
}) {
  const store = useCreateStore({ contrast: false });
  const contrast = useSelector(store, (state) => state.contrast);
  const contrastId = useId();
  const picture = { ...candidate, src };
  const zoom = Math.floor(384 / Math.max(candidate.width, candidate.height));
  const cropped = candidate.width > 48 || candidate.height > 48;
  return (
    <div className="kit-panel-stage">
      <section className="kit-stage-well">
        <header>
          <code>
            {candidate.width} × {candidate.height} PNG,{" "}
            {zoom ? `shown ${zoom}×` : "fit"}
          </code>
          <label htmlFor={contrastId}>
            Bring out faint marks
            <Switch
              id={contrastId}
              checked={contrast}
              onCheckedChange={(checked) => {
                store.setState(() => ({ contrast: checked }));
              }}
            />
          </label>
        </header>
        <div className="kit-panel-large" data-contrast={contrast}>
          <KitImage picture={picture} zoom={zoom || 1} alt="Panel candidate" />
        </div>
      </section>
      <section className="kit-stage-well">
        <header>With your game’s title on top</header>
        <div className="kit-title-preview">
          <KitImage picture={picture} zoom={Math.min(6, zoom || 1)} />
          {src !== undefined && <span>Eşyalar</span>}
        </div>
        <div className="kit-real-size">
          <div className="kit-real-size-window">
            <KitImage picture={picture} alt="Panel at 1:1" />
          </div>
          <div>
            <strong>Real size</strong>
            <br />
            <code>
              {candidate.width} × {candidate.height},{" "}
              {cropped ? "cropped at 1:1" : "shown 1:1"}
            </code>
          </div>
        </div>
      </section>
    </div>
  );
}

function approvedSlot(ctx: JobsContext, job: GenerationJob) {
  return job.slots
    .map(slotCandidate)
    .find(
      (candidate) =>
        candidate !== undefined && ctx.approved.has(candidate.resultId)
    );
}

function RedrawPiece({
  ctx,
  job,
  slot,
  openJob,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
  openJob: (id: string) => void;
}) {
  const request = useRef<string>(null);
  const client = useQueryClient();
  const list = jobListOptions(ctx.jobs, ctx.projectId);
  const redraw = useMutation(
    ctx.jobs.start.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: (accepted) => {
        client.setQueryData(list.queryKey, (existing) => [
          accepted,
          ...(existing ?? []).filter(({ id }) => id !== accepted.id),
        ]);
        openJob(accepted.id);
      },
      onSettled: async () => {
        await client.invalidateQueries({ queryKey: list.queryKey });
      },
    })
  );
  return (
    <>
      <Button
        variant="secondary"
        disabled={!ctx.canGenerate || job.canCancel || redraw.isPending}
        onClick={() => {
          request.current ??= crypto.randomUUID();
          redraw.mutate(
            startJobInputSchema.parse({
              ...job.request,
              requestId: request.current,
              candidateCount: 1,
            })
          );
        }}
      >
        {redraw.isPending
          ? "Starting generation…"
          : `Generate ${slotName(slot)} again`}
      </Button>
      {redraw.isError && (
        <p role="alert">
          {jobErrorMessage(
            redraw.error,
            "Could not confirm the new request. Check Jobs before trying again."
          )}
        </p>
      )}
    </>
  );
}

function ApprovedPicture({
  ctx,
  revision,
  zoom,
  alt,
}: {
  ctx: JobsContext;
  revision: RevisionEntry;
  zoom?: number;
  alt?: string;
}) {
  const image = useQuery(
    ctx.jobs.referencePreview.queryOptions({
      input: {
        projectId: ctx.projectId,
        revisionId: revision.approvedRevision.revisionId,
      },
      networkMode: "always",
      staleTime: Number.POSITIVE_INFINITY,
      retry: false,
    })
  );
  return (
    <KitImage
      picture={{ ...revision.revisionResult, src: image.data }}
      zoom={zoom}
      alt={alt}
    />
  );
}

function kitReviewRows(
  ctx: JobsContext,
  jobs: readonly GenerationJob[],
  plans: readonly KitPiece[],
  revisions: readonly RevisionEntry[],
  openJob: (jobId: string) => void
) {
  return plans.map((piece) => {
    const siblings = jobs.filter(
      ({ request }) => request.uiKit?.piece === piece
    );
    const saved = revisions.find(
      (record) =>
        record.uiKit?.piece === piece && record.activeRevision !== false
    );
    const approved = siblings
      .flatMap((job) => {
        const candidate = approvedSlot(ctx, job);
        return candidate ? [{ job, candidate }] : [];
      })
      .at(0);
    const job = approved?.job ?? siblings[0];
    const candidates = job?.slots.filter(canApprove) ?? [];
    let status =
      piece === "waiting" || piece === "unavailable"
        ? "After Ready"
        : "Missing";
    let tone: "approved" | "review" | undefined;
    if (saved || approved) {
      status = "Approved";
      tone = "approved";
    } else if (candidates.length > 0) {
      status = `${candidates.length} to review`;
      tone = "review";
    } else if (job !== undefined) {
      status = "In Jobs";
    }
    return {
      piece,
      status,
      tone,
      picture: saved ? (
        <ApprovedPicture ctx={ctx} revision={saved} />
      ) : (
        job !== undefined && (
          <ReviewImage
            ctx={ctx}
            job={job}
            candidate={approved?.candidate ?? candidates.map(slotCandidate)[0]}
          />
        )
      ),
      open:
        job === undefined
          ? undefined
          : () => {
              openJob(job.id);
            },
    };
  });
}

function SiblingStage({
  ctx,
  job,
  candidate,
  revisions,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  candidate: Candidate;
  revisions: readonly RevisionEntry[];
}) {
  return (
    <div className="kit-sibling-stage kit-stage-well">
      <header>
        <code>
          {candidate.width} × {candidate.height} PNGs, shown 6×
        </code>
      </header>
      {(["ready", "waiting"] as const).map((piece) => {
        const sibling = revisions.find(
          (entry) =>
            entry.uiKit?.piece === piece &&
            (piece === "ready" && job.request.referenceRevisionId !== undefined
              ? entry.approvedRevision.revisionId ===
                job.request.referenceRevisionId
              : entry.activeRevision !== false)
        );
        return sibling && job.request.uiKit?.piece !== piece ? (
          <section key={piece}>
            <header>
              <strong>{kitPieces[piece]}</strong>
              <span data-tone="approved">Approved</span>
            </header>
            <ApprovedPicture
              ctx={ctx}
              revision={sibling}
              zoom={6}
              alt={kitPieces[piece]}
            />
          </section>
        ) : null;
      })}
      <section className="kit-compared-candidate">
        <header>
          <strong>{shortCandidateId(candidate)}</strong>
          <span>{kitPieces[job.request.uiKit?.piece ?? "other"]}</span>
        </header>
        <ReviewImage
          ctx={ctx}
          job={job}
          candidate={candidate}
          zoom={6}
          alt="State candidate"
        />
      </section>
    </div>
  );
}

const reviewCopy = {
  panel: {
    title: "Look for letters",
    detail: "Check the PNG for faint lettering before you keep it.",
    actions: "If you see letters",
    editor: "Erase them in Editor",
  },
  state: {
    title: "Compare the states",
    detail: "Check that the outline and frame line up with Ready.",
    actions: "What to do",
    editor: "Open in Editor",
  },
  piece: {
    title: "Check the picture",
    detail: "Check the shape and style before approval.",
    actions: "What to do",
    editor: "Open in Editor",
  },
};

function ReviewInspector({
  ctx,
  job,
  slot,
  candidate,
  mode,
  name,
  src,
  unreadable,
  openJob,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
  candidate: Candidate;
  mode: keyof typeof reviewCopy;
  name: string;
  src?: string;
  unreadable: boolean;
  openJob: (id: string) => void;
}) {
  const copy = reviewCopy[mode];
  const identifier = shortCandidateId(candidate);
  const attempt = latestAttempt(slot);
  const target = job.request.settings?.targetSize;
  const readyToKeep =
    canApprove(slot) &&
    (!target ||
      (target.width === candidate.width && target.height === candidate.height));
  return (
    <>
      <KitInspectorSection title={copy.title} detail={identifier}>
        <p>{copy.detail}</p>
        {unreadable && (
          <p role="alert">The candidate image could not be opened.</p>
        )}
      </KitInspectorSection>
      <KitInspectorSection title={copy.actions}>
        {attempt && slot.retryEligible && (
          <RetrySlotAction
            jobs={ctx.jobs}
            slot={slot}
            canGenerate={ctx.canGenerate && !job.cancelRequested}
            input={{
              projectId: ctx.projectId,
              jobId: job.id,
              slotId: slot.id,
              attemptId: attempt.id,
            }}
          />
        )}
        {!slot.retryEligible &&
          approvedSlot(ctx, job) === undefined &&
          job.request.settings && (
            <RedrawPiece
              key={slot.id}
              ctx={ctx}
              job={job}
              slot={slot}
              openJob={openJob}
            />
          )}
        {ctx.openEditor && (
          <Button
            variant="secondary"
            onClick={() => {
              ctx.openEditor?.({ jobId: job.id, slotId: slot.id, candidate });
            }}
          >
            {copy.editor}
          </Button>
        )}
      </KitInspectorSection>
      <footer className="kit-inspector-footer">
        {readyToKeep &&
          ctx.renderCandidateApproval?.(
            candidate,
            undefined,
            attempt?.terminal !== "completed",
            src,
            undefined,
            {
              label: `Keep ${identifier}`,
              variant: "default",
              className: "w-full",
              context: {
                location: `${shortJobId(job)} · ${slotName(slot)}`,
                defaultName: name,
              },
            }
          )}
        <p>
          {readyToKeep
            ? "Next you name it and approve it."
            : "Open the Editor to prepare the target size before approval."}
        </p>
      </footer>
    </>
  );
}

function CandidateTray({
  ctx,
  job,
  activeSlot,
  selectSlot,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  activeSlot: Slot;
  selectSlot: (id: string) => void;
}) {
  return job.slots.map((slot) => {
    const result = slotCandidate(slot);
    let status: string = slot.status;
    if (result) {
      status = ctx.approved.has(result.resultId) ? "Approved" : "Candidate";
    }
    return (
      <Button
        key={slot.id}
        variant="ghost"
        className="kit-tray-card"
        aria-pressed={slot.id === activeSlot.id}
        aria-label={`Review ${slotName(slot)}`}
        onClick={() => {
          selectSlot(slot.id);
        }}
      >
        <ReviewImage ctx={ctx} job={job} candidate={result} />
        <span className="kit-row-copy">
          <strong>
            {slotName(slot)} {result && <code>{shortCandidateId(result)}</code>}
          </strong>
          <span>{status}</span>
        </span>
      </Button>
    );
  });
}

export function UiKitReview({
  ctx,
  job,
  slot,
  candidate,
  listing,
  selectSlot,
  openJob,
  back,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
  candidate: Candidate;
  listing: readonly GenerationJob[];
  selectSlot: (slotId: string) => void;
  openJob: (jobId: string) => void;
  back: () => void;
}) {
  const kit = job.request.uiKit;
  const image = useCandidateImage(ctx.jobs, ctx.projectId, job.id, candidate);
  if (!kit) {
    return null;
  }
  const siblings = listing.filter(
    ({ request }) => request.uiKit?.kitId === kit.kitId
  );
  const revisions = (ctx.generationRecords ?? [])
    .filter(isRevisionEntry)
    .filter((record) => record.uiKit?.kitId === kit.kitId);
  const label = kitPieces[kit.piece];
  const panel = kit.piece === "panel";
  const derived = kit.piece === "waiting" || kit.piece === "unavailable";
  let mode: keyof typeof reviewCopy = "piece";
  let heading = `Review ${label}`;
  if (panel) {
    mode = "panel";
    heading = `Any letters left in ${shortCandidateId(candidate)}?`;
  } else if (derived) {
    mode = "state";
    heading = "Is it still the same button?";
  }
  const name =
    derived || kit.piece === "ready"
      ? `Spell button, ${label}`
      : `${kit.name} · ${label}`;
  const plans = kit.plannedPieces ?? [
    ...new Set(
      siblings.flatMap(({ request }) =>
        request.uiKit ? [request.uiKit.piece] : []
      )
    ),
  ];
  return (
    <KitLayout
      name={kit.name}
      place="jobs"
      crumb={`${kit.name} › ${label} · ${shortJobId(job)}`}
      heading={heading}
      rows={kitReviewRows(ctx, siblings, plans, revisions, openJob)}
      selected={kit.piece}
      back={back}
      stage={
        panel ? (
          <PanelStage
            key={candidate.resultId}
            candidate={candidate}
            src={image.data}
          />
        ) : (
          <SiblingStage
            ctx={ctx}
            job={job}
            candidate={candidate}
            revisions={revisions}
          />
        )
      }
      trayTitle={`${label} candidates`}
      trayNote={derived ? "Drawn from Ready" : "Pick one to look at it"}
      tray={
        <CandidateTray
          ctx={ctx}
          job={job}
          activeSlot={slot}
          selectSlot={selectSlot}
        />
      }
      inspector={
        <ReviewInspector
          ctx={ctx}
          job={job}
          slot={slot}
          candidate={candidate}
          mode={mode}
          name={name}
          unreadable={image.isError}
          src={image.data}
          openJob={openJob}
        />
      }
    />
  );
}
