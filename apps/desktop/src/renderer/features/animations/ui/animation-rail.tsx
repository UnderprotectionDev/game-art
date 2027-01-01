import { motionClipOptions, motionReplacement } from "@gameartcraft/contracts";
import type { GenerationJob, Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { MouseEventHandler } from "react";

import { canHaveViews } from "../../characters/ui/views/views-entry";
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
  tone?: ClipStatus["tone"];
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

export function animationJobEntry(job: GenerationJob): AnimationRailEntry {
  const options = motionClipOptions(job.request.motion);
  // A sheet that arrived before its turn ended still shows as being drawn.
  const active = job.canCancel;
  const ready = !active && job.verifiedCount > 0;
  let status = ready ? "Candidate" : "Job details";
  let detail: string = options?.plays ?? "loop";
  if (active) {
    detail = "drawing";
    status = "now";
    if (job.cancelRequested) {
      detail = "cancelling";
    } else if (job.paused || job.slots[0]?.status === "waiting") {
      detail = "waiting";
      status = job.paused ? "not sent" : "queued";
    }
  }
  return {
    id: job.id,
    name: options?.name ?? clipDisplayName(job.request.prompt),
    detail: `${detail} · ${options?.frames ?? 8} frames`,
    status,
    ready,
    active,
    startedAt: status === "now" ? jobStartedAt(job) : undefined,
  };
}

function EntryStatus({ status, startedAt }: AnimationRailEntry) {
  return useElapsed(startedAt) ?? status;
}

export function viewsForReference(
  records: Project["generationRecords"] | undefined,
  revisionId: string | undefined,
  openViews?: (assetId: string) => void
) {
  const source =
    revisionId === undefined
      ? undefined
      : records?.find(
          (entry) => entry.approvedRevision?.revisionId === revisionId
        );
  const assetId = source?.approvedRevision?.assetId;
  return source && assetId !== undefined && openViews && canHaveViews(source)
    ? () => {
        openViews(assetId);
      }
    : undefined;
}

/** The character's sections. Only the ones this version delivers open. */
function CharacterSections({
  count,
  openOverview,
  openViews,
}: {
  count: number;
  openOverview?: () => void;
  openViews?: () => void;
}) {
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
      <Button type="button" variant="ghost" disabled>
        Portraits <small>later</small>
      </Button>
      <Button type="button" variant="ghost" disabled>
        Equipment <small>later</small>
      </Button>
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
}: {
  reference?: { name: string; detail?: string; data?: string };
  entries: readonly AnimationRailEntry[];
  selectedId?: string;
  open: (id: string) => void;
  newAnimation?: MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  /** Clip review shows the character's sections and export around the list. */
  character?: { openOverview?: () => void; openViews?: () => void };
}) {
  return (
    <aside
      className="composer-motion-character"
      aria-label="Animation character"
    >
      <div className="composer-motion-identity">
        {reference?.data !== undefined && <img alt="" src={reference.data} />}
        <div>
          <span>{character ? "Library › Character" : "Character"}</span>
          <strong>{reference?.name ?? "Choose a reference"}</strong>
          {reference?.detail !== undefined && <span>{reference.detail}</span>}
        </div>
      </div>
      {character && (
        <CharacterSections
          count={entries.length}
          openOverview={character.openOverview}
          openViews={character.openViews}
        />
      )}
      <section className="composer-motion-history" aria-label="Animations">
        <div className="composer-motion-history-heading">
          <h3>Animations</h3>
          <span>{character ? "64 × 64 px" : entries.length}</span>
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
      {character && (
        <div className="clip-rail-footer">
          <Button type="button" variant="secondary" size="compact" disabled>
            Export to Godot
          </Button>
          <p>
            Approve the clip and make its sheet. Then choose Continue to Godot….
          </p>
        </div>
      )}
    </aside>
  );
}
