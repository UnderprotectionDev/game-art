import type {
  CharacterViews,
  Facing,
  GenerationJob,
  ViewPlan,
} from "@gameartcraft/contracts";
import { viewErrorSchema, viewErrors } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { jobErrorMessage, jobListOptions } from "../../../jobs/ui/job-queries";
import { startingCount, viewTile } from "./view-tiles";
import type { ViewTile } from "./view-tiles";
import { facingRing } from "./view-words";
import type { DirectionCount } from "./view-words";

/** The parts of the core the Views read. */
export interface ViewsCore {
  characters: Pick<CoreQueryUtils["characters"], "views" | "viewPreview">;
  assets: Pick<CoreQueryUtils["assets"], "approvedRevisionPreview">;
  jobs: Pick<CoreQueryUtils["jobs"], "list" | "preview">;
}

export interface ViewsPlace {
  core: ViewsCore;
  projectId: string;
}

const noJobs: readonly GenerationJob[] = [];

export type ViewsState =
  | { state: "loading" }
  | { state: "unsupported"; message: string }
  | { state: "error"; message: string; retrying: boolean; retry: () => void }
  | {
      state: "ready";
      character: CharacterViews;
      tiles: ReadonlyMap<Facing, ViewTile>;
      startingCount: DirectionCount;
      /** The camera and equipment of the approved views, or of the newest
       * request before the first approval. */
      plan: ViewPlan | null;
      /** Jobs known on this computer; only their pictures can be reviewed. Left
       * out while the jobs can't be read. */
      jobIds?: ReadonlySet<string>;
      /** Why views on their way can't be shown. */
      jobsProblem?: { message: string; retrying: boolean; retry: () => void };
    };

/** Changes when a picture arrives or a job ends, which changes what the core
 * saved. */
export const jobsProgress = (jobs: readonly GenerationJob[]) =>
  jobs
    .map(({ id, canCancel, slots }) =>
      [
        id,
        canCancel,
        ...slots.flatMap(({ attempts }) =>
          attempts.map(({ candidate }) => candidate?.resultId ?? "")
        ),
      ].join(",")
    )
    .join(";");

/** One character's views with the jobs that are drawing more of them. An
 * inactive reader shows what another one read and asks for nothing. */
export function useCharacterViews(
  { core, projectId }: ViewsPlace,
  assetId: string,
  active: boolean
): ViewsState {
  const views = useQuery(
    core.characters.views.queryOptions({
      input: { projectId, assetId },
      networkMode: "always",
      retry: false,
      enabled: active,
    })
  );
  const list = useQuery(jobListOptions(core.jobs, projectId));
  // A list that failed is not trusted, even when an older one is at hand.
  const jobs = (list.isError ? noJobs : (list.data ?? noJobs)).filter(
    ({ request }) => request.view?.characterAssetId === assetId
  );
  const progress = jobsProgress(jobs);
  const { refetch } = views;
  useEffect(() => {
    if (active && progress !== "") {
      void refetch();
    }
  }, [active, progress, refetch]);

  if (views.isError) {
    const code = viewErrorSchema.safeParse(
      views.error instanceof ORPCError ? views.error.code : undefined
    );
    if (code.data === "CHARACTER_UNSUPPORTED") {
      return { state: "unsupported", message: viewErrors[code.data].message };
    }
    return {
      state: "error",
      message: code.success
        ? viewErrors[code.data].message
        : "Could not read the views of this character.",
      retrying: views.isFetching,
      retry: () => {
        void refetch();
      },
    };
  }
  const { data: character } = views;
  if (character !== undefined && (list.data !== undefined || list.isError)) {
    const approved = character.views.some(({ state }) => state === "approved");
    return {
      state: "ready",
      character,
      tiles: new Map(
        facingRing.map((facing) => [
          facing,
          viewTile(character, jobs, facing, views.isFetching),
        ])
      ),
      startingCount: startingCount(character, jobs),
      plan: approved
        ? character.plan
        : (jobs[0]?.request.view?.plan ?? character.plan),
      jobIds: list.isError ? undefined : new Set(jobs.map(({ id }) => id)),
      ...(list.isError && {
        jobsProblem: {
          message: jobErrorMessage(list.error, "Could not read the jobs."),
          retrying: list.isFetching,
          retry: () => {
            void list.refetch();
          },
        },
      }),
    };
  }
  return { state: "loading" };
}
