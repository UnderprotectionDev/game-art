import { startJobInputSchema } from "@gameartcraft/contracts";
import type { GenerationJob } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Switch } from "@gameartcraft/ui/components/switch";
import {
  skipToken,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useId, useRef } from "react";
import type { ReactNode } from "react";

import { useNextStepFocus } from "../../../shortcuts";
import { isRevisionEntry } from "../../candidates/ui/import-session";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import type { PreparedSelection } from "../../candidates/ui/prepared-selection";
import { usePixelStats } from "../../editor/ui/workspace/editor-current";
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
  slotExplanation,
  slotName,
  trayStatus,
} from "../../jobs/ui/job-view-model";
import type { Candidate, Slot } from "../../jobs/ui/job-view-model";
import { RetrySlotAction } from "../../jobs/ui/retry-slot";
import { usePreparedTarget } from "../../jobs/ui/workspace/prepared-preview";
import type { JobsContext } from "../../jobs/ui/workspace/types";
import { pictureFillFault } from "./kit-fill";
import {
  KitImage,
  KitInspectorSection,
  KitLayout,
  kitPieces,
  unfinishedPiece,
} from "./kit-layout";
import type { KitPiece, KitPicture, KitRow } from "./kit-layout";
import { kitTarget, savedUiKits } from "./kit-library";
import type { SavedKit } from "./kit-library";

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

function useApprovedPicture(ctx: JobsContext, revision?: RevisionEntry) {
  return useQuery(
    ctx.jobs.referencePreview.queryOptions({
      input: revision
        ? {
            projectId: ctx.projectId,
            revisionId: revision.approvedRevision.revisionId,
          }
        : skipToken,
      networkMode: "always",
      staleTime: Number.POSITIVE_INFINITY,
      retry: false,
    })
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
  const image = useApprovedPicture(ctx, revision);
  return (
    <KitImage
      picture={{ ...revision.revisionResult, src: image.data }}
      zoom={zoom}
      alt={alt}
    />
  );
}

/** A button state that can be drawn now, since Ready is approved. */
const undrawn = "Not drawn yet";

function kitReviewRows(
  ctx: JobsContext,
  jobs: readonly GenerationJob[],
  plans: readonly KitPiece[],
  revisions: readonly RevisionEntry[],
  openJob: (jobId: string) => void,
  generate: (piece: KitPiece) => (() => void) | undefined
): KitRow[] {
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
    const draw = job === undefined && !saved ? generate(piece) : undefined;
    let status = "Missing";
    if (piece === "waiting" || piece === "unavailable") {
      status = draw ? undrawn : "After Ready";
    }
    let tone: KitRow["tone"];
    if (saved || approved) {
      status = "Approved";
      tone = "approved";
    } else if (candidates.length > 0) {
      status = `${candidates.length} to review`;
      tone = "review";
    } else if (job !== undefined) {
      ({ status, tone } = unfinishedPiece(job));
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
          ? draw
          : () => {
              openJob(job.id);
            },
    };
  });
}

function useReadyComparison(
  ctx: JobsContext,
  ready: RevisionEntry | undefined,
  picture: KitPicture,
  prepared: boolean
) {
  const readyImage = useApprovedPicture(ctx, ready);
  const reference =
    ready && readyImage.data !== undefined
      ? { ...ready.revisionResult, src: readyImage.data }
      : undefined;
  const overlay =
    prepared &&
    reference?.width === picture.width &&
    reference.height === picture.height
      ? reference
      : undefined;

  let issue: string | undefined;
  if (prepared && (!ready || readyImage.isError)) {
    issue = "Ready preview unavailable.";
  } else if (prepared && reference && !overlay) {
    issue = "Ready is a different size.";
  }
  return { reference, overlay, issue };
}

function ReadyShape({
  reference,
  candidate,
}: {
  reference: KitPicture;
  candidate: KitPicture;
}) {
  const ready = usePixelStats(reference.src, true).data;
  const state = usePixelStats(candidate.src, true).data;
  if (
    !ready ||
    !state ||
    ready.width !== reference.width ||
    ready.height !== reference.height ||
    state.width !== ready.width ||
    state.height !== ready.height
  ) {
    return null;
  }
  let outside = 0;
  let missing = 0;
  let covered = 0;
  for (const [i, alpha] of ready.alpha.entries()) {
    if (alpha >= 128) {
      covered += 1;
      if (state.alpha[i] < 128) {
        missing += 1;
      }
    } else if (state.alpha[i] >= 128) {
      outside += 1;
    }
  }
  if (!covered) {
    return null;
  }
  return (
    <output aria-label="Shape compared with Ready">
      {outside + missing === 0 ? (
        <span>Same shape</span>
      ) : (
        <>
          {outside > 0 && <span>{outside} px outside</span>}
          {missing > 0 && <span>{missing} px missing</span>}
        </>
      )}
    </output>
  );
}

function SiblingStage({
  ctx,
  job,
  candidate,
  picture,
  prepared,
  revisions,
}: {
  ctx: JobsContext;
  job: GenerationJob;
  candidate: Candidate;
  picture: KitPicture;
  prepared: boolean;
  revisions: readonly RevisionEntry[];
}) {
  const selected = job.request.uiKit?.piece;
  const overlayId = useId();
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
  const ready = siblings.find(({ piece }) => piece === "ready")?.revision;
  const { reference, overlay, issue } = useReadyComparison(
    ctx,
    ready,
    picture,
    prepared
  );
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
          {picture.width} × {picture.height}{" "}
          {prepared ? `PNG, up to ${zoom}×` : "source preview"}
        </code>
        {overlay && (
          <label htmlFor={overlayId}>
            Overlay Ready
            <Switch
              key={candidate.resultId}
              className="kit-contrast-switch"
              id={overlayId}
            />
          </label>
        )}
        {(selected === "waiting" || selected === "unavailable") &&
          issue !== undefined && <output>{issue}</output>}
      </header>
      {siblings.map(({ piece, revision }) => (
        <section key={piece}>
          <header>
            <strong>{kitPieces[piece]}</strong>
            <span data-tone="approved">Approved</span>
          </header>
          {piece === "ready" ? (
            <KitImage picture={reference} zoom={zoom} alt="Ready" />
          ) : (
            <ApprovedPicture
              ctx={ctx}
              revision={revision}
              zoom={zoom}
              alt={kitPieces[piece]}
            />
          )}
        </section>
      ))}
      <section className="kit-compared-candidate">
        <header>
          <strong>{shortCandidateId(candidate)}</strong>
          <span>{kitPieces[job.request.uiKit?.piece ?? "other"]}</span>
          {overlay && <ReadyShape reference={overlay} candidate={picture} />}
        </header>
        <div className="kit-state-comparison">
          <KitImage picture={picture} zoom={zoom} alt="State candidate" />
          {overlay && (
            <span aria-hidden="true">
              <KitImage picture={overlay} zoom={zoom} />
            </span>
          )}
        </div>
      </section>
    </div>
  );
}

/** A frame keeps its opening and other graphics have no set shape. */
const solidPieces = new Set<string>([
  "panel",
  "ready",
  "waiting",
  "unavailable",
]);

const fillNotes = {
  hollow:
    "The middle of this picture is see-through. This piece needs a filled face.",
  background:
    "The corners are not transparent. A background may still be there.",
};

/** Says what the eye can miss on a checkerboard before the piece is kept. */
function FillWarning({ resultId, src }: { resultId: string; src?: string }) {
  const fault = useQuery({
    queryKey: ["kit-fill", resultId, src?.length],
    queryFn:
      src === undefined || src === ""
        ? skipToken
        : async () => await pictureFillFault(src),
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  }).data;
  return fault ? <p role="alert">{fillNotes[fault]}</p> : null;
}

const reviewCopy = {
  panel: {
    title: "Look for letters",
    detail: "Check the PNG for faint lettering before you keep it.",
    actions: "If you see letters",
    editor: "Erase them in Editor",
  },
  ready: {
    title: "Check the button face",
    detail:
      "The checkerboard shows transparency. Check for gaps where the label will go.",
    actions: "What to do",
    editor: "Open in Editor",
  },
  state: {
    title: "Compare the states",
    detail:
      "Check for double edges or a shifted frame. Shape counts compare pixels at 50% opacity or higher against Ready. Only the candidate is saved.",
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

interface NextPiece {
  label: string;
  note: string;
  handleOpen: () => void;
}

/** What is left to do for the kit once the shown piece is approved. */
function nextPiece(
  ctx: JobsContext,
  kitId: string,
  rows: readonly KitRow[]
): NextPiece | undefined {
  const review = rows.find(({ tone }) => tone === "review");
  if (review?.open) {
    return {
      label: `Review ${kitPieces[review.piece]}`,
      note: "This piece is next in the kit.",
      handleOpen: review.open,
    };
  }
  const failed = rows.find(({ tone }) => tone === "failed");
  if (failed?.open) {
    return {
      label: `Open ${kitPieces[failed.piece]} to retry…`,
      note: "This piece has no picture yet. Opening its job sends nothing.",
      handleOpen: failed.open,
    };
  }
  const draw = rows.find(
    ({ status, open }) => status === undrawn && open !== undefined
  );
  if (draw?.open) {
    return {
      label: `Generate ${kitPieces[draw.piece]}…`,
      note: "Opens Generate with Ready as the reference. Nothing is sent yet.",
      handleOpen: draw.open,
    };
  }
  const { openKit } = ctx;
  return (
    openKit && {
      label: "Open kit in Library",
      note: rows.every(({ tone }) => tone === "approved")
        ? "Every piece is approved. Set the margins and deliver it to Godot from there."
        : "See what is still missing.",
      handleOpen: () => {
        openKit(kitId);
      },
    }
  );
}

/** Opens Generate for a button state once Ready is kept. */
function useKitPieceLaunch(ctx: JobsContext, kit: SavedKit | undefined) {
  const entries = [...(kit?.approved ?? [])];
  const images = useQueries({
    queries: entries.map(([, entry]) =>
      ctx.jobs.referencePreview.queryOptions({
        input: {
          projectId: ctx.projectId,
          revisionId: entry.approvedRevision.revisionId,
        },
        networkMode: "always",
        staleTime: Number.POSITIVE_INFINITY,
        retry: false,
      })
    ),
  });
  const pictures = new Map(
    entries.map(([piece, entry], index) => [
      piece,
      { ...entry.revisionResult, src: images[index]?.data },
    ])
  );
  const ready = kit?.approved.get("ready");
  const { generateKitPiece } = ctx;
  return (piece: KitPiece) =>
    kit &&
    ready &&
    generateKitPiece &&
    (piece === "waiting" || piece === "unavailable")
      ? () => {
          generateKitPiece(kitTarget(kit, piece, ready, pictures));
        }
      : undefined;
}

/** The next step of a piece. */
function NextStep({
  ready,
  children,
}: {
  ready: boolean;
  children: ReactNode;
}) {
  const surface = useRef<HTMLElement>(null);
  useNextStepFocus(surface, ready);
  return (
    <footer ref={surface} className="kit-inspector-footer">
      {children}
    </footer>
  );
}

function PieceApproved({
  name,
  other,
  next,
  openEditor,
}: {
  name: string;
  /** Another picture of this piece is the approved one. */
  other: boolean;
  next?: NextPiece;
  openEditor?: () => void;
}) {
  return (
    <>
      <KitInspectorSection title={`${name} is approved`}>
        <p>
          {other
            ? "Another picture of this piece is the approved one. This candidate stays here."
            : "The PNG is in Library as its own Asset."}
        </p>
      </KitInspectorSection>
      {openEditor && (
        <KitInspectorSection title="Change it">
          <Button variant="secondary" onClick={openEditor}>
            Open in Editor
          </Button>
        </KitInspectorSection>
      )}
      {next && (
        <NextStep ready>
          <Button onClick={next.handleOpen}>{next.label}</Button>
          <p>{next.note}</p>
        </NextStep>
      )}
    </>
  );
}

function pendingTurnNote(ctx: JobsContext, job: GenerationJob, slot: Slot) {
  if (
    slot.status === "candidateTurnIncomplete" ||
    slot.status === "candidateAwaitingTurn"
  ) {
    return <output>{slotExplanation(slot, job, ctx.approved)}</output>;
  }
  return null;
}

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
  handleEditor,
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
  handleEditor?: () => void;
}) {
  const copy = reviewCopy[mode];
  const identifier = shortCandidateId(candidate);
  const attempt = latestAttempt(slot);
  const readyToKeep =
    canApprove(slot) &&
    (pixelTarget(job) === undefined || selection !== undefined);
  let footnote = "The target preview is being prepared.";
  if (readyToKeep) {
    footnote = "Next you name it and approve it.";
  } else if (unreadable) {
    footnote = "Open the Editor to review the target size.";
  }
  return (
    <>
      <KitInspectorSection title={copy.title} detail={identifier}>
        <p>{copy.detail}</p>
        {job.request.uiKit && solidPieces.has(job.request.uiKit.piece) && (
          <FillWarning resultId={candidate.resultId} src={src} />
        )}
        {!unreadable && pendingTurnNote(ctx, job, slot)}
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
        {handleEditor && (
          <Button variant="secondary" onClick={handleEditor}>
            {copy.editor}
          </Button>
        )}
      </KitInspectorSection>
      <NextStep key={slot.id} ready={readyToKeep}>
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
      </NextStep>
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
    let status = trayStatus(slot, job.paused).label;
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
  } = usePreparedTarget(ctx, candidate, pixelTarget(job));
  const selection =
    preview && previewRequest
      ? { preview, request: previewRequest }
      : undefined;
  const savedKit =
    kit && savedUiKits(ctx.generationRecords ?? []).get(kit.kitId);
  const launch = useKitPieceLaunch(ctx, savedKit);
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
  } else if (kit.piece === "ready") {
    mode = "ready";
  } else if (derived) {
    mode = "state";
    heading = "Is it still the same button?";
  }
  const decided = alreadyChosen || ctx.approved.has(candidate.resultId);
  const { openEditor } = ctx;
  const handleEditor =
    openEditor &&
    (() => {
      openEditor({ jobId: job.id, slotId: slot.id, candidate, selection });
    });
  if (decided) {
    heading = `${label} is approved`;
  }
  const name = `${kit.name} · ${label}`;
  // A project may outlive its local job journal. Older requests have no plan.
  const plans = kit.plannedPieces ?? [
    ...new Set([
      ...siblings.flatMap(({ request }) =>
        request.uiKit ? [request.uiKit.piece] : []
      ),
      ...revisions.flatMap(({ uiKit, activeRevision }) =>
        uiKit && activeRevision !== false ? [uiKit.piece] : []
      ),
    ]),
  ];
  const rows = kitReviewRows(ctx, siblings, plans, revisions, openJob, launch);
  return (
    <KitLayout
      name={kit.name}
      place="jobs"
      crumb={`${kit.name} › ${label} · ${shortJobId(job)}`}
      heading={heading}
      rows={rows}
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
            prepared={preview !== undefined}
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
        decided ? (
          <PieceApproved
            name={label}
            other={alreadyChosen}
            next={nextPiece(ctx, kit.kitId, rows)}
            openEditor={handleEditor}
          />
        ) : (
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
            handleEditor={handleEditor}
          />
        )
      }
    />
  );
}
