import type {
  Candidate,
  GenerationJob,
  TilesetStep,
} from "@gameartcraft/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";
import { tilesetErrorMessage } from "./tileset-data";
import type { SeenRef } from "./tileset-data";

type StepOrpc = Pick<
  CoreQueryUtils,
  "tilesets" | "jobs" | "library" | "projects"
>;

interface Step {
  /** The button that started it. */
  action: string;
  /** What it works on, so another tileset does not show its state. */
  target: string;
  run: () => Promise<unknown>;
  failure: string;
}

/** Local work on saved tilesets, one step at a time. The saved list is read
 * again after every step, also after a failed one. */
export function useTilesetSteps(orpc: StepOrpc, projectId: string) {
  const queries = useQueryClient();
  const step = useMutation({
    networkMode: "always",
    mutationFn: async ({ run }: Step) => await run(),
    onSettled: async () => {
      await Promise.all(
        [
          orpc.tilesets.list.queryKey({ input: { projectId } }),
          orpc.library.list.key(),
          orpc.projects.current.queryKey(),
        ].map(async (queryKey) => {
          await queries.invalidateQueries({ queryKey });
        })
      );
    },
  });
  const start = (next: Step, onSuccess?: () => void) => {
    if (!step.isPending) {
      step.mutate(next, { onSuccess });
    }
  };
  const derive = async (seen: SeenRef, type: TilesetStep) =>
    await orpc.tilesets.derive.call({
      input: {
        projectId,
        resultId: seen.resultId,
        expectedSha256: seen.sha256,
        step: type,
      },
    });
  return {
    pending: step.isPending ? step.variables : undefined,
    reset: step.reset,
    errorOf: (target: string) =>
      step.isError && step.variables.target === target
        ? tilesetErrorMessage(step.error, step.variables.failure)
        : undefined,
    derive: (action: string, seen: SeenRef, type: TilesetStep) => {
      start({
        action,
        target: seen.resultId,
        run: async () => await derive(seen, type),
        failure: "The step could not be finished. Nothing was changed.",
      });
    },
    /** Gives the saved result the Editor starts from. */
    openInEditor: (
      seen: SeenRef,
      fromAi: boolean,
      onReady: (input: Candidate) => void
    ) => {
      start({
        action: "edit",
        target: seen.resultId,
        failure: "The Editor could not be opened. Try again.",
        run: async () => {
          if (fromAi) {
            onReady(await derive(seen, { type: "prepare" }));
            return;
          }
          const { steps } = await orpc.library.record.call({
            projectId,
            resultId: seen.resultId,
          });
          const saved = steps.find(
            ({ result }) => result.resultId === seen.resultId
          );
          if (saved === undefined) {
            throw new Error("The record does not hold this result.");
          }
          onReady(saved.result);
        },
      });
    },
    /** Cuts a texture again at another size and gives the new result. */
    openResized: (
      seen: SeenRef,
      tileSize: number,
      onReady: (input: Candidate) => void
    ) => {
      start({
        action: "resize",
        target: seen.resultId,
        failure: "The new size could not be made. Nothing was changed.",
        run: async () => {
          onReady(await derive(seen, { type: "resize", tileSize }));
        },
      });
    },
    approve: (
      seen: SeenRef,
      approval: { name?: string; acceptFaults: boolean },
      onApproved?: () => void
    ) => {
      start(
        {
          action: "approve",
          target: seen.resultId,
          failure: "The tileset could not be approved. Nothing was changed.",
          run: async () =>
            await orpc.tilesets.approve.call({
              input: {
                projectId,
                resultId: seen.resultId,
                expectedSha256: seen.sha256,
                ...approval,
              },
            }),
        },
        onApproved
      );
    },
  };
}

/** Stops every request of a tileset that is still open. */
export function useStopRequests(
  jobs: CoreQueryUtils["jobs"],
  projectId: string
) {
  const queries = useQueryClient();
  return useMutation({
    networkMode: "always",
    mutationFn: async (open: GenerationJob[]) => {
      await Promise.all(
        open.map(
          async ({ id }) => await jobs.cancel.call({ projectId, jobId: id })
        )
      );
    },
    onSettled: async () => {
      await queries.invalidateQueries({
        queryKey: jobs.list.queryKey({ input: { projectId } }),
      });
    },
  });
}
