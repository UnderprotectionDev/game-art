import type { CodexDiagnosis, Project } from "@gameartcraft/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore } from "@tanstack/react-store";
import { useEffect } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { useOnline } from "../../ai-connection/ui/use-online";
import { sessionMessages } from "../../generation/ui/components/generation-capabilities";
import { GenerationStage } from "../../generation/ui/components/generation-stage";
import { GenerateForm } from "../../generation/ui/forms/generate-form";
import {
  allowsGeneration,
  generationAvailability,
} from "../../generation/ui/generation-availability";
import { jobListOptions, usageLimitOptions } from "./job-queries";
import type { JobOpenRequest } from "./job-view-model";
import { UsageLimitNotice } from "./usage-limit-notice";
import { JobsWorkspace } from "./workspace/jobs-workspace";
import type {
  JobsQueryUtils,
  RenderCandidateApproval,
  RenderCandidateTools,
  ReviewEditing,
  ReviewedRequests,
} from "./workspace/types";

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
  generationRecords = emptyGenerationRecords,
  projectName = "",
  view,
  openJob,
  openConnection,
  openComposer,
  reviewRequest,
  editLaunch,
  renderCandidateTools,
  renderCandidateApproval,
  editing,
}: {
  jobs: JobsQueryUtils;
  catalog?: Pick<CoreQueryUtils["library"], "list"> &
    Partial<Pick<CoreQueryUtils["library"], "record">>;
  styles: Pick<CoreQueryUtils["styles"], "getStyleProfile" | "listPalettes">;
  projectName?: string;
  projectId: string;
  diagnosis: CodexDiagnosis | undefined;
  codexEnabled?: boolean;
  view: "generate" | "jobs";
  openJob?: (jobId: string, mode?: JobOpenRequest["mode"]) => void;
  openConnection?: () => void;
  openComposer?: () => void;
  reviewRequest?: JobOpenRequest;
  editLaunch?: { revisionId: string; mode?: "reference" };
  generationRecords?: Project["generationRecords"];
  editing: ReviewEditing;
  renderCandidateTools?: RenderCandidateTools;
  renderCandidateApproval?: RenderCandidateApproval;
}) {
  const online = useOnline();
  const availability = generationAvailability(diagnosis, online, codexEnabled);
  const canGenerate = allowsGeneration(diagnosis, online, codexEnabled);
  const usage = useQuery(usageLimitOptions(jobs));
  const generationAllowed =
    canGenerate && usage.data?.state === "available" && !usage.isError;
  const listing = useQuery(jobListOptions(jobs, projectId));
  const jobList = listing.data ?? [];
  const reviewJob = openJob ?? ignoreOpenJob;
  const reviewed = useCreateStore<ReviewedRequests>({});
  const revisions = new Map(
    generationRecords.flatMap((entry) =>
      entry.approvedCandidateResultId !== undefined && entry.revisionResult
        ? [[entry.approvedCandidateResultId, entry.revisionResult] as const]
        : []
    )
  );
  const approved = new Set(
    generationRecords.flatMap((entry) =>
      entry.approvedCandidateResultId === undefined
        ? []
        : [entry.approvedCandidateResultId]
    )
  );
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
      {view === "generate" && (
        <UsageLimitNotice
          jobs={jobs}
          projectId={projectId}
          status={usage.data}
          canGenerate={canGenerate}
        />
      )}
      <div className="composer-surface" hidden={view === "jobs"}>
        <GenerateForm
          editLaunch={editLaunch}
          jobs={jobs}
          revisionRecord={catalog?.record}
          styles={styles}
          projectId={projectId}
          canGenerate={generationAllowed}
          generationRecords={generationRecords}
          availability={availability}
          listing={jobList}
          openJob={reviewJob}
          openConnection={openConnection}
          usageError={usage.isError}
          renderStage={(draft, accepted) => (
            <GenerationStage
              draft={draft}
              job={
                draft.mode === "edit"
                  ? accepted
                  : (jobList.find(
                      (item) => item.request.editRevisionId === undefined
                    ) ?? accepted)
              }
              listing={jobList}
              jobs={jobs}
              previewContext={{ editing, projectId, reviewed, revisions }}
              projectId={projectId}
              availability={availability}
              canGenerate={generationAllowed}
              openJob={reviewJob}
              openConnection={openConnection}
              listingError={listing.isError}
              generationRecords={generationRecords}
            />
          )}
        />
      </div>
      <div className="jobs-surface flex-col" hidden={view !== "jobs"}>
        {!canGenerate && (
          <output className="text-caption border-pixel-edge text-workbench-muted-text border-b px-4 py-2">
            {sessionMessages[availability]}
          </output>
        )}
        <JobsWorkspace
          active={view === "jobs"}
          ctx={{
            jobs,
            editing,
            projectId,
            canGenerate: generationAllowed,
            connected: canGenerate,
            paused:
              usage.data !== undefined && usage.data.state !== "available",
            approved,
            revisions,
            generationRecords,
            reviewed,
            renderCandidateTools,
            renderCandidateApproval,
          }}
          listing={listing.data}
          listingError={listing.isError}
          usage={usage.data}
          projectName={projectName}
          reviewRequest={reviewRequest}
          openComposer={openComposer}
        />
      </div>
    </div>
  );
}
