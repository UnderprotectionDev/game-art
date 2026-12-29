import type {
  ActionClips,
  ClipOptions,
  Facing,
  GenerationJob,
  OpenedClip,
} from "@gameartcraft/contracts";
import {
  clipDirectionErrors,
  motionClipOptions,
  REFERENCE_LIMIT,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { clipQuery } from "../../../animations/ui/clip-editor/use-clip-document";
import { motionPresets } from "../../../animations/ui/motion-presets";
import { jobListOptions } from "../../../jobs/ui/job-queries";
import type { ViewTile } from "../views/view-tiles";
import { facingRing, straightFacings } from "../views/view-words";
import type { DirectionCount } from "../views/view-words";
import { jobsProgress, useCharacterViews } from "../views/views-data";
import type { ViewsCore, ViewsState } from "../views/views-data";
import { clipTarget, clipTile } from "./clip-tiles";
import type { ClipTiles } from "./clip-tiles";

/** The parts of the core the direction clips read. */
export type ClipsCore = Omit<ViewsCore, "characters"> & {
  characters: ViewsCore["characters"] &
    Pick<CoreQueryUtils["characters"], "clips">;
  clips: CoreQueryUtils["clips"];
};
export interface ClipsPlace {
  core: ClipsCore;
  projectId: string;
}

export type ClipSettings = Pick<ClipOptions, "preset" | "frames" | "plays">;

export interface DirectedAction {
  name: string;
  /** How the next clip is asked for. */
  settings: ClipSettings;
  tiles: ClipTiles;
}

/** How a new clip of an action starts, unless an older one says otherwise. */
export function presetSettings(name: string): ClipSettings {
  const preset = motionPresets.find(({ label }) => label === name);
  return {
    preset: name === "Walk" ? "walk" : "custom",
    frames: preset?.frames ?? 4,
    plays: preset?.plays ?? "loop",
  };
}

const jobClip = (job: GenerationJob) => motionClipOptions(job.request.motion);

/** Every action with a clip or a job, the walk first. */
function directedActions(
  saved: readonly ActionClips[],
  jobs: readonly GenerationJob[],
  reading: boolean
): DirectedAction[] {
  const names = new Set([
    ...saved.map(({ action }) => action),
    ...jobs.flatMap((job) => jobClip(job)?.name ?? []),
  ]);
  return [...names]
    .toSorted(
      (a, b) =>
        Number(b === "Walk") - Number(a === "Walk") || a.localeCompare(b)
    )
    .map((name) => {
      const action = saved.find((item) => item.action === name);
      const own = jobs.filter((job) => jobClip(job)?.name === name);
      const newest = own.map(jobClip).at(0);
      return {
        name,
        settings: action?.request ?? newest ?? presetSettings(name),
        tiles: new Map(
          facingRing.map((facing) => [
            facing,
            clipTile(
              action?.clips ?? [],
              own.filter((job) => jobClip(job)?.view?.facing === facing),
              facing,
              reading
            ),
          ])
        ),
      };
    });
}

function clipDirectionMessage(error: unknown, fallback: string) {
  const known = Object.entries(clipDirectionErrors).find(
    ([code]) => error instanceof ORPCError && error.code === code
  );
  return known?.[1].message ?? fallback;
}

type ReadyViews = Extract<ViewsState, { state: "ready" }>;
export type ClipsState =
  | Exclude<ViewsState, ReadyViews>
  | (Pick<ReadyViews, "state" | "character" | "jobsProblem" | "jobIds"> & {
      viewTiles: ReadonlyMap<Facing, ViewTile>;
      actions: readonly DirectedAction[];
      /** The project's clip Assets that can't be read. */
      damaged: number;
      startingCount: DirectionCount;
    });

const noJobs: readonly GenerationJob[] = [];

/** One character's clips by action and facing, with the jobs that are drawing
 * more of them and the views they are drawn from. */
export function useCharacterClips(
  { core, projectId }: ClipsPlace,
  assetId: string,
  active: boolean
): ClipsState {
  const views = useCharacterViews({ core, projectId }, assetId, active);
  const clips = useQuery(
    core.characters.clips.queryOptions({
      input: { projectId, assetId },
      networkMode: "always",
      retry: false,
      enabled: active,
    })
  );
  const list = useQuery(jobListOptions(core.jobs, projectId));
  const jobs = (list.isError ? noJobs : (list.data ?? noJobs)).filter(
    (job) => jobClip(job)?.view?.characterAssetId === assetId
  );
  const progress = jobsProgress(jobs);
  const { refetch } = clips;
  useEffect(() => {
    if (active && progress !== "") {
      void refetch();
    }
  }, [active, progress, refetch]);

  if (clips.isError) {
    const message = clipDirectionMessage(
      clips.error,
      "Could not read the clips of this character."
    );
    return clips.error instanceof ORPCError &&
      clips.error.code === "CHARACTER_UNSUPPORTED"
      ? { state: "unsupported", message }
      : {
          state: "error",
          message,
          retrying: clips.isFetching,
          retry: () => {
            void refetch();
          },
        };
  }
  if (views.state !== "ready") {
    return views;
  }
  if (clips.data === undefined) {
    return { state: "loading" };
  }
  const actions = directedActions(clips.data.actions, jobs, clips.isFetching);
  const diagonal = actions.some(({ tiles }) =>
    [...tiles.values()].some(
      ({ facing, state }) =>
        state !== "missing" && !straightFacings.includes(facing)
    )
  );
  const { character, tiles: viewTiles, jobsProblem } = views;
  return {
    state: "ready",
    character,
    viewTiles,
    actions,
    damaged: clips.data.damaged,
    startingCount: diagonal ? 8 : views.startingCount,
    jobIds: list.isError
      ? undefined
      : new Set([
          ...jobs.map(({ id }) => id),
          // Jobs also reviews a saved clip whose job is not there any more.
          ...clips.data.actions.flatMap((action) =>
            action.clips.flatMap(({ pending }) => pending?.jobId ?? [])
          ),
        ]),
    jobsProblem,
  };
}

/** Whether a request can send the step beside the view. */
export const sendsStep = (referenceLimit: number | undefined) =>
  Math.min(REFERENCE_LIMIT, referenceLimit ?? REFERENCE_LIMIT) > 1;

export type ClipReading =
  | { state: "none" }
  | { state: "loading" }
  | { state: "failed" }
  | { state: "open"; opened: OpenedClip };

/** The clips of every tile. An approved clip plays its active Revision, one in
 * review what an approval would save. */
export function useTileClips(
  { core, projectId }: ClipsPlace,
  tiles: ClipTiles
): ReadonlyMap<Facing, ClipReading> {
  const wanted = [...tiles.values()].flatMap((tile) => {
    const target = clipTarget(tile);
    return target ? [{ tile, target }] : [];
  });
  const results = useQueries({
    queries: wanted.map(({ target }) =>
      clipQuery(core.clips, projectId, target)
    ),
  });
  const outdated = wanted.map(
    ({ tile, target }, index) =>
      target.kind === "asset" &&
      results[index]?.data !== undefined &&
      results[index].data.document.base.revision?.revisionId !==
        tile.approved?.revision.revisionId
  );
  // An approval elsewhere made a new Revision of a clip that is open here.
  const changes = wanted
    .filter((_, index) => outdated[index])
    .map(({ tile }) => tile.approved?.revision.revisionId)
    .join(",");
  const readAgain = useEffectEvent(() => {
    for (const [index, result] of results.entries()) {
      if (outdated[index]) {
        void result.refetch();
      }
    }
  });
  useEffect(() => {
    if (changes !== "") {
      readAgain();
    }
  }, [changes]);
  const readings = new Map<Facing, ClipReading>(
    [...tiles.keys()].map((facing) => [facing, { state: "none" }])
  );
  for (const [index, { tile }] of wanted.entries()) {
    const result = results[index];
    let reading: ClipReading = { state: "loading" };
    if (result?.data !== undefined) {
      reading = { state: "open", opened: result.data };
    } else if (result?.isError) {
      reading = { state: "failed" };
    }
    readings.set(tile.facing, reading);
  }
  return readings;
}

/** The frames a clip shows here. */
export const shownTrack = ({ document: { target, base, edit } }: OpenedClip) =>
  target.kind === "asset" ? base : edit;
