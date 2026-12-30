import { startJobInputSchema } from "@gameartcraft/contracts";
import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Switch } from "@gameartcraft/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useId, useRef } from "react";

import { isRevisionEntry } from "../../candidates/ui/import-session";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import type { PreparedSelection } from "../../candidates/ui/prepared-selection";
import { useCandidateImage } from "../../generation/ui/components/generation-stage-preview";
import { ActualPreview } from "../../image-viewer/ui/preview-scale";
import { jobErrorMessage, jobListOptions } from "../../jobs/ui/job-queries";
import {
  canApprove,
  latestAttempt,
  pixelTarget,
  shortCandidateId,
  shortJobId,
  slotCandidate,
  slotName,
} from "../../jobs/ui/job-view-model";
import type { Candidate, Slot } from "../../jobs/ui/job-view-model";
import { RetrySlotAction } from "../../jobs/ui/retry-slot";
import { usePreparedPreview } from "../../jobs/ui/workspace/prepared-preview";
import type { JobsContext } from "../../jobs/ui/workspace/types";
import {
  KitImage,
  KitInspectorSection,
  KitLayout,
  kitPieces,
} from "./kit-layout";
import type { KitPiece, KitPicture } from "./kit-layout";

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
  picture,
  prepared,
}: {
  picture: KitPicture;
  prepared: boolean;
}) {
  const store = useCreateStore({ contrast: false });
  const contrast = useSelector(store, (state) => state.contrast);
  const contrastId = useId();
  const filterId = useId();
  const zoom = Math.floor(384 / Math.max(picture.width, picture.height));
  return (
    <div className="kit-panel-stage">
      <section className="kit-stage-well">
        <header>
          <code>
            {picture.width} × {picture.height}{" "}
            {prepared ? `PNG, shown ${zoom}×` : "source preview"}
          </code>
          <label htmlFor={contrastId}>
            Bring out faint marks
            <Switch
              className="kit-contrast-switch"
              id={contrastId}
              checked={contrast}
              onCheckedChange={(checked) => {
                store.setState(() => ({ contrast: checked }));
              }}
            />
          </label>
        </header>
        <div
          className="kit-panel-large"
          style={{ filter: contrast ? `url("#${filterId}")` : undefined }}
        >
          <svg className="kit-contrast-definition" aria-hidden="true">
            <filter id={filterId} colorInterpolationFilters="sRGB">
              {/* Lift dark detail and keep bright trim subdued. The filter only affects this preview. */}
              <feColorMatrix
                in="SourceGraphic"
                values="2.3386 7.8672 0.7942 0 -0.69
                        2.3386 7.8672 0.7942 0 -0.69
                        2.3386 7.8672 0.7942 0 -0.66
                        0 0 0 1 0"
                result="lifted"
              />
              <feColorMatrix
                in="SourceGraphic"
                values="0 0 0 0 0
                        0 0 0 0 0
                        0 0 0 0 0
                        -4.252 -14.304 -1.444 0 4.2"
                result="shadows"
              />
              <feMorphology
                in="SourceAlpha"
                operator="erode"
                radius={4 * Math.max(1, zoom)}
                result="interior"
              />
              <feComposite
                in="shadows"
                in2="interior"
                operator="in"
                result="detailMask"
              />
              <feColorMatrix
                in="SourceGraphic"
                values=".4 0 0 0 0
                        0 .4 0 0 0
                        0 0 .4 0 0
                        0 0 0 1 0"
                result="dimmed"
              />
              <feComposite
                in="lifted"
                in2="detailMask"
                operator="in"
                result="detail"
              />
              <feComposite in="dimmed" in2="detailMask" operator="out" />
              <feComposite in2="detail" operator="arithmetic" k2={1} k3={1} />
            </filter>
          </svg>
          <KitImage picture={picture} zoom={zoom || 1} alt="Panel candidate" />
        </div>
      </section>
      <section className="kit-stage-well">
        <header>With your game’s title on top</header>
        <div className="kit-title-preview">
          <KitImage picture={picture} zoom={Math.min(6, zoom || 1)} />
          {picture.src !== undefined && <span>Eşyalar</span>}
        </div>
        <div className="kit-real-size">
          {prepared && picture.src !== undefined && (
            <ActualPreview
              src={picture.src}
              width={picture.width}
              height={picture.height}
            />
          )}
          <div>
            <strong>{prepared ? "Real size" : "Source preview"}</strong>
            <br />
            <code>
              {prepared
                ? `${picture.width} × ${picture.height}, shown 1:1`
                : "Inspect at 1:1 in Editor"}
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
  picture,
  revisions,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  candidate: Candidate;
  picture: KitPicture;
  revisions: readonly RevisionEntry[];
}) {
  const selected = job.request.uiKit?.piece;
  const siblings = (["ready", "waiting"] as const).flatMap((piece) => {
    if (
      (selected !== "waiting" && selected !== "unavailable") ||
      selected === piece
    ) {
      return [];
    }
    const revision = revisions.find(
      (entry) =>
        entry.uiKit?.piece === piece &&
        (piece === "ready" && job.request.referenceRevisionId !== undefined
          ? entry.approvedRevision.revisionId ===
            job.request.referenceRevisionId
          : entry.activeRevision !== false)
    );
    return revision ? [{ piece, revision }] : [];
  });
  const sizes = [
    picture,
    ...siblings.map(({ revision }) => revision.revisionResult),
  ];
  const maxHeight = siblings.length > 0 ? 144 : 384;
  const zoom = Math.max(
    1,
    Math.floor(
      Math.min(
        6,
        ...sizes.map(({ width, height }) =>
          Math.min(432 / width, maxHeight / height)
        )
      )
    )
  );
  return (
    <div className="kit-sibling-stage kit-stage-well">
      <header>
        <code>
          {picture.width} × {picture.height} PNGs, shown {zoom}×
        </code>
      </header>
      {siblings.map(({ piece, revision }) => (
        <section key={piece}>
          <header>
            <strong>{kitPieces[piece]}</strong>
            <span data-tone="approved">Approved</span>
          </header>
          <ApprovedPicture
            ctx={ctx}
            revision={revision}
            zoom={zoom}
            alt={kitPieces[piece]}
          />
        </section>
      ))}
      <section className="kit-compared-candidate">
        <header>
          <strong>{shortCandidateId(candidate)}</strong>
          <span>{kitPieces[job.request.uiKit?.piece ?? "other"]}</span>
        </header>
        <KitImage picture={picture} zoom={zoom} alt="State candidate" />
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
  selection,
  alreadyChosen,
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
  selection?: PreparedSelection;
  alreadyChosen: boolean;
}) {
  const copy = reviewCopy[mode];
  const identifier = shortCandidateId(candidate);
  const attempt = latestAttempt(slot);
  const readyToKeep =
    canApprove(slot) &&
    !alreadyChosen &&
    (pixelTarget(job) === undefined || selection !== undefined);
  let footnote = "The target preview is being prepared.";
  if (alreadyChosen) {
    footnote = "This piece already has an approved picture.";
  } else if (readyToKeep) {
    footnote = "Next you name it and approve it.";
  } else if (unreadable) {
    footnote = "Open the Editor to review the target size.";
  }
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
        {!alreadyChosen &&
          !slot.retryEligible &&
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
              ctx.openEditor?.({
                jobId: job.id,
                slotId: slot.id,
                candidate,
                selection,
              });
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
            selection,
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
        <p>{footnote}</p>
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
  const {
    preview,
    request: previewRequest,
    query,
  } = usePreparedPreview(ctx, candidate, pixelTarget(job));
  const selection =
    preview && previewRequest
      ? { preview, request: previewRequest }
      : undefined;
  const picture = preview
    ? { ...preview.settings.targetSize, src: preview.targetPng }
    : { ...candidate, src: image.data };
  if (!kit) {
    return null;
  }
  const siblings = listing.filter(
    ({ request }) => request.uiKit?.kitId === kit.kitId
  );
  const revisions = (ctx.generationRecords ?? [])
    .filter(isRevisionEntry)
    .filter((record) => record.uiKit?.kitId === kit.kitId);
  const alreadyChosen = revisions.some(
    (entry) =>
      entry.uiKit?.piece === kit.piece &&
      entry.activeRevision !== false &&
      entry.approvedCandidateResultId !== candidate.resultId
  );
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
  const name = `${kit.name} · ${label}`;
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
            key={job.id}
            picture={picture}
            prepared={preview !== undefined}
          />
        ) : (
          <SiblingStage
            ctx={ctx}
            job={job}
            candidate={candidate}
            picture={picture}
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
          unreadable={image.isError || query.isError}
          src={image.data}
          openJob={openJob}
          selection={selection}
          alreadyChosen={alreadyChosen}
        />
      }
    />
  );
}
