import type { GenerationJob, Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { jobTitle, slotCandidate } from "../../../jobs/ui/job-view-model";
import type { JobOpenRequest } from "../../../jobs/ui/job-view-model";
import type { generationAvailability } from "../generation-availability";

type Availability = ReturnType<typeof generationAvailability>;

/** Why the AI cannot draw now. A running check is not a problem yet. */
const connectionTitles: Partial<Record<Availability, string>> = {
  disabled: "Codex is off",
  offline: "You are offline",
  notVerified: "Codex is not connected",
  unavailable: "Image generation is not available",
};

export function motionBlocked(availability: Availability) {
  return connectionTitles[availability] !== undefined;
}

export function hasApprovedRevision(records: Project["generationRecords"]) {
  return records.some(({ approvedRevision }) => approvedRevision !== undefined);
}

/** The newest generated image that still waits for approval. */
export function waitingDraft(
  listing: readonly GenerationJob[],
  records: Project["generationRecords"],
  setAside: ReadonlySet<string>
) {
  const approved = new Set(
    records.map(({ approvedCandidateResultId }) => approvedCandidateResultId)
  );
  for (const job of listing) {
    const candidate =
      job.request.motion === undefined
        ? job.slots
            .map(slotCandidate)
            .find(
              (entry) =>
                entry !== undefined &&
                !approved.has(entry.resultId) &&
                !setAside.has(entry.resultId)
            )
        : undefined;
    if (candidate) {
      return { job, candidate };
    }
  }
  return null;
}

function Banner({
  tone,
  title,
  body,
  action,
}: {
  tone: "warning" | "danger";
  title: string;
  body: string;
  action?: { label: string; run: () => void };
}) {
  return (
    <div className="composer-motion-banner" data-tone={tone}>
      <span aria-hidden="true">!</span>
      <div>
        <strong>{title}</strong>
        <p>{body}</p>
      </div>
      {action && (
        <Button
          type="button"
          size="compact"
          variant="secondary"
          onClick={() => {
            action.run();
          }}
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}

/** What stops a new clip, above the motions so they stay usable. */
export function MotionBanners({
  availability,
  records,
  listing,
  setAside,
  openConnection,
  openJob,
}: {
  availability: Availability;
  records: Project["generationRecords"];
  listing: readonly GenerationJob[];
  setAside: ReadonlySet<string>;
  openConnection?: () => void;
  openJob: (jobId: string, mode?: JobOpenRequest["mode"]) => void;
}) {
  const connectionTitle = connectionTitles[availability];
  const unapproved = !hasApprovedRevision(records);
  if (connectionTitle === undefined && !unapproved) {
    return null;
  }
  const draft = unapproved ? waitingDraft(listing, records, setAside) : null;
  const name = draft ? jobTitle(draft.job) : undefined;
  return (
    <section
      className="composer-section composer-motion-banners"
      aria-label="Before you generate"
    >
      {connectionTitle !== undefined && (
        <Banner
          tone="danger"
          title={connectionTitle}
          body="Drawing frames needs the AI. Your motion, description and settings stay here until you reconnect."
          action={
            openConnection && {
              label: "Open AI connection",
              run: openConnection,
            }
          }
        />
      )}
      {unapproved && (
        <Banner
          tone="warning"
          title={`${name ?? "This project"} has no approved image yet`}
          body="Every frame is drawn from an approved image, so the character looks the same in each one. You can still pick a motion now."
          action={
            draft === null
              ? undefined
              : {
                  label: `Review ${name} draft`,
                  run: () => {
                    openJob(draft.job.id, "review");
                  },
                }
          }
        />
      )}
    </section>
  );
}
