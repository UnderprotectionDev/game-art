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
      /** The camera and equipment of the newest request. */
      plan: ViewPlan | null;
    };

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
  const jobs = (list.data ?? noJobs).filter(
    ({ request }) => request.view?.characterAssetId === assetId
  );
  // A picture that arrives or a job that ends changes what the core saved.
  const progress = jobs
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
  const { refetch } = views;
  useEffect(() => {
    if (active && progress !== "") {
      void refetch();
    }
  }, [active, progress, refetch]);

  const { data: character } = views;
  if (character !== undefined && list.data !== undefined) {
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
      plan: jobs[0]?.request.view?.plan ?? character.plan,
    };
  }
  if (views.isError || list.isError) {
    const code = viewErrorSchema.safeParse(
      views.error instanceof ORPCError ? views.error.code : undefined
    );
    if (code.data === "CHARACTER_UNSUPPORTED") {
      return { state: "unsupported", message: viewErrors[code.data].message };
    }
    const fallback = "Could not read the views of this character.";
    return {
      state: "error",
      message: code.success
        ? viewErrors[code.data].message
        : jobErrorMessage(list.error, fallback),
      retrying: views.isFetching || list.isFetching,
      retry: () => {
        if (views.isError) {
          void refetch();
        }
        if (list.isError) {
          void list.refetch();
        }
      },
    };
  }
  return { state: "loading" };
}
