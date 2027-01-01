import type {
  CodexDiagnosis,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore } from "@tanstack/react-store";
import { useEffect, useState } from "react";
import type { ComponentProps, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { clipListQuery } from "../../animations/ui/clip-editor/use-clip-document";
import { ClipRequest } from "../../characters/ui/clips/clip-request";
import type { ViewLaunch } from "../../characters/ui/views/view-launch";
import { ViewRequest } from "../../characters/ui/views/view-request";
import { isViewJob } from "../../characters/ui/views/view-review-model";
import { sessionMessages } from "../../generation/ui/components/generation-capabilities";
import { GenerationStage } from "../../generation/ui/components/generation-stage";
import { GenerationTypes } from "../../generation/ui/components/generation-types";
import type { GenerationType } from "../../generation/ui/components/generation-types";
import { GenerateForm } from "../../generation/ui/forms/generate-form";
import type { ChangeSetAside } from "../../library/ui/set-aside";
import {
  isTilesetJob,
  reviewDecisions,
} from "../../tilesets/ui/tileset-entries";
import { useGenerationGate } from "./generation-gate";
import type { GenerationGate } from "./generation-gate";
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

function listingStateOf({
  listing,
  unavailable,
}: GenerationGate["journal"]): ListingState {
  if (listing.isError && !unavailable) {
    return "failed";
  }
  if (listing.data !== undefined) {
    return "ready";
  }
  return unavailable ? "off" : "loading";
}

interface DirectionLaunches {
  /** Makes Generate ask for views of this character. */
  viewLaunch?: ViewLaunch;
  closeViewLaunch?: () => void;
  /** A request that was sent leaves Generate with the user. */
  onLaunchSent?: () => void;
  /** Makes Generate ask for clips by direction, while no view is asked for. */
  clipRequest?: Pick<
    ComponentProps<typeof ClipRequest>,
    "launch" | "core" | "openAnimations" | "close"
  >;
}

/** Each launch opens its own form, also when it asks for the same directions. */
function useLaunchId({ viewLaunch, clipRequest }: DirectionLaunches) {
  const launch = viewLaunch ?? clipRequest?.launch;
  const [opened, setOpened] = useState({ launch, id: 0 });
  if (opened.launch !== launch) {
    setOpened({ launch, id: opened.id + 1 });
  }
  return launch && opened.id;
}

/** A new picture, or one that was put away or brought back, changes the views
 * and the clips by direction. */
function useViewsRefresh(
  characters: JobsContext["characters"],
  published: string | undefined,
  setAside: ReadonlySet<string>,
  records: Project["generationRecords"]
) {
  const queries = useQueryClient();
  useEffect(() => {
    if (
      characters &&
      (published !== undefined || setAside.size > 0 || records.length > 0)
    ) {
      // Their set also follows the character's own Revision and palette.
      void queries.invalidateQueries({ queryKey: characters.views.key() });
      void queries.invalidateQueries({
        queryKey: characters.viewPreview.key(),
      });
      void queries.invalidateQueries({ queryKey: characters.clips.key() });
    }
  }, [characters, published, queries, records, setAside]);
}

const useApprovedClips = (clips: JobsContext["clips"], projectId: string) =>
  useQuery(
    clips
      ? clipListQuery(clips, projectId)
      : { queryKey: ["job-queue", "no-clips"], queryFn: skipToken }
  ).data?.clips;

/** Takes the place of the form while directions are asked for. */
function DirectionRequest({
  hidden,
  chooseFormat,
  viewLaunch,
  closeViewLaunch,
  onLaunchSent,
  clipRequest,
  referenceLimit,
  characters,
  jobs,
  styles,
  ...request
}: DirectionLaunches &
  Omit<ComponentProps<typeof ViewRequest>, "launch" | "close"> &
  Pick<ComponentProps<typeof ClipRequest>, "referenceLimit"> & {
    hidden: boolean;
    chooseFormat?: (type: GenerationType) => void;
  }) {
  return (
    <div className="composer-surface" hidden={hidden}>
      {chooseFormat && <GenerationTypes onType={chooseFormat} />}
      {viewLaunch ? (
        <ViewRequest
          {...request}
          characters={characters}
          jobs={jobs}
          styles={styles}
          launch={viewLaunch}
          close={closeViewLaunch}
          onSent={onLaunchSent}
        />
      ) : (
        clipRequest && (
          <ClipRequest
            {...request}
            {...clipRequest}
            onSent={onLaunchSent}
            referenceLimit={referenceLimit}
          />
        )
      )}
    </div>
  );
}

function GeneratePane({
  view,
  direction,
  otherFormat,
  chooseFormat,
  alternate,
  gate,
  children,
}: {
  view: "generate" | "jobs";
  direction: boolean;
  /** The form that covers the image and animation one. */
  otherFormat?: "kit" | "effect";
  chooseFormat?: (type: GenerationType) => void;
  alternate?: (gate: GenerationGate) => ReactNode;
  gate: GenerationGate;
  children: ReactNode;
}) {
  return (
    <>
      <div
        className="composer-surface"
        hidden={view === "jobs" || direction || otherFormat !== undefined}
      >
        {children}
      </div>
      {otherFormat && (
        <div className="composer-surface" hidden={view !== "generate"}>
          <GenerationTypes
            type={otherFormat}
            onType={(type) => {
              chooseFormat?.(type);
            }}
          />
          {alternate?.(gate)}
        </div>
      )}
    </>
  );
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
  drawEffectAgain,
  openMotionComposer,
  openReference,
  reviewRequest,
  editLaunch,
  references,
  referenceLaunch,
  textLaunch,
  renderCandidateTools,
  renderCandidateApproval,
  editing,
  setAside = nothingSetAside,
  changeSetAside,
  clips,
  vfx,
  openClip,
  approveClip,
  openClipSheet,
  openClipGodot,
  compareClips,
  tilesets,
  referenceReview,
  characters,
  viewLaunch,
  closeViewLaunch,
  onLaunchSent,
  clipRequest,
  openViews,
  openCharacter,
  openKit,
  generateKitPiece,
  renderKitComposer,
  otherFormat,
  formatLaunch,
  chooseFormat,
}: Pick<
  JobsContext,
  | "characters"
  | "openViews"
  | "openCharacter"
  | "openKit"
  | "generateKitPiece"
  | "referenceReview"
  | "tilesets"
  | "clips"
  | "vfx"
  | "openClip"
  | "approveClip"
  | "openClipSheet"
  | "openClipGodot"
  | "compareClips"
> &
  DirectionLaunches & {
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
    /** Opens the effect form filled with an earlier job's request. */
    drawEffectAgain?: (job: GenerationJob) => void;
    openMotionComposer?: (revisionId: string) => void;
    openReference?: (revisionId: string) => void;
    reviewRequest?: JobOpenRequest;
    editLaunch?: { revisionId: string; mode?: "reference" | "motion" };
    references?: Pick<CoreQueryUtils["references"], "listSets">;
    referenceLaunch?: { referenceSetId: string };
    textLaunch?: object;
    generationRecords?: Project["generationRecords"];
    editing: ReviewEditing;
    setAside?: ReadonlySet<string>;
    changeSetAside?: ChangeSetAside;
    renderCandidateTools?: RenderCandidateTools;
    renderCandidateApproval?: RenderCandidateApproval;
    /** The form that covers the image and animation one. */
    otherFormat?: "kit" | "effect";
    renderKitComposer?: (gate: GenerationGate) => ReactNode;
    formatLaunch?: { type: "single" | "animation" };
    chooseFormat?: (type: GenerationType) => void;
  }) {
  const [reuse, setReuse] = useState<{
    job: GenerationJob;
    reasons?: readonly string[];
  }>();
  const launchId = useLaunchId({ viewLaunch, clipRequest });
  const gate = useGenerationGate({
    openConnection,
    jobs,
    projectId,
    diagnosis,
    codexEnabled,
    codexChecking,
  });
  const { journal, availability, canGenerate, generationAllowed } = gate;
  const { listing, usage, usageError } = journal;
  const listingState = listingStateOf(journal);
  const jobList = listing.data ?? [];
  // Tilesets, direction views, UI kits and effects have their own forms.
  const images = jobList.filter(
    (job) =>
      !isTilesetJob(job) &&
      !isViewJob(job) &&
      !job.request.uiKit &&
      !job.request.vfx
  );
  const reviewJob = openJob ?? ignoreOpenJob;
  const reviewed = useCreateStore<ReviewedRequests>({});
  const revisions = new Map(
    generationRecords.flatMap((entry) =>
      entry.approvedCandidateResultId !== undefined && entry.revisionResult
        ? [[entry.approvedCandidateResultId, entry.revisionResult] as const]
        : []
    )
  );
  const decisions = reviewDecisions(
    jobList,
    generationRecords,
    setAside,
    useApprovedClips(clips, projectId)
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
  useViewsRefresh(characters, published, setAside, generationRecords);
  const requestsDirections = characters !== undefined && launchId !== undefined;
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
          listing={listing.data}
          canGenerate={canGenerate}
        />
      )}
      {requestsDirections && (
        <DirectionRequest
          key={launchId}
          hidden={view === "jobs"}
          chooseFormat={chooseFormat}
          viewLaunch={viewLaunch}
          closeViewLaunch={closeViewLaunch}
          onLaunchSent={onLaunchSent}
          clipRequest={clipRequest}
          referenceLimit={diagnosis?.referenceLimit}
          characters={characters}
          jobs={jobs}
          styles={styles}
          projectId={projectId}
          gate={gate}
          listing={jobList}
          openJob={reviewJob}
          openConnection={openConnection}
          openViews={openViews}
        />
      )}
      <GeneratePane
        view={view}
        direction={requestsDirections}
        otherFormat={otherFormat}
        chooseFormat={chooseFormat}
        alternate={renderKitComposer}
        gate={gate}
      >
        <GenerateForm
          formatLaunch={formatLaunch}
          chooseFormat={chooseFormat}
          shown={view !== "jobs"}
          editLaunch={editLaunch}
          references={references}
          referenceLimit={diagnosis?.referenceLimit}
          referenceLaunch={referenceLaunch}
          textLaunch={textLaunch}
          catalog={catalog}
          reuse={reuse}
          clips={clips}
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
          openViews={openViews}
          openCharacter={openCharacter}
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
      </GeneratePane>
      <div className="jobs-surface flex-col" hidden={view !== "jobs"}>
        {!canGenerate && availability !== "checking" && (
          <output className="text-caption border-pixel-edge text-workbench-muted-text border-b px-4 py-2">
            {sessionMessages[availability]}
          </output>
        )}
        <JobsWorkspace
          ctx={{
            active: view === "jobs",
            jobs,
            referenceReview,
            tilesets,
            characters,
            openViews,
            openCharacter,
            openKit,
            generateKitPiece,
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
              ((job, reasons) => {
                if (job.request.vfx && drawEffectAgain) {
                  drawEffectAgain(job);
                  return;
                }
                setReuse({ job, reasons });
                openComposer();
              }),
            renderCandidateTools,
            renderCandidateApproval,
            clips,
            vfx,
            openClip,
            approveClip,
            openClipSheet,
            openClipGodot,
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
