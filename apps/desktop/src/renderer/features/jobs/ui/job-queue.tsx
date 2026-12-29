import type {
  CodexDiagnosis,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateStore } from "@tanstack/react-store";
import { useEffect, useState } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { sessionMessages } from "../../generation/ui/components/generation-capabilities";
import { GenerationStage } from "../../generation/ui/components/generation-stage";
import { GenerateForm } from "../../generation/ui/forms/generate-form";
import type { ChangeSetAside } from "../../library/ui/set-aside";
import {
  isTilesetJob,
  reviewDecisions,
} from "../../tilesets/ui/tileset-entries";
import { useGenerationGate } from "./generation-gate";
import type { JobOpenRequest } from "./job-view-model";
import { JournalNotice } from "./journal-notice";
import { UsageLimitNotice } from "./usage-limit-notice";
import { JobsWorkspace } from "./workspace/jobs-workspace";
import type { ListingState } from "./workspace/jobs-workspace";
import type {
  JobsContext,
  JobsQueryUtils,
  RenderCandidateApproval,
  RenderCandidateTools,
  ReviewEditing,
  ReviewedRequests,
} from "./workspace/types";

const nothingSetAside: ReadonlySet<string> = new Set();
const emptyGenerationRecords: Project["generationRecords"] = [];

function ignoreOpenJob(_jobId: string): void {
  // Review is unavailable without a handler.
}

export function JobQueue({
  jobs,
  catalog,
  styles,
  projectId,
  diagnosis,
  codexEnabled,
  codexChecking,
  generationRecords = emptyGenerationRecords,
  projectName = "",
  view,
  openJob,
  openConnection,
  openComposer,
  openMotionComposer,
  openReference,
  reviewRequest,
  editLaunch,
  references,
  referenceLaunch,
  renderCandidateTools,
  renderCandidateApproval,
  editing,
  setAside = nothingSetAside,
  changeSetAside,
  clips,
  openClip,
  openClipSheet,
  compareClips,
  tilesets,
  referenceReview,
}: Pick<
  JobsContext,
  | "referenceReview"
  | "tilesets"
  | "clips"
  | "openClip"
  | "openClipSheet"
  | "compareClips"
> & {
  jobs: JobsQueryUtils;
  catalog?: Pick<CoreQueryUtils["library"], "list"> &
    Partial<Pick<CoreQueryUtils["library"], "record" | "preview">>;
  styles: Pick<CoreQueryUtils["styles"], "getStyleProfile" | "listPalettes">;
  projectName?: string;
  projectId: string;
  diagnosis: CodexDiagnosis | undefined;
  codexEnabled?: boolean;
  codexChecking?: boolean;
  view: "generate" | "jobs";
  openJob?: (
    jobId: string,
    mode?: JobOpenRequest["mode"],
    slotId?: string
  ) => void;
  openConnection?: () => void;
  openComposer?: () => void;
  openMotionComposer?: (revisionId: string) => void;
  openReference?: (revisionId: string) => void;
  reviewRequest?: JobOpenRequest;
  editLaunch?: { revisionId: string; mode?: "reference" | "motion" };
  references?: Pick<CoreQueryUtils["references"], "listSets">;
  referenceLaunch?: { referenceSetId: string };
  generationRecords?: Project["generationRecords"];
  editing: ReviewEditing;
  setAside?: ReadonlySet<string>;
  changeSetAside?: ChangeSetAside;
  renderCandidateTools?: RenderCandidateTools;
  renderCandidateApproval?: RenderCandidateApproval;
}) {
  const [reuse, setReuse] = useState<{ job: GenerationJob }>();
  const { journal, availability, canGenerate, generationAllowed } =
    useGenerationGate({
      jobs,
      projectId,
      diagnosis,
      codexEnabled,
      codexChecking,
    });
  const { listing, usage, usageError } = journal;
  let listingState: ListingState = "loading";
  if (listing.isError && !journal.unavailable) {
    listingState = "failed";
  } else if (listing.data !== undefined) {
    listingState = "ready";
  } else if (journal.unavailable) {
    listingState = "off";
  }
  const jobList = listing.data ?? [];
  // Tilesets have their own tab, so Generate never shows them.
  const images = jobList.filter((job) => !isTilesetJob(job));
  const reviewJob = openJob ?? ignoreOpenJob;
  const reviewed = useCreateStore<ReviewedRequests>({});
  const revisions = new Map(
    generationRecords.flatMap((entry) =>
      entry.approvedCandidateResultId !== undefined && entry.revisionResult
        ? [[entry.approvedCandidateResultId, entry.revisionResult] as const]
        : []
    )
  );
  const decisions = reviewDecisions(jobList, generationRecords, setAside);
  const queries = useQueryClient();
  // The journal signals a refresh when a result is published. Gallery content
  // still comes from portable records, even when this journal has no jobs.
  const published = listing.data
    ?.flatMap((job) =>
      job.slots.flatMap((slot) =>
        slot.attempts.flatMap((attempt) =>
          attempt.candidate ? [attempt.candidate.resultId] : []
        )
      )
    )
    .toSorted()
    .join(",");
  useEffect(() => {
    if (catalog && published !== undefined && published !== "") {
      void queries.invalidateQueries({
        queryKey: catalog.list.queryKey({ input: { projectId } }),
      });
    }
  }, [catalog, projectId, published, queries]);
  return (
    <div className="composer-workspace" data-view={view}>
      <JournalNotice
        jobs={jobs}
        projectId={projectId}
        status={journal.status}
      />
      {view === "generate" && (
        <UsageLimitNotice
          jobs={jobs}
          projectId={projectId}
          status={usage}
          canGenerate={canGenerate}
        />
      )}
      <div className="composer-surface" hidden={view === "jobs"}>
        <GenerateForm
          shown={view !== "jobs"}
          editLaunch={editLaunch}
          references={references}
          referenceLimit={diagnosis?.referenceLimit}
          referenceLaunch={referenceLaunch}
          catalog={catalog}
          reuse={reuse}
          jobs={jobs}
          revisionRecord={catalog?.record}
          styles={styles}
          projectId={projectId}
          canGenerate={generationAllowed}
          generationRecords={generationRecords}
          availability={availability}
          listing={images}
          setAside={setAside}
          openJob={reviewJob}
          openConnection={openConnection}
          openReference={openReference}
          usageError={usageError}
          journalUnavailable={journal.unavailable}
          renderStage={(draft, accepted) => (
            <GenerationStage
              draft={draft}
              job={
                draft.mode === "edit" || draft.mode === "motion"
                  ? accepted
                  : (images.find(
                      (item) =>
                        item.request.editRevisionId === undefined &&
                        item.request.motion === undefined
                    ) ?? accepted)
              }
              listing={images}
              jobs={jobs}
              previewContext={{ editing, projectId, reviewed, revisions }}
              projectId={projectId}
              availability={availability}
              canGenerate={generationAllowed}
              openJob={reviewJob}
              openConnection={openConnection}
              listingError={listingState === "failed"}
              generationRecords={generationRecords}
              setAside={setAside}
            />
          )}
        />
      </div>
      <div className="jobs-surface flex-col" hidden={view !== "jobs"}>
        {!canGenerate && availability !== "checking" && (
          <output className="text-caption border-pixel-edge text-workbench-muted-text border-b px-4 py-2">
            {sessionMessages[availability]}
          </output>
        )}
        <JobsWorkspace
          active={view === "jobs"}
          ctx={{
            jobs,
            referenceReview,
            tilesets,
            editing,
            projectId,
            canGenerate: generationAllowed,
            connected: canGenerate && !journal.unavailable,
            paused: usage !== undefined && usage.state !== "available",
            approved: decisions.approved,
            setAside: decisions.setAside,
            changeSetAside,
            revisions,
            generationRecords,
            reviewed,
            reuseRequest:
              openComposer &&
              ((job) => {
                setReuse({ job });
                openComposer();
              }),
            renderCandidateTools,
            renderCandidateApproval,
            clips,
            openClip,
            openClipSheet,
            compareClips,
          }}
          listing={listing.data}
          listingState={listingState}
          usage={usage}
          projectName={projectName}
          reviewRequest={reviewRequest}
          openTileset={(jobId, slotId) => {
            reviewJob(jobId, "review", slotId);
          }}
          openComposer={openComposer}
          openMotionComposer={openMotionComposer}
          openReference={openReference}
        />
      </div>
    </div>
  );
}
