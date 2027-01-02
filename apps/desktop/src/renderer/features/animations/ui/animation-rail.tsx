import { motionClipOptions, motionReplacement } from "@gameartcraft/contracts";
import type { GenerationJob, Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";
import type { MouseEventHandler } from "react";

import { canHaveViews } from "../../characters/ui/views/views-entry";
import { slotCandidate } from "../../jobs/ui/job-view-model";
import { jobStartedAt, useElapsed } from "./clip-clock";
import type { ClipStatus } from "./clip-frame-state";
import { clipDisplayName } from "./motion-presets";

export interface AnimationRailEntry {
  id: string;
  name: string;
  detail?: string;
  status: string;
  ready: boolean;
  /** The clip is still being made. */
  active?: boolean;
  /** When its running request was sent, to show the time since. */
  startedAt?: number;
  /** Colours a status that asks for something. */
  tone?: ClipStatus["tone"] | "review";
}

export function animationRailJobs(
  jobs: readonly GenerationJob[],
  revisionId: string | undefined
) {
  if (revisionId === undefined) {
    return [];
  }
  return jobs.filter(
    ({ request }) =>
      request.referenceRevisionId === revisionId &&
      request.motion !== undefined &&
      motionReplacement(request.motion) === undefined
  );
}

const isSetAside = (job: GenerationJob, setAside?: ReadonlySet<string>) =>
  setAside?.has(slotCandidate(job.slots[0])?.resultId ?? "") === true;

/** What a drawing job says on its card. */
function drawingWords(job: GenerationJob) {
  if (job.cancelRequested) {
    return { detail: "cancelling", status: "now" };
  }
  if (job.paused) {
    return { detail: "waiting", status: "not sent" };
  }
  return job.slots[0]?.status === "waiting"
    ? { detail: "waiting", status: "queued" }
    : { detail: "drawing", status: "now" };
}

export function animationJobEntry(
  job: GenerationJob,
  setAside?: ReadonlySet<string>
): AnimationRailEntry {
  const options = motionClipOptions(job.request.motion);
  // A sheet that arrived before its turn ended still shows as being drawn.
  const active = job.canCancel;
  const aside = isSetAside(job, setAside);
  const ready = !active && !aside && job.verifiedCount > 0;
  let status = ready ? "To approve" : "Job details";
  if (aside) {
    status = "Set aside";
  }
  let detail: string = options?.plays ?? "loop";
  if (active) {
    ({ detail, status } = drawingWords(job));
  }
  return {
    id: job.id,
    name: options?.name ?? clipDisplayName(job.request.prompt),
    detail: `${detail} · ${options?.frames ?? 8} frames`,
    status,
    tone: ready ? "review" : undefined,
    ready,
    active,
    startedAt: status === "now" ? jobStartedAt(job) : undefined,
  };
}

function EntryStatus({ status, startedAt }: AnimationRailEntry) {
  return useElapsed(startedAt) ?? status;
}

type LinkedSection = "portraits" | "equipment";

/** The pages of the character a clip is drawn from. */
export function characterPages(
  records: Project["generationRecords"] | undefined,
  revisionId: string | undefined,
  {
    openViews,
    openCharacter,
  }: {
    openViews?: (assetId: string) => void;
    openCharacter?: (assetId: string, section?: LinkedSection) => void;
  }
) {
  const source =
    revisionId === undefined
      ? undefined
      : records?.find(
          (entry) => entry.approvedRevision?.revisionId === revisionId
        );
  const assetId = source?.approvedRevision?.assetId;
  if (source === undefined || assetId === undefined) {
    return {};
  }
  return {
    openViews:
      openViews && canHaveViews(source)
        ? () => {
            openViews(assetId);
          }
        : undefined,
    openSection:
      openCharacter &&
      ((section: LinkedSection) => {
        openCharacter(assetId, section);
      }),
  };
}

interface CharacterPages {
  openOverview?: () => void;
  openViews?: () => void;
  openSection?: (section: LinkedSection) => void;
}

const linkedSections = [
  { id: "portraits", label: "Portraits" },
  { id: "equipment", label: "Equipment" },
] as const;

/** The character's sections, as on its card. */
function CharacterSections({
  count,
  openOverview,
  openViews,
  openSection,
}: CharacterPages & { count: number }) {
  return (
    <nav className="clip-rail-sections" aria-label="Character sections">
      <Button
        type="button"
        variant="ghost"
        disabled={openOverview === undefined}
        onClick={openOverview}
      >
        Overview
      </Button>
      {openViews && (
        <Button type="button" variant="ghost" onClick={openViews}>
          Views
        </Button>
      )}
      <span aria-current="page">
        Animations <small>{count}</small>
      </span>
      {openSection &&
        linkedSections.map(({ id, label }) => (
          <Button
            key={id}
            type="button"
            variant="ghost"
            onClick={() => {
              openSection(id);
            }}
          >
            {label}
          </Button>
        ))}
    </nav>
  );
}

export function AnimationRail({
  reference,
  entries,
  selectedId,
  open,
  newAnimation,
  disabled,
  character,
  onBack,
}: {
  reference?: { name: string; detail?: string; data?: string };
  entries: readonly AnimationRailEntry[];
  selectedId?: string;
  open: (id: string) => void;
  newAnimation?: MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  /** Clip review shows the character's sections and export around the list. */
  character?: CharacterPages;
  /** Goes back to the choice between the characters. */
  onBack?: () => void;
}) {
  return (
    <aside
      className="composer-motion-character"
      aria-label="Animation character"
    >
      {onBack && (
        <Button
          type="button"
          className="character-back"
          variant="ghost"
          size={null}
          disabled={disabled}
          onClick={onBack}
        >
          <ChevronLeftIcon aria-hidden="true" />
          <span>All characters</span>
        </Button>
      )}
      <div className="composer-motion-identity">
        {reference?.data !== undefined && <img alt="" src={reference.data} />}
        <div>
          <span>{character ? "Library › Character" : "Character"}</span>
          <strong title={reference?.name}>
            {reference?.name ?? "No character yet"}
          </strong>
          {reference?.detail !== undefined && <span>{reference.detail}</span>}
        </div>
      </div>
      {character && <CharacterSections count={entries.length} {...character} />}
      <section className="composer-motion-history" aria-label="Animations">
        <div className="composer-motion-history-heading">
          <h3>Animations</h3>
          {!character && <span>{entries.length}</span>}
        </div>
        {entries.map((entry) => (
          <Button
            key={entry.id}
            type="button"
            variant="ghost"
            className="composer-motion-history-clip"
            aria-current={selectedId === entry.id ? "true" : undefined}
            onClick={() => {
              open(entry.id);
            }}
          >
            <span className="composer-motion-history-thumbnail">
              {reference?.data !== undefined && (
                <img src={reference.data} alt="" />
              )}
            </span>
            <span className="composer-motion-history-details">
              <strong>{entry.name}</strong>
              {entry.detail !== undefined && <span>{entry.detail}</span>}
            </span>
            <span
              className="composer-motion-history-status"
              data-ready={entry.ready}
              data-active={entry.active}
              data-tone={entry.tone}
            >
              <EntryStatus {...entry} />
            </span>
          </Button>
        ))}
        {newAnimation && (
          <Button
            type="button"
            variant="ghost"
            className="composer-motion-new"
            disabled={disabled}
            onClick={newAnimation}
          >
            <span aria-hidden="true">+</span> New animation
          </Button>
        )}
      </section>
    </aside>
  );
}
