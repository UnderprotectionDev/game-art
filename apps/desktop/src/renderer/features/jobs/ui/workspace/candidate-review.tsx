import {
  applyPixelGridInputSchema,
  targetSizeSchema,
} from "@gameartcraft/contracts";
import type {
  ApplyPixelGridInput,
  GenerationJob,
  GridPreview,
  PixelGrid,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { Toggle } from "@gameartcraft/ui/components/toggle";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useForm } from "@tanstack/react-form";
import { hashKey, useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";
import { useEffect, useEffectEvent, useId } from "react";
import type { ReactNode, RefCallback } from "react";

import type { ApprovalContext } from "../../../candidates/ui/candidate-approval";
import type { PreparedSelection } from "../../../candidates/ui/prepared-selection";
import { aspectRatio } from "../../../generation/ui/components/generation-settings-fields";
import { useCandidateImage } from "../../../generation/ui/components/generation-stage-preview";
import {
  estimateSquareGrid,
  gridIsValid,
  initialGridSettings,
  manualGrid,
} from "../../../image-viewer/store/grid-settings";
import type { GridSettings } from "../../../image-viewer/store/grid-settings";
import { ImageViewer } from "../../../image-viewer/ui/image-viewer";
import {
  ActualPreview,
  fitScale,
  fitSourceScale,
  ScaledImage,
  scaledSize,
  scaleLabel,
  usePreviewBox,
} from "../../../image-viewer/ui/preview-scale";
import {
  approvedCandidateLabel,
  awaitsHdResize,
  canApprove,
  jobTitle,
  latestAttempt,
  pixelTarget,
  shortCandidateId,
  slotCandidate,
  slotErrorLabel,
  slotName,
} from "../job-view-model";
import type { Candidate, JobCounts, Slot } from "../job-view-model";
import { RetrySlotAction } from "../retry-slot";
import { CandidateQuestions, JobImagesTabs } from "./candidate-questions";
import {
  InspectorShell,
  OpenInEditor,
  ReuseRequest,
  SetAsideAction,
  SlotFacts,
  renderApproval,
} from "./inspector";
import { FocusHeader, JobBanners, PersistenceAlert } from "./job-detail";
import type { DetailProps } from "./job-detail";
import { CandidateChip, SlotTray } from "./job-stage";
import {
  defaultRequest,
  preparedOptions,
  usePreparedPreview,
} from "./prepared-preview";
import {
  comparisonReference,
  ReferenceCard,
  reviewComparisonLabels,
} from "./review-reference";
import type { JobsContext } from "./types";

type Target = ApplyPixelGridInput["targetSize"];
type ReviewMode = "single" | "compare";

export interface ReviewProps extends DetailProps {
  review: ReviewMode;
  page: number;
  setPage: (page: number) => void;
  showDetail: (slotId: string) => void;
  /** Runs an approval through to the next Candidate of the job. */
  approval: Pick<
    ApprovalContext,
    "openRequested" | "onOpened" | "onNextCandidate"
  >;
}

function ReviewModes({
  review,
  openReview,
  canCompare,
}: {
  review: ReviewMode;
  openReview: (review: ReviewMode) => void;
  canCompare: boolean;
}) {
  return (
    <ToggleGroup
      aria-label="Review mode"
      className="jobs-review-modes"
      value={[review]}
      onValueChange={(value) => {
        if (value[0] === "single" || value[0] === "compare") {
          openReview(value[0]);
        }
      }}
    >
      <ToggleGroupItem value="single">Single</ToggleGroupItem>
      <ToggleGroupItem value="compare" disabled={!canCompare}>
        Compare
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

function reviewMeta(job: GenerationJob, counts: JobCounts) {
  const approved = counts.approved.length;
  return [
    jobTitle(job),
    counts.unapproved.length > 0
      ? `${counts.unapproved.length} to review`
      : undefined,
    approved > 0 ? `${approved} approved` : undefined,
    counts.setAside.length > 0
      ? `${counts.setAside.length} set aside`
      : undefined,
    counts.failed.length > 0 ? `${counts.failed.length} failed` : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Clears what is left to review in one step, once a pick is made or none of
 * the results fits. */
function SetAsideRest({
  ctx: { changeSetAside },
  counts,
  selectedSlotId,
}: {
  ctx: JobsContext;
  counts: JobCounts;
  selectedSlotId: string;
}) {
  const rest = counts.unapproved.flatMap((slot) => {
    const candidate = slotCandidate(slot);
    return candidate ? [candidate.resultId] : [];
  });
  const picked = counts.approved.length > 0;
  // The inspector already offers this for the selected Candidate.
  const onlySelected = counts.unapproved.every(
    ({ id }) => id === selectedSlotId
  );
  if (!changeSetAside || onlySelected || (!picked && rest.length < 2)) {
    return null;
  }
  let label = `Set aside all ${rest.length}`;
  if (picked) {
    label =
      rest.length === 1
        ? "Set aside the other"
        : `Set aside the other ${rest.length}`;
  }
  return (
    <Button
      type="button"
      variant="ghost"
      className="jobs-text-action"
      onClick={(event) => {
        // The action disappears with its work; keep the keyboard in the tray.
        event.currentTarget
          .closest(".jobs-tray")
          ?.querySelector<HTMLElement>('[aria-pressed="true"]')
          ?.focus({ preventScroll: true });
        changeSetAside(rest, true);
      }}
    >
      {label}
    </Button>
  );
}

function ReviewTray(props: ReviewProps) {
  const { ctx, job, counts, slot, selectSlot } = props;
  return (
    <SlotTray
      ctx={ctx}
      job={job}
      counts={counts}
      selectedSlotId={slot.id}
      review
      action={
        <SetAsideRest ctx={ctx} counts={counts} selectedSlotId={slot.id} />
      }
      onSelect={selectSlot}
    />
  );
}

function ReviewFocus({
  props,
  title,
  tools,
  children,
}: {
  props: ReviewProps;
  title: ReactNode;
  tools?: ReactNode;
  children: ReactNode;
}) {
  const { job, counts, review, openReview, back, slot } = props;
  return (
    <section
      className="jobs-focus"
      aria-label="Candidate review"
      data-result-id={slotCandidate(slot)?.resultId}
    >
      <JobBanners {...props} />
      <FocusHeader
        job={job}
        meta={reviewMeta(job, counts)}
        title={title}
        back={back}
      >
        {tools}
        <ReuseRequest ctx={props.ctx} job={job} />
        <ReviewModes
          review={review}
          canCompare={targetSizeSchema.safeParse(pixelTarget(job)).success}
          openReview={(mode) => {
            openReview(mode);
          }}
        />
        <JobImagesTabs ctx={props.ctx} job={job} images={props.images} />
      </FocusHeader>
      <PersistenceAlert job={job} />
      {children}
      <ReviewTray {...props} />
    </section>
  );
}

function PreparedResult({
  preview,
  target,
  text,
  tone,
}: {
  preview: GridPreview | undefined;
  target: Target;
  text: string;
  tone?: string;
}) {
  return (
    <section className="jobs-inspector-section" aria-label="Prepared result">
      <h4>Prepared result</h4>
      <p className="jobs-prepared-size">
        {target.width} × {target.height} · nearest
      </p>
      {preview && (
        <div className="jobs-actual jobs-actual-inline">
          {[1, 3].map((scale) => (
            <figure key={scale}>
              <ActualPreview
                src={preview.targetPng}
                {...target}
                scale={scale}
              />
              <figcaption>{scale === 1 ? "1:1" : `${scale}×`}</figcaption>
            </figure>
          ))}
        </div>
      )}
      <p className="jobs-inspector-text" data-tone={tone}>
        {text}
      </p>
    </section>
  );
}

function gridDetectionUncertain(preview: GridPreview) {
  return (
    preview.settings.detectedGrid === null && !preview.gridDetectionSkipped
  );
}

function uncertain(preview: GridPreview | undefined) {
  return (
    preview !== undefined &&
    gridDetectionUncertain(preview) &&
    preview.settings.manualGrid === null
  );
}

function proseFor(approved: boolean, unsure: boolean) {
  if (approved) {
    return "This result is already saved as an approved Revision.";
  }
  return unsure
    ? "The pixel grid of the Source is uncertain. Keep this PNG if it looks right, or adjust the grid."
    : "The prepared PNG is ready. Approving saves this exact result.";
}

function CompareCard({
  ctx,
  slot,
  candidate,
  target,
  zoom,
  attach,
  selected,
  select,
}: {
  ctx: JobsContext;
  slot: Slot;
  candidate: Candidate;
  target: Target;
  zoom: number;
  attach: RefCallback<HTMLElement>;
  selected: boolean;
  select: () => void;
}) {
  const { preview, query } = usePreparedPreview(ctx, candidate, target);
  const source = preview?.source ?? candidate;
  const sourceWell = usePreviewBox();
  const sourceZoom = fitSourceScale(sourceWell.box, source, sourceWell.dpr);
  const approval = approvedCandidateLabel(
    candidate,
    ctx.approved,
    ctx.generationRecords
  );
  const aside = approval === null && ctx.setAside.has(candidate.resultId);
  const status = [
    preview?.settings.silhouetteCropped === true && "Silhouette clipped",
    uncertain(preview) && "Grid uncertain",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Button
      type="button"
      variant="ghost"
      className="jobs-compare-card"
      data-aside={aside || undefined}
      aria-pressed={selected}
      aria-label={[
        `${slotName(slot)} · ${shortCandidateId(candidate)}`,
        approval,
        aside && "Set aside",
      ]
        .filter(Boolean)
        .join(" · ")}
      onClick={select}
    >
      <span className="jobs-compare-head">
        <span>
          {slotName(slot)} · {shortCandidateId(candidate)}
        </span>
        {approval !== null && (
          // The chosen name can be long; the tray below shows it in full.
          <span className="jobs-badge" data-tone="success" title={approval}>
            Approved
          </span>
        )}
        {aside && (
          <span className="jobs-badge" data-tone="muted">
            Set aside
          </span>
        )}
      </span>
      <span className="jobs-compare-label">
        Source · {source.width} × {source.height}
        {preview && (
          <span className="jobs-compare-source-scale">
            {" · "}
            {scaleLabel(sourceZoom)}
          </span>
        )}
      </span>
      <span className="jobs-compare-source" ref={sourceWell.attach}>
        {preview && (
          <ScaledImage
            src={preview.inputPng}
            alt="Source"
            size={source}
            scale={sourceZoom}
            dpr={sourceWell.dpr}
          />
        )}
      </span>
      <span className="jobs-compare-label">
        Prepared · {target.width} × {target.height}
      </span>
      <span
        className="jobs-compare-prepared"
        ref={attach}
        style={{ minHeight: target.height / sourceWell.dpr }}
      >
        {preview && (
          <ScaledImage
            src={preview.targetPng}
            alt="Prepared preview"
            size={preview.settings.targetSize}
            scale={zoom}
            dpr={sourceWell.dpr}
          />
        )}
        {query.isError && <span role="alert">Target preview unavailable.</span>}
        {!preview && !query.isError && <output>Preparing…</output>}
      </span>
      <span className="jobs-compare-actual">
        {preview && (
          <ActualPreview
            src={preview.targetPng}
            {...preview.settings.targetSize}
          />
        )}
        {approval === null && status !== "" && (
          <span className="jobs-compare-status" data-tone="warning">
            {status}
          </span>
        )}
        <span>1:1</span>
      </span>
    </Button>
  );
}

function MissingCard({
  ctx,
  job,
  slot,
  viewError,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  slot: Slot;
  viewError: () => void;
}) {
  const failed =
    slot.status === "failed" || slot.status === "preparationFailed";
  const attempt = latestAttempt(slot);
  return (
    <div className="jobs-compare-card jobs-compare-missing">
      <span className="jobs-compare-head">
        <span>{slotName(slot)}</span>
        {failed && (
          <span className="jobs-badge" data-tone="danger">
            Failed
          </span>
        )}
      </span>
      <span className="jobs-compare-empty">
        {failed && <i aria-hidden="true">×</i>}
        <strong>No PNG</strong>
        <span>
          {failed ? `Image ${slotErrorLabel(slot)}` : "No verified PNG yet"}
        </span>
        {attempt && slot.retryEligible && (
          <RetrySlotAction
            compact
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
        <Button
          type="button"
          variant={slot.retryEligible ? "ghost" : "secondary"}
          size="compact"
          onClick={viewError}
        >
          {failed ? "View error" : "View slot"}
        </Button>
      </span>
    </div>
  );
}

export function previewApproval(
  target: Target,
  query: { isError: boolean; refetch: () => Promise<{ isSuccess: boolean }> }
): ApprovalContext {
  return {
    target,
    blocked: query.isError
      ? {
          title: "Can’t approve — PNG not found",
          detail:
            "The prepared PNG is missing from the project folder. Prepare it again.",
        }
      : undefined,
    onPrepare: async () => {
      const result = await query.refetch();
      return result.isSuccess;
    },
  };
}

export function ApprovalButton({
  props,
  slot,
  candidate,
  label,
  selection,
  png,
  variant = "default",
  context,
}: {
  props: ReviewProps;
  slot: Slot;
  candidate: Candidate;
  label: string;
  selection?: PreparedSelection;
  png?: string;
  variant?: "default" | "secondary";
  context?: ApprovalContext;
}): ReactNode {
  // The questions about the Reference images hold approval back before the
  // preview does, so their reason shows while it loads.
  const asksFirst =
    props.job.request.references !== undefined &&
    !awaitsHdResize(props.job, candidate);
  if (
    !canApprove(slot) ||
    (!asksFirst &&
      selection === undefined &&
      png === undefined &&
      context?.blocked === undefined)
  ) {
    return (
      <Button type="button" variant={variant} className="jobs-action" disabled>
        {label}
      </Button>
    );
  }
  return renderApproval(
    props.ctx,
    props.job,
    slot,
    candidate,
    {
      label,
      variant,
      className: "jobs-action",
      context: { ...props.approval, ...context },
    },
    selection,
    png
  );
}

export function useRememberPreview(
  ctx: JobsContext,
  resultId: string,
  committed: ApplyPixelGridInput | undefined,
  hash: string | undefined
) {
  const { reviewed, approved } = ctx;

  useEffect(() => {
    if (committed && hash !== undefined && !approved.has(resultId)) {
      reviewed.setState((current) =>
        current[resultId]?.request === committed
          ? current
          : { ...current, [resultId]: { request: committed, hash } }
      );
    }
  }, [committed, hash, resultId, reviewed, approved]);
}

function CompareInspector({
  props,
  slot,
  candidate,
  target,
}: {
  props: ReviewProps;
  slot: Slot;
  candidate: Candidate;
  target: Target;
}) {
  const { ctx, job, openReview } = props;
  const { preview, request, query } = usePreparedPreview(
    ctx,
    candidate,
    target
  );
  const selection: PreparedSelection | undefined =
    preview && request ? { request, preview } : undefined;
  useRememberPreview(ctx, candidate.resultId, request, preview?.targetSha256);
  const approved = ctx.approved.has(candidate.resultId);
  const unsure = !approved && uncertain(preview);
  const action = (
    <>
      <ApprovalButton
        props={props}
        slot={slot}
        candidate={candidate}
        label={`Keep ${shortCandidateId(candidate)}`}
        selection={selection}
        context={previewApproval(target, query)}
      />
      {!approved && preview && (
        <Button
          type="button"
          className="jobs-action"
          variant="secondary"
          onClick={() => {
            openReview("grid", slot.id);
          }}
        >
          Adjust grid
        </Button>
      )}
    </>
  );
  return (
    <InspectorShell
      title={`${slotName(slot)} · ${shortCandidateId(candidate)}`}
      note={`Attempt ${slot.attempts.length}`}
      actions={
        <>
          {action}
          <div className="jobs-action-pair">
            <OpenInEditor
              requirePreview
              ctx={ctx}
              job={job}
              slot={slot}
              candidate={candidate}
              selection={selection}
            />
            <SetAsideAction ctx={ctx} candidate={candidate} />
          </div>
        </>
      }
      footnote="Source stays unchanged."
    >
      <CandidateQuestions
        ctx={ctx}
        job={job}
        slot={slot}
        candidateImage={{ src: preview?.targetPng }}
      />
      {query.isError && (
        <Button
          onClick={() => {
            void query.refetch();
          }}
        >
          Retry preview
        </Button>
      )}
      <PreparedResult
        preview={preview}
        target={target}
        tone={unsure ? "warning" : undefined}
        text={
          preview
            ? proseFor(approved, unsure)
            : "Waiting for a verified preview."
        }
      />
      <section className="jobs-inspector-section" aria-label="Selected slot">
        <SlotFacts ctx={ctx} slot={slot} />
      </section>
    </InspectorShell>
  );
}

export function CompareReview(props: ReviewProps) {
  const { ctx, job, slot, selectSlot, showDetail, page, setPage } = props;
  const target = pixelTarget(job);
  const { attach, box, dpr } = usePreviewBox();
  if (target === undefined) {
    return null;
  }
  const zoom = fitScale(box, target, dpr);
  const candidate = slotCandidate(slot);
  const reference = comparisonReference(ctx, job);
  const { title, section } = reviewComparisonLabels(
    reference,
    job.request.editRevisionId !== undefined
  );
  const offset = Number(reference !== undefined);
  const count = job.slots.length + offset;
  const pages = Math.ceil(count / 2);
  const heading =
    count === 1 && candidate ? `Review ${shortCandidateId(candidate)}` : title;
  return (
    <>
      <ReviewFocus props={props} title={heading}>
        <section className="jobs-compare" aria-label={section}>
          <header>
            <h3>{section}</h3>
            <span>
              All targets {target.width} × {target.height} · nearest{" "}
              {scaleLabel(zoom)}
            </span>
          </header>
          <ol data-count={count} data-page={page}>
            {reference && (
              <li data-page={0}>
                <ReferenceCard
                  ctx={ctx}
                  reference={reference}
                  zoom={zoom}
                  attach={attach}
                  box={box}
                  dpr={dpr}
                />
              </li>
            )}
            {job.slots.map((entry, index) => {
              const entryCandidate = slotCandidate(entry);
              return (
                <li key={entry.id} data-page={Math.floor((index + offset) / 2)}>
                  {entryCandidate ? (
                    <CompareCard
                      ctx={ctx}
                      attach={attach}
                      slot={entry}
                      candidate={entryCandidate}
                      target={target}
                      zoom={zoom}
                      selected={entry.id === slot.id}
                      select={() => {
                        selectSlot(entry.id);
                      }}
                    />
                  ) : (
                    <MissingCard
                      ctx={ctx}
                      job={job}
                      slot={entry}
                      viewError={() => {
                        showDetail(entry.id);
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ol>
          <footer>
            <span>
              {count === 1
                ? "The source is fitted and shows more detail than the target."
                : "Source images are fitted and show more detail than the target; Prepared images share one scale."}
            </span>
            <span className="jobs-compare-wide">1:1 in each card</span>
            {count > 1 && (
              <span className="jobs-compare-narrow">
                Showing {page * 2 + 1}–{Math.min(count, page * 2 + 2)} of{" "}
                {count} · same scale
              </span>
            )}
            {pages > 1 && (
              <ToggleGroup
                aria-label="Compare page"
                className="jobs-compare-narrow"
                value={[String(page)]}
                onValueChange={(value) => {
                  if (value[0] !== undefined) {
                    setPage(Number(value[0]));
                  }
                }}
              >
                {Array.from({ length: pages }, (_, index) => (
                  <ToggleGroupItem key={index} value={String(index)}>
                    {index * 2 + 1}–{Math.min(count, index * 2 + 2)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          </footer>
        </section>
      </ReviewFocus>
      {candidate ? (
        <CompareInspector
          key={candidate.resultId}
          props={props}
          slot={slot}
          candidate={candidate}
          target={target}
        />
      ) : (
        <InspectorShell title={slotName(slot)}>
          <SlotFacts ctx={ctx} slot={slot} />
        </InspectorShell>
      )}
    </>
  );
}

interface GridDraft {
  pitchX: string;
  pitchY: string;
  phaseX: string;
  phaseY: string;
  fit: ApplyPixelGridInput["fit"];
}

const quarter = (value: number) => Math.round(value * 4) / 4;

function baseGrid(preview: GridPreview, target: Target): PixelGrid {
  return (
    preview.settings.detectedGrid ?? estimateSquareGrid(preview.source, target)
  );
}

function GridValue({
  label,
  value,
  step,
  stepper,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  step: number;
  stepper: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const nudge = (delta: number) => {
    const current = Number(value);
    if (Number.isFinite(current)) {
      onChange(String(Math.max(0, quarter(current + delta))));
    }
  };
  return (
    <div className="jobs-grid-field">
      <label htmlFor={id}>{label}</label>
      <div className="jobs-grid-well">
        <Input
          id={id}
          type="text"
          inputMode="decimal"
          size="compact"
          value={value}
          disabled={disabled}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
        {stepper && (
          <span className="jobs-grid-steps">
            <Button
              type="button"
              variant="secondary"
              size="icon-sm"
              aria-label={`Decrease ${label}`}
              disabled={disabled}
              onClick={() => {
                nudge(-step);
              }}
            >
              −
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="icon-sm"
              aria-label={`Increase ${label}`}
              disabled={disabled}
              onClick={() => {
                nudge(step);
              }}
            >
              +
            </Button>
          </span>
        )}
      </div>
    </div>
  );
}

function GridFieldsSection({
  draft,
  valid,
  changed,
  update,
  onReset,
}: {
  draft: GridDraft;
  valid: boolean;
  changed: number;
  update: (value: Partial<GridDraft>) => void;
  onReset: () => void;
}) {
  return (
    <section
      className="jobs-inspector-section jobs-grid-fields"
      aria-label="Pixel grid"
    >
      <GridValue
        label="Pitch X"
        value={draft.pitchX}
        step={0.25}
        stepper={false}
        disabled={false}
        onChange={(value) => {
          update({ pitchX: value });
        }}
      />
      <GridValue
        label="Pitch Y"
        value={draft.pitchY}
        step={0.25}
        stepper={false}
        disabled={false}
        onChange={(value) => {
          update({ pitchY: value });
        }}
      />
      <GridValue
        label="Phase X"
        value={draft.phaseX}
        step={1}
        stepper
        disabled={false}
        onChange={(value) => {
          update({ phaseX: value });
        }}
      />
      <GridValue
        label="Phase Y"
        value={draft.phaseY}
        step={1}
        stepper
        disabled={false}
        onChange={(value) => {
          update({ phaseY: value });
        }}
      />
      <div className="jobs-grid-edge">
        <span id="jobs-edge-cells">Edge cells</span>
        <ToggleGroup
          aria-labelledby="jobs-edge-cells"
          className="jobs-edge-toggle"
          value={[draft.fit]}
          onValueChange={(value) => {
            if (value[0] === "pad" || value[0] === "crop") {
              update({ fit: value[0] });
            }
          }}
        >
          <ToggleGroupItem value="pad">Pad</ToggleGroupItem>
          <ToggleGroupItem value="crop">Crop</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {!valid && (
        <p role="alert" className="jobs-inspector-text">
          Enter valid grid pitch and phase.
        </p>
      )}
      <p className="jobs-grid-reset">
        <Button
          type="button"
          variant="secondary"
          size="compact"
          disabled={changed === 0}
          onClick={onReset}
        >
          Reset to detected
        </Button>
        <span>
          {changed} {changed === 1 ? "value" : "values"} changed
        </span>
      </p>
    </section>
  );
}

function GridPreparedSection({
  target,
  ready,
  status,
  identity,
  updating,
  data,
}: {
  target: Target;
  ready: boolean;
  status: string;
  identity: string;
  updating: boolean;
  data: GridPreview | undefined;
}) {
  return (
    <section className="jobs-inspector-section" aria-label="Prepared">
      <h4>
        Prepared · {target.width} × {target.height}
        <output data-tone={ready ? "success" : "selection"}>
          {ready ? status : "Stale"}
        </output>
      </h4>
      <div className="jobs-grid-prepared" data-stale={!ready}>
        {data !== undefined && (
          <div className="jobs-actual jobs-actual-inline" data-stale={!ready}>
            {[1, 3].map((scale) => (
              <figure key={scale}>
                <ActualPreview src={data.targetPng} {...target} scale={scale} />
                <figcaption>{scale === 1 ? "1:1" : `${scale}×`}</figcaption>
              </figure>
            ))}
          </div>
        )}
        {!ready && (
          <div className="jobs-grid-prepared-status">
            {updating && (
              <Spinner className="mx-auto mb-1" aria-hidden="true" />
            )}
            <strong>{status}</strong>
            <small>
              {identity}
              {data && " · Previous preview"} · Local preview
            </small>
          </div>
        )}
      </div>
      {ready && data?.settings.silhouetteCropped === true && (
        <p role="alert" className="jobs-inspector-text" data-tone="warning">
          Visible silhouette cropped — review required.
        </p>
      )}
    </section>
  );
}

function gridPreviewStatus(ready: boolean, valid: boolean, failed: boolean) {
  if (ready) {
    return "up to date";
  }
  if (!valid) {
    return "Check grid values";
  }
  return failed ? "Preview failed" : "Updating prepared preview";
}

function useGridPreviewDraft({
  ctx,
  initial,
  initialRequest,
  request,
  requestKey,
}: {
  ctx: JobsContext;
  initial: GridPreview;
  initialRequest: ApplyPixelGridInput;
  request?: ApplyPixelGridInput;
  requestKey: string;
}) {
  const draft = useCreateStore({
    request: initialRequest,
    lastPreview: initial,
  });
  const commit = useEffectEvent((key: string) => {
    if (request !== undefined && key === requestKey) {
      draft.setState((state) => ({ ...state, request }));
    }
  });
  useEffect(() => {
    const timer = setTimeout(() => {
      commit(requestKey);
    }, 250);
    return () => {
      clearTimeout(timer);
    };
  }, [requestKey]);
  const { request: committed, lastPreview } = useSelector(draft);
  const query = useQuery(
    preparedOptions(ctx, committed, initial.inputCandidate)
  );
  const verified =
    query.isSuccess && !query.isFetching && hashKey([committed]) === requestKey
      ? query.data
      : undefined;
  useEffect(() => {
    if (verified !== undefined) {
      draft.setState((state) =>
        state.lastPreview === verified
          ? state
          : { ...state, lastPreview: verified }
      );
    }
  }, [draft, verified]);
  return { committed, query, verified, lastPreview };
}

function SingleReviewStage({
  slot,
  candidate,
  initial,
  gridStore,
}: {
  slot: Slot;
  candidate: Candidate;
  initial: GridPreview;
  gridStore?: Store<GridSettings>;
}) {
  const overlay = useCreateStore({ visible: true });
  const visible = useSelector(overlay, (state) => state.visible);
  const { source } = initial;
  const { attach, box, dpr } = usePreviewBox();
  const scale = fitScale(box, source, dpr);
  const frame = scaledSize(source, scale, dpr);
  return (
    <div className="jobs-stage jobs-stage-preview" data-matte="checker">
      <div className="jobs-stage-bar">
        <CandidateChip slot={slot} candidate={candidate} suffix="Source" />
        {gridStore !== undefined && (
          <div className="jobs-stage-zoom">
            <Toggle
              className="jobs-grid-switch"
              pressed={visible}
              onPressedChange={(next) => {
                overlay.setState(() => ({ visible: next }));
              }}
            >
              <span aria-hidden="true" /> Grid · px/cell
            </Toggle>
          </div>
        )}
      </div>
      <div className="jobs-stage-viewport" ref={attach}>
        <div className="jobs-grid-frame" style={frame}>
          <ImageViewer
            canvasOnly
            fixedZoom
            fitMaxWidth={Math.max(frame.width, frame.height)}
            width={source.width}
            height={source.height}
            src={initial.inputPng}
            identity={source.sha256}
            label="Source"
            canvasLabel="Source"
            gridStore={visible ? gridStore : undefined}
          />
        </div>
      </div>
    </div>
  );
}

function GridEditor({
  props,
  slot,
  candidate,
  target,
  initial,
}: {
  props: ReviewProps;
  slot: Slot;
  candidate: Candidate;
  target: Target;
  initial: GridPreview;
}) {
  const { ctx, job } = props;
  const base = baseGrid(initial, target);
  const store = useCreateStore(
    initialGridSettings(null, initial.settings.manualGrid ?? base)
  );
  const form = useForm({ defaultValues: { fit: initial.settings.fit } });
  const fit = useSelector(form.store, (state) => state.values.fit);
  const measurements = useSelector(store);
  const draft = { ...measurements, fit };
  const { source } = initial;
  const grid = manualGrid(measurements) ?? base;
  const valid = gridIsValid(grid, source.width, source.height);
  const fields = ["pitchX", "pitchY", "phaseX", "phaseY"] as const;
  const changed =
    fields.filter((field) => Number(draft[field]) !== base[field]).length +
    (draft.fit === "pad" ? 0 : 1);
  const gridChanged = fields.some(
    (field) => Number(draft[field]) !== base[field]
  );
  const initialRequest = {
    ...defaultRequest(ctx.projectId, initial.inputCandidate, target),
    fit: initial.settings.fit,
    manualGrid: initial.settings.manualGrid,
    alphaThreshold: initial.settings.alphaThreshold,
  };
  const parsed = applyPixelGridInputSchema.safeParse({
    ...initialRequest,
    manualGrid: gridChanged ? grid : null,
    fit: draft.fit,
  });
  const request = valid && parsed.success ? parsed.data : undefined;
  const requestKey = request === undefined ? "invalid" : hashKey([request]);
  const { committed, query, verified, lastPreview } = useGridPreviewDraft({
    ctx,
    initial,
    initialRequest,
    request,
    requestKey,
  });
  const ready = verified !== undefined;
  useRememberPreview(
    ctx,
    candidate.resultId,
    committed,
    verified?.targetSha256
  );
  const selection: PreparedSelection | undefined = verified
    ? { request: committed, preview: verified }
    : undefined;
  const estimated = initial.settings.detectedGrid === null;
  const update = (value: Partial<GridDraft>) => {
    if (value.fit) {
      form.setFieldValue("fit", value.fit);
      return;
    }
    store.setState((state) => ({ ...state, ...value }));
  };
  const status = gridPreviewStatus(ready, request !== undefined, query.isError);
  const label = `Keep ${shortCandidateId(candidate)} with this grid`;
  return (
    <>
      <ReviewFocus
        props={props}
        title={`Review ${shortCandidateId(candidate)}`}
      >
        <SingleReviewStage
          slot={slot}
          candidate={candidate}
          initial={initial}
          gridStore={store}
        />
      </ReviewFocus>
      <InspectorShell
        title={`${slotName(slot)} · ${shortCandidateId(candidate)} · Grid`}
        note={`Source ${source.width} × ${source.height}`}
        actions={
          <>
            <ApprovalButton
              props={props}
              slot={slot}
              candidate={candidate}
              label={label}
              selection={selection}
              context={previewApproval(target, query)}
            />
            <div className="jobs-action-pair">
              <OpenInEditor
                requirePreview
                ctx={ctx}
                job={job}
                slot={slot}
                candidate={candidate}
                selection={selection}
              />
              <SetAsideAction ctx={ctx} candidate={candidate} />
            </div>
          </>
        }
        footnote={`Saves exactly the ${target.width} × ${target.height} prepared PNG above. The source PNG stays untouched.`}
      >
        <CandidateQuestions
          ctx={ctx}
          job={job}
          slot={slot}
          candidateImage={{ src: verified?.targetPng }}
        />
        <section className="jobs-inspector-section jobs-grid-detected">
          <p>
            <b>
              {estimated ? "Estimated" : "Detected"} · {base.pitchX} px
            </b>
          </p>
          <p className="jobs-inspector-text">
            {estimated
              ? "No reliable grid was detected. Pitch is estimated from the target size. Nudge pitch or phase until the overlay sits on pixel edges."
              : "Detected pitch shown. Adjust only if the overlay drifts off pixel edges."}
          </p>
        </section>
        <GridFieldsSection
          draft={draft}
          valid={valid}
          changed={changed}
          update={update}
          onReset={() => {
            form.setFieldValue("fit", "pad");
            store.setState(() => initialGridSettings(null, base));
          }}
        />
        <GridPreparedSection
          target={target}
          ready={ready}
          status={status}
          identity={shortCandidateId(candidate)}
          updating={query.isFetching}
          data={verified ?? lastPreview}
        />
        {query.isError && (
          <Button
            onClick={() => {
              void query.refetch();
            }}
          >
            Retry preview
          </Button>
        )}
      </InspectorShell>
    </>
  );
}

function GridPreviewStatus({
  target,
  query,
}: {
  target: ApplyPixelGridInput["targetSize"];
  query: ReturnType<typeof usePreparedPreview>["query"];
}) {
  if (!targetSizeSchema.safeParse(target).success) {
    return (
      <p role="alert" className="jobs-stage-status">
        Target size is unsupported. Choose a supported size in the Editor.
      </p>
    );
  }
  if (query.isError) {
    return (
      <p role="alert" className="jobs-stage-status">
        Target preview unavailable or Candidate identity changed.
        <Button
          onClick={() => {
            void query.refetch();
          }}
        >
          Retry preview
        </Button>
      </p>
    );
  }
  return (
    <output className="jobs-stage-status">Preparing target preview…</output>
  );
}

export function GridReview({
  adjustGrid = false,
  ...props
}: ReviewProps & { adjustGrid?: boolean }) {
  const { ctx, job, slot } = props;
  const target = pixelTarget(job);
  const candidate = slotCandidate(slot);
  const { preview, query } = usePreparedPreview(ctx, candidate, target);
  if (!candidate || !target) {
    return null;
  }
  if (!preview) {
    return (
      <>
        <ReviewFocus
          props={props}
          title={`Review ${shortCandidateId(candidate)}`}
        >
          <div className="jobs-stage" data-matte="checker">
            <GridPreviewStatus target={target} query={query} />
          </div>
        </ReviewFocus>
        <InspectorShell
          title={`${slotName(slot)} · ${shortCandidateId(candidate)} · Grid`}
        >
          <SlotFacts ctx={ctx} slot={slot} />
        </InspectorShell>
      </>
    );
  }
  if (!adjustGrid && !gridDetectionUncertain(preview)) {
    return (
      <>
        <ReviewFocus
          props={props}
          title={`Review ${shortCandidateId(candidate)}`}
        >
          <SingleReviewStage
            slot={slot}
            candidate={candidate}
            initial={preview}
          />
        </ReviewFocus>
        <CompareInspector
          key={candidate.resultId}
          props={props}
          slot={slot}
          candidate={candidate}
          target={target}
        />
      </>
    );
  }
  return (
    <GridEditor
      key={hashKey([candidate, preview.source, preview.settings.detectedGrid])}
      props={props}
      slot={slot}
      candidate={candidate}
      target={target}
      initial={preview}
    />
  );
}

function HdReviewContent({
  props,
  candidate,
}: {
  props: ReviewProps;
  candidate: Candidate;
}) {
  const { ctx, job, slot } = props;
  const image = useCandidateImage(ctx.jobs, ctx.projectId, job.id, candidate);
  const hd = job.request.settings?.artType === "hd";
  const target = job.request.settings?.targetSize ?? null;
  const ratio = aspectRatio(candidate.width, candidate.height);
  const needsResize = awaitsHdResize(job, candidate);
  return (
    <>
      <ReviewFocus
        props={props}
        title={`Review ${shortCandidateId(candidate)}`}
      >
        <div className="jobs-stage jobs-hd-stage">
          <header>
            <h3>{hd ? "HD preparation" : "Source preview"}</h3>
          </header>
          <figure>
            <figcaption>
              <b>Source</b>
              <span>
                {candidate.width} × {candidate.height}
                {ratio !== undefined && ratio !== "" && ` · ${ratio}`}
              </span>
            </figcaption>
            {image.data !== undefined && image.data !== "" && (
              <img src={image.data} alt="Verified candidate" />
            )}
          </figure>
          <footer>
            <span>Source unchanged</span>
            <span>Fit view</span>
          </footer>
        </div>
      </ReviewFocus>
      <InspectorShell
        title={`${slotName(slot)} · ${shortCandidateId(candidate)}${hd ? " · HD" : ""}`}
        note={`Attempt ${slot.attempts.length}`}
        actions={
          <>
            <ApprovalButton
              props={props}
              slot={slot}
              candidate={candidate}
              label={`Keep ${shortCandidateId(candidate)}`}
              png={needsResize ? undefined : image.data}
            />
            <div className="jobs-action-pair">
              <OpenInEditor
                ctx={ctx}
                job={job}
                slot={slot}
                candidate={candidate}
              />
              <SetAsideAction ctx={ctx} candidate={candidate} />
            </div>
          </>
        }
        footnote={
          needsResize || ctx.approved.has(candidate.resultId)
            ? "The Source stays unchanged."
            : "Approving saves the checked Source as it is."
        }
      >
        <CandidateQuestions
          ctx={ctx}
          job={job}
          slot={slot}
          candidateImage={{ src: image.data }}
        />
        <section className="jobs-inspector-section" aria-label="Selected slot">
          <SlotFacts ctx={ctx} slot={slot} />
        </section>
        <section className="jobs-inspector-section" aria-label="Target size">
          <h4>Target size</h4>
          <p className="jobs-inspector-pair">
            <span>Width × height</span>
            <b>
              {target ? `${target.width} × ${target.height}` : "Source size"}
            </b>
          </p>
          <p className="jobs-inspector-text">
            {needsResize
              ? "Open in Editor and prepare the HD delivery to approve it at this size."
              : `Approval keeps the Source at ${candidate.width} × ${candidate.height}.`}
          </p>
        </section>
      </InspectorShell>
    </>
  );
}

export function HdReview(props: ReviewProps) {
  const candidate = slotCandidate(props.slot);
  return candidate ? (
    <HdReviewContent
      key={candidate.resultId}
      props={props}
      candidate={candidate}
    />
  ) : null;
}
