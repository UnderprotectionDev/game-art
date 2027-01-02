import {
  ASSET_NAME_MAX_LENGTH,
  motionClipOptions,
  motionReplacement,
} from "@gameartcraft/contracts";
import type { GenerationJob, Project } from "@gameartcraft/contracts";

import { clipDisplayName } from "../../animations/ui/motion-presets";
import {
  clipTitle,
  jobDirection,
} from "../../characters/ui/clips/clip-direction";
import { viewTitle } from "../../characters/ui/views/view-words";
import { graphemes } from "../../library/ui/asset-name";
import { referenceDisplayName } from "../../styles/ui/profile-reference";

export type Slot = GenerationJob["slots"][number];
export type Attempt = Slot["attempts"][number];
export type Candidate = NonNullable<Attempt["candidate"]>;
export interface JobOpenRequest {
  jobId: string;
  mode: "detail" | "review";
  slotId?: string;
  /** A clip made on this computer from the job's own one. */
  resultId?: string;
}

/** Presentation tone shared by slot thumbnails, tiles and history marks. */
export type Tone =
  | "review"
  | "data"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "muted";

export function shortJobId(job: Pick<GenerationJob, "id">) {
  return `J-${job.id.slice(0, 4).toUpperCase()}`;
}

export function shortCandidateId(candidate: Pick<Candidate, "resultId">) {
  return `C-${candidate.resultId.slice(0, 4).toUpperCase()}`;
}

export function approvedCandidateLabel(
  candidate: Candidate,
  approved: ReadonlySet<string>,
  records: Project["generationRecords"] | undefined
): string | null {
  if (!approved.has(candidate.resultId)) {
    return null;
  }
  const record = records?.find(
    (entry) => entry.approvedCandidateResultId === candidate.resultId
  );
  const name =
    record === undefined
      ? shortCandidateId(candidate)
      : (record.assetName ?? referenceDisplayName(record));
  return `Approved · ${name}`;
}

export function slotName(slot: Pick<Slot, "ordinal">) {
  return `S${slot.ordinal}`;
}

export function latestAttempt(slot: Slot) {
  return slot.attempts.at(-1);
}

/** The Candidate a slot can offer for review: its latest verified PNG. */
export function slotCandidate(slot: Slot) {
  const attempt = latestAttempt(slot);
  return attempt?.candidate !== null &&
    attempt?.candidate !== undefined &&
    attempt.preparation !== "pending"
    ? attempt.candidate
    : undefined;
}

export function pngInvalid(slot: Slot) {
  const attempt = latestAttempt(slot);
  return (
    slot.status === "failed" &&
    (attempt?.terminal === "completed" ||
      (!slot.retryEligible && attempt?.artifactInvalid === true))
  );
}

export function slotNames(slots: Slot[]) {
  const ordinals = slots.map((slot) => slot.ordinal);
  const first = ordinals.at(0);
  const last = ordinals.at(-1);
  if (first === undefined || last === undefined) {
    return "";
  }
  const contiguous = ordinals.every((value, index) => value === first + index);
  if (ordinals.length > 2 && contiguous) {
    return `S${first}–S${last}`;
  }
  return ordinals.map((value) => `S${value}`).join(", ");
}

/** The first line or sentence part of a prompt. */
export function promptTitle(prompt: string) {
  const [firstPart] = prompt.split(/\n|[,.](?=\s)/u);
  const title = firstPart?.trim() ?? "";
  return title === "" ? prompt : title;
}

export function jobTitle(job: GenerationJob) {
  const { tileset, uiKit, view } = job.request;
  if (uiKit !== undefined) {
    const piece = uiKit.piece[0]?.toUpperCase() + uiKit.piece.slice(1);
    return `${uiKit.name} · ${piece}`;
  }
  if (tileset !== undefined) {
    return tileset.name;
  }
  if (view !== undefined) {
    return viewTitle(view.characterName, view.facing);
  }
  const direction = jobDirection(job);
  if (direction !== undefined) {
    return clipTitle(direction);
  }
  const clip = motionClipOptions(job.request.motion);
  if (clip !== undefined) {
    return clip.name;
  }
  const { motion, prompt } = job.request;
  if (motion !== undefined && clipDisplayName(prompt) !== prompt) {
    return clipDisplayName(prompt);
  }
  return promptTitle(prompt);
}

/** The first graphemes of `text` within `limit` characters, cut after a whole
 * word when that keeps at least half of them. */
function shortened(text: string, limit: number) {
  let head = "";
  let length = 0;
  for (const part of graphemes(text)) {
    // Counted like the name limit: by code point.
    length += part.match(/./gsu)?.length ?? 0;
    if (length > limit) {
      const space = head.lastIndexOf(" ");
      return space >= head.length / 2 ? head.slice(0, space) : head;
    }
    head += part;
  }
  return head;
}

/** The name an approval starts from: the job's title and the slot number. */
export function candidateName(job: GenerationJob, slot: Pick<Slot, "ordinal">) {
  const suffix = ` ${slot.ordinal}`;
  const title = jobTitle(job)
    .replaceAll(/\p{Cc}/gu, " ")
    .trim();
  return (
    shortened(
      title === "" ? "Candidate" : title,
      ASSET_NAME_MAX_LENGTH - suffix.length
    ).trimEnd() + suffix
  );
}

export function artTypeLabel(job: GenerationJob) {
  const { settings } = job.request;
  if (settings === null) {
    return "Image";
  }
  return settings.artType === "hd" ? "HD" : "Pixel art";
}

export function targetLabel(job: GenerationJob) {
  const target = job.request.settings?.targetSize;
  return target ? `${target.width} × ${target.height}` : undefined;
}

export function pixelTarget(job: GenerationJob) {
  const { settings } = job.request;
  return job.request.motion === undefined &&
    settings?.artType === "pixelArt" &&
    settings.targetSize !== null
    ? settings.targetSize
    : undefined;
}

/** HD results at another size are prepared in the Editor before approval. */
export function awaitsHdResize(job: GenerationJob, candidate: Candidate) {
  const target = job.request.settings?.targetSize ?? null;
  return (
    pixelTarget(job) === undefined &&
    target !== null &&
    (target.width !== candidate.width || target.height !== candidate.height)
  );
}

export function canApprove(slot: Slot) {
  const preparation = latestAttempt(slot)?.preparation;
  return (
    slotCandidate(slot) !== undefined &&
    (preparation === undefined || preparation === "locked")
  );
}

/** The next slot, wrapping around, whose Candidate review can still approve.
 * `decided` holds the approved and the set aside results. */
export function nextUnapprovedSlot(
  job: GenerationJob,
  current: Slot,
  decided: ReadonlySet<string>
): Slot | undefined {
  // Approving one AI Edit supersedes the Revision its siblings were made from.
  if (job.request.editRevisionId !== undefined) {
    return undefined;
  }
  const index = job.slots.findIndex((slot) => slot.id === current.id);
  return [...job.slots.slice(index + 1), ...job.slots.slice(0, index)].find(
    (slot) => {
      const candidate = slotCandidate(slot);
      return (
        candidate !== undefined &&
        canApprove(slot) &&
        !decided.has(candidate.resultId) &&
        !awaitsHdResize(job, candidate)
      );
    }
  );
}

export interface JobCounts {
  candidates: Slot[];
  running: Slot[];
  waiting: Slot[];
  failed: Slot[];
  unknown: Slot[];
  cancelled: Slot[];
  approved: Slot[];
  setAside: Slot[];
  /** Still to review: neither approved nor set aside. A clip without a
   * direction is decided in the clip editor, so it is never counted here. */
  unapproved: Slot[];
}

const none: ReadonlySet<string> = new Set();

export function jobCounts(
  job: GenerationJob,
  approved: ReadonlySet<string>,
  setAside = none
): JobCounts {
  const of = (...statuses: Slot["status"][]) =>
    job.slots.filter((slot) => statuses.includes(slot.status));
  const candidates = job.slots.filter((slot) => slotCandidate(slot));
  const {
    approved: kept = [],
    setAside: aside = [],
    open = [],
  } = Object.groupBy(candidates, (slot) => {
    const id = slotCandidate(slot)?.resultId ?? "";
    if (approved.has(id)) {
      return "approved";
    }
    return setAside.has(id) ? "setAside" : "open";
  });
  return {
    candidates,
    running: of("running"),
    waiting: of("waiting"),
    failed: of("failed", "preparationFailed"),
    unknown: of("unknown"),
    cancelled: of("cancelled"),
    approved: kept,
    setAside: aside,
    // One approval decides this UI piece. The other slots remain accessible
    // in the kit, without being counted as pending reviews.
    // A redrawn pose is kept or left in the review of its clip.
    unapproved:
      (job.request.uiKit && kept.length > 0) ||
      motionReplacement(job.request.motion) !== undefined
        ? []
        : open,
  };
}

/** One direction holds one picture or clip, so its decision is the status
 * once its work stopped. */
export function viewDecision(
  job: GenerationJob,
  counts: JobCounts
): { label: string; tone: Tone } | undefined {
  const oneDirection = job.request.view ?? jobDirection(job);
  const reskin = motionClipOptions(job.request.motion)?.reskin;
  if ((oneDirection === undefined && reskin === undefined) || job.canCancel) {
    return undefined;
  }
  if (counts.approved.length > 0) {
    return { label: "Approved", tone: "success" };
  }
  if (counts.setAside.length > 0) {
    return { label: "Set aside", tone: "muted" };
  }
  return counts.unapproved.length > 0
    ? { label: "To review", tone: "review" }
    : undefined;
}

/** A finished job leads to what still asks for a decision. */
/** Failures that still ask for a retry. The pictures of one job are choices for
 * the same thing, so an approved one ends the question once the others are
 * decided too. */
export const openFailures = ({ approved, unapproved, failed }: JobCounts) =>
  approved.length > 0 && unapproved.length === 0 ? [] : failed;

function finishedStatus(
  { slots }: GenerationJob,
  { candidates, unapproved }: JobCounts
): { label: string; tone: Tone } {
  return unapproved.length > 0
    ? { label: `${unapproved.length} to review`, tone: "review" }
    : { label: `${candidates.length}/${slots.length} done`, tone: "success" };
}

/** The short status the rail, activity list and title muting share. */
export function jobStatus(
  job: GenerationJob,
  counts: JobCounts,
  paused: boolean
): { label: string; tone: Tone } {
  if (job.cancelRequested && job.canCancel) {
    return { label: "Stopping", tone: "data" };
  }
  if (counts.running.length > 0) {
    return counts.running.length === 1 && counts.waiting.length === 0
      ? { label: "Running", tone: "data" }
      : { label: `${counts.running.length} drawing`, tone: "data" };
  }
  if (counts.waiting.length > 0) {
    return paused || job.paused
      ? { label: `${counts.waiting.length} waiting`, tone: "warning" }
      : { label: `${counts.waiting.length} queued`, tone: "data" };
  }
  if (counts.unknown.length > 0) {
    return {
      label:
        counts.unknown.length === 1
          ? `${slotNames(counts.unknown)} unknown`
          : `${counts.unknown.length} unknown`,
      tone: "info",
    };
  }
  const failed = openFailures(counts);
  if (failed.length > 0) {
    const [slot] = failed;
    if (failed.length === 1 && slot !== undefined && pngInvalid(slot)) {
      return { label: "PNG error", tone: "danger" };
    }
    return {
      label:
        failed.length === 1
          ? `${slotNames(failed)} failed`
          : `${failed.length} failed`,
      tone: "danger",
    };
  }
  // What was finished before the cancellation still waits for a decision.
  if (counts.cancelled.length > 0 && counts.unapproved.length === 0) {
    return { label: "cancelled", tone: "muted" };
  }
  const pending = job.slots.filter(
    (slot) => slot.status === "candidateAwaitingTurn"
  );
  if (pending.length > 0) {
    return { label: `${slotNames(pending)} finishing`, tone: "data" };
  }
  // A picture saved before its turn was cut off is reviewed like any other.
  // The slot inspector tells how the turn ended.
  return finishedStatus(job, counts);
}

export function jobSettled(job: GenerationJob, counts: JobCounts) {
  return (
    !job.canCancel &&
    counts.unapproved.length === 0 &&
    !job.slots.some((slot) => slot.retryEligible)
  );
}

export function referenceCapacityChanged(job: GenerationJob) {
  return job.slots.some(
    (slot) =>
      slot.status === "failed" &&
      latestAttempt(slot)?.terminal === "referenceLimitExceeded"
  );
}

export interface Fact {
  label: string;
  value: string;
  tone: Tone;
  mark: string;
}

export function pngFact(slot: Slot): Fact {
  const candidate = slotCandidate(slot);
  if (candidate) {
    return {
      label: "PNG",
      value: `Checked · ${candidate.width} × ${candidate.height}`,
      tone: "review",
      mark: "◆",
    };
  }
  if (pngInvalid(slot)) {
    return {
      label: "PNG",
      value: "Missing or invalid",
      tone: "danger",
      mark: "!",
    };
  }
  switch (slot.status) {
    case "running":
    case "candidateAwaitingTurn": {
      return {
        label: "PNG",
        value: "Not yet checked",
        tone: "data",
        mark: "–",
      };
    }
    case "waiting": {
      return { label: "PNG", value: "Not sent", tone: "warning", mark: "–" };
    }
    case "unknown": {
      return { label: "PNG", value: "Not available", tone: "info", mark: "–" };
    }
    case "cancelled": {
      return { label: "PNG", value: "Not available", tone: "muted", mark: "–" };
    }
    case "candidateTurnIncomplete":
    case "failed":
    case "preparationFailed":
    case "succeeded": {
      return {
        label: "PNG",
        value: "Not available",
        tone: "danger",
        mark: "–",
      };
    }
    default: {
      return {
        label: "PNG",
        value: "Not available",
        tone: "danger",
        mark: "–",
      };
    }
  }
}

export function turnFact(slot: Slot): Fact {
  const attempt = latestAttempt(slot);
  if (attempt === undefined) {
    return {
      label: "Generation",
      value: slot.status === "cancelled" ? "Not sent" : "Not started",
      tone: slot.status === "cancelled" ? "muted" : "warning",
      mark: "–",
    };
  }
  switch (attempt.terminal) {
    case null: {
      return {
        label: "Generation",
        value: "Still open",
        tone: "data",
        mark: "◌",
      };
    }
    case "completed": {
      return {
        label: "Generation",
        value: "Completed",
        tone: "success",
        mark: "✓",
      };
    }
    case "unknown": {
      return {
        label: "Generation",
        value: "Outcome unknown",
        tone: "info",
        mark: "?",
      };
    }
    case "usageLimit": {
      return {
        label: "Generation",
        value: "Stopped at usage limit",
        tone: "warning",
        mark: "!",
      };
    }
    case "referenceLimitExceeded": {
      return {
        label: "Generation",
        value: "References not sent",
        tone: "warning",
        mark: "!",
      };
    }
    case "cancelled": {
      return {
        label: "Generation",
        value: "Cancelled",
        tone: "muted",
        mark: "–",
      };
    }
    case "interrupted":
    case "timeout": {
      return attempt.candidate === null
        ? {
            label: "Generation",
            value: attempt.terminal === "timeout" ? "Timed out" : "Cut off",
            tone: slot.status === "unknown" ? "info" : "muted",
            mark: slot.status === "unknown" ? "?" : "–",
          }
        : {
            label: "Generation",
            value: `${attempt.terminal === "timeout" ? "Timed out" : "Cut off"} · image saved`,
            tone: "info",
            mark: "!",
          };
    }
    case "failed":
    case "toolUnavailable": {
      return {
        label: "Generation",
        value: "Failed",
        tone: "danger",
        mark: "×",
      };
    }
    default: {
      return {
        label: "Generation",
        value: "Failed",
        tone: "danger",
        mark: "×",
      };
    }
  }
}

export function approvalFact(
  slot: Slot,
  approved: ReadonlySet<string>,
  setAside = none
): Fact {
  const candidate = slotCandidate(slot);
  if (candidate === undefined) {
    return {
      label: "Approval",
      value: "Unavailable",
      tone: "muted",
      mark: "○",
    };
  }
  if (approved.has(candidate.resultId)) {
    return {
      label: "Approval",
      value: "Approved",
      tone: "success",
      mark: "✓",
    };
  }
  return {
    label: "Approval",
    value: setAside.has(candidate.resultId)
      ? "Set aside"
      : "Pending · review result",
    tone: "muted",
    mark: "○",
  };
}

const paletteLockFacts: Record<NonNullable<Attempt["preparation"]>, Fact> = {
  pending: {
    label: "Palette Lock",
    value: "Pending",
    tone: "data",
    mark: "◌",
  },
  locked: {
    label: "Palette Lock",
    value: "Applied",
    tone: "success",
    mark: "✓",
  },
  processingLimit: {
    label: "Palette Lock",
    value: "Processing budget exceeded · Source retained",
    tone: "warning",
    mark: "!",
  },
  cancelled: {
    label: "Palette Lock",
    value: "Cancelled · Source retained",
    tone: "muted",
    mark: "–",
  },
  failed: {
    label: "Palette Lock",
    value: "Failed · Source retained",
    tone: "danger",
    mark: "×",
  },
  interrupted: {
    label: "Palette Lock",
    value: "Interrupted · Source retained",
    tone: "warning",
    mark: "!",
  },
};

/** Local Palette Lock outcome for the latest Attempt, when one was requested. */
export function paletteLockFact(slot: Slot): Fact | undefined {
  const preparation = latestAttempt(slot)?.preparation;
  return preparation === undefined ? undefined : paletteLockFacts[preparation];
}

export function trayStatus(
  slot: Slot,
  paused: boolean
): { label: string; tone: Tone } {
  if (slotCandidate(slot) !== undefined) {
    return { label: "Ready to review", tone: "review" };
  }
  switch (slot.status) {
    case "running": {
      return {
        label: "Drawing…",
        tone: "data",
      };
    }
    case "waiting": {
      return {
        label: paused ? "Waiting · not sent" : "Queued · not sent",
        tone: "warning",
      };
    }
    case "unknown": {
      return { label: "Outcome unknown", tone: "info" };
    }
    case "cancelled": {
      return { label: "Cancelled", tone: "muted" };
    }
    case "candidateAwaitingTurn":
    case "candidateTurnIncomplete":
    case "failed":
    case "preparationFailed":
    case "succeeded": {
      return { label: "View error", tone: "danger" };
    }
    default: {
      return { label: "View error", tone: "danger" };
    }
  }
}

export function slotErrorLabel(slot: Slot) {
  const attempt = latestAttempt(slot);
  if (pngInvalid(slot)) {
    return "PNG error";
  }
  if (attempt?.terminal === "toolUnavailable") {
    return "tool unavailable";
  }
  if (attempt?.terminal === "usageLimit") {
    return "usage limit";
  }
  if (attempt?.terminal === "referenceLimitExceeded") {
    return "reference limit changed";
  }
  if (attempt?.terminal === "interrupted") {
    return "cut off";
  }
  if (slot.status === "preparationFailed") {
    return "prep failed";
  }
  return "tool error";
}

export interface HistoryEntry {
  key: string;
  label: string;
  tone: Tone;
  mark: string;
  pending?: boolean;
}

function terminalEntry(attempt: Attempt, slot: Slot): HistoryEntry | undefined {
  const key = `${attempt.id}:terminal`;
  switch (attempt.terminal) {
    case null: {
      if (pngInvalid(slot)) {
        return undefined;
      }
      return {
        key,
        label:
          attempt.candidate === null
            ? "Waiting for PNG"
            : "Waiting for generation to finish",
        tone: "data",
        mark: "◌",
        pending: true,
      };
    }
    case "completed": {
      if (attempt.candidate === null) {
        return {
          key,
          label: attempt.artifactInvalid
            ? "Generation completed · PNG invalid"
            : "Generation completed · expected file missing",
          tone: "danger",
          mark: "!",
        };
      }
      return { key, label: "Generation completed", tone: "success", mark: "✓" };
    }
    case "failed": {
      return {
        key,
        label: "The image tool returned an error",
        tone: "danger",
        mark: "×",
      };
    }
    case "toolUnavailable": {
      return {
        key,
        label: "Image tool unavailable",
        tone: "danger",
        mark: "×",
      };
    }
    case "usageLimit": {
      return { key, label: "Usage limit reached", tone: "warning", mark: "!" };
    }
    case "referenceLimitExceeded": {
      return {
        key,
        label: "Reference limit changed · not sent",
        tone: "warning",
        mark: "!",
      };
    }
    case "cancelled": {
      return { key, label: "Cancelled", tone: "muted", mark: "–" };
    }
    case "unknown": {
      return {
        key,
        label: "No terminal result · outcome unknown",
        tone: "info",
        mark: "?",
      };
    }
    case "timeout": {
      return {
        key,
        label: "Generation timed out",
        tone: slot.status === "unknown" ? "info" : "warning",
        mark: "!",
      };
    }
    case "interrupted": {
      return {
        key,
        label:
          attempt.cleanupReason === "cancellation"
            ? "Generation interrupted by cancellation"
            : "Generation interrupted",
        tone: "warning",
        mark: "!",
      };
    }
    default: {
      return undefined;
    }
  }
}

/** Recorded Attempt evidence only; the journal keeps no event times. */
export function attemptHistory(attempt: Attempt, slot: Slot): HistoryEntry[] {
  const entries: HistoryEntry[] = [
    {
      key: `${attempt.id}:sent`,
      label: "Request sent",
      tone: "success",
      mark: "✓",
    },
  ];
  if (attempt.turnId !== null) {
    entries.push({
      key: `${attempt.id}:turn`,
      label: "Generation started",
      tone: "success",
      mark: "✓",
    });
  }
  if (attempt.candidate !== null) {
    entries.push({
      key: `${attempt.id}:png`,
      label: "PNG saved and checked",
      tone: "review",
      mark: "◆",
    });
  }
  const terminal = terminalEntry(attempt, slot);
  if (terminal !== undefined) {
    entries.push(terminal);
  }
  return entries;
}

export function slotExplanation(
  slot: Slot,
  job: GenerationJob,
  approved: ReadonlySet<string>
) {
  const others = job.slots.filter(
    (other) => other.id !== slot.id && slotCandidate(other) !== undefined
  );
  const name = slotName(slot);
  const candidate = slotCandidate(slot);
  if (candidate !== undefined && approved.has(candidate.resultId)) {
    return "This Candidate is approved. Its Source stays unchanged.";
  }
  switch (slot.status) {
    case "candidateAwaitingTurn": {
      return "The PNG is final. You can approve it while generation finishes.";
    }
    case "succeeded": {
      return "The PNG is verified and generation completed.";
    }
    case "candidateTurnIncomplete": {
      return "The verified PNG stays usable even though generation was interrupted. The Source is preserved.";
    }
    case "preparationFailed": {
      return "The original Source is saved, but Palette Lock did not finish. Open in Editor to apply the palette.";
    }
    case "running": {
      return slot.attempts.length > 1
        ? `One new AI request was sent for ${name}. Previous Attempts remain in the history.`
        : "Request sent. The PNG is checked as soon as it is saved.";
    }
    case "waiting": {
      return "Not sent yet. No AI request used so far.";
    }
    case "cancelled": {
      return "Cancelled before a PNG was saved.";
    }
    case "unknown": {
      return slot.retryEligible
        ? "No request was sent again automatically. If the earlier request finished, a retry may count twice."
        : "No request was sent again automatically.";
    }
    case "failed": {
      break;
    }
    default: {
      break;
    }
  }
  if (pngInvalid(slot)) {
    if (!slot.retryEligible && latestAttempt(slot)?.artifactInvalid === true) {
      return "This PNG is missing or unreadable. Reopen the project after restoring it.";
    }
    return "Terminal success is not slot success without a verified PNG.";
  }
  const kept =
    others.length === 0
      ? ""
      : `The other ${others.length === 1 ? "Candidate remains" : `${others.length} Candidates remain`} available. `;
  return `${kept}Retry affects ${name} only.`;
}
