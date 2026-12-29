import type {
  CharacterViews,
  Facing,
  GenerationJob,
  StartJob,
  ViewPlan,
} from "@gameartcraft/contracts";
import { trimUnicodeWhitespace } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { hashKey, useMutation, useQueryClient } from "@tanstack/react-query";
import type { QueryKey } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useRef } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { jobErrorMessage } from "../../../jobs/ui/job-queries";
import { viewTitle } from "./view-words";

type ViewRequest = Omit<StartJob, "requestId"> & {
  view: NonNullable<StartJob["view"]>;
};

/** The request that draws one direction. */
export function viewRequest(
  projectId: string,
  character: Pick<
    CharacterViews,
    "characterAssetId" | "name" | "revision" | "targetSize" | "palette"
  >,
  plan: ViewPlan,
  facing: Facing,
  note: string
): ViewRequest {
  const { characterAssetId, name, revision, targetSize, palette } = character;
  const title = viewTitle(name, facing);
  const words = trimUnicodeWhitespace(note);
  return {
    projectId,
    prompt: words === "" ? title : `${title}. ${words}`,
    candidateCount: 1,
    settings: {
      artType: "pixelArt",
      targetSize,
      grid: "none",
      transparentBackground: true,
    },
    referenceRevisionId: revision.revisionId,
    ...(palette === null ? {} : { paletteId: palette.id }),
    view: { characterAssetId, characterName: name, facing, plan },
  };
}

function startError(error: unknown, refused: string) {
  return error instanceof ORPCError && error.code === "INVALID_REQUEST"
    ? refused
    : jobErrorMessage(
        error,
        "The request could not be confirmed. Send it again to check; it is not sent twice."
      );
}

export interface DirectionRequest {
  facing: Facing;
  request: Omit<StartJob, "requestId">;
}

export type Outcome = { jobId: string } | { error: string };

/** Sends one job per direction. Each keeps its request ID until the core
 * accepts it, so sending again only fills in what is missing. */
export function useSendDirections({
  jobs,
  projectId,
  saved,
  refused,
  onAccepted,
}: {
  jobs: Pick<CoreQueryUtils["jobs"], "start" | "list">;
  projectId: string;
  /** What the core saved of the directions, read again after sending. */
  saved: QueryKey;
  /** What to say when the core refuses a direction. */
  refused: string;
  onAccepted: (facing: Facing) => void;
}) {
  const queries = useQueryClient();
  const queryKey = jobs.list.queryKey({ input: { projectId } });
  const requestIds = useRef(new Map<string, string>());
  const store = useCreateStore<Partial<Record<Facing, Outcome>>>({});
  const outcomes = useSelector(store);
  const start = async ({ facing, request }: DirectionRequest) => {
    const key = hashKey([request]);
    const requestId = requestIds.current.get(key) ?? crypto.randomUUID();
    requestIds.current.set(key, requestId);
    let outcome: Outcome;
    try {
      const job = await jobs.start.call({ ...request, requestId });
      requestIds.current.delete(key);
      queries.setQueryData<GenerationJob[]>(queryKey, (current = []) =>
        current.some(({ id }) => id === job.id) ? current : [job, ...current]
      );
      onAccepted(facing);
      outcome = { jobId: job.id };
    } catch (error) {
      outcome = { error: startError(error, refused) };
    }
    store.setState((current) => ({ ...current, [facing]: outcome }));
  };
  // One after another, so the jobs run in the order they are shown.
  const startInOrder = async ([
    request,
    ...rest
  ]: readonly DirectionRequest[]): Promise<void> => {
    if (request !== undefined) {
      await start(request);
      await startInOrder(rest);
    }
  };
  const send = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async (requests: readonly DirectionRequest[]) => {
      await startInOrder(requests);
    },
    onSettled: async () => {
      await Promise.all([
        queries.invalidateQueries({ queryKey }),
        queries.invalidateQueries({ queryKey: saved }),
      ]);
    },
  });
  return { outcomes, pending: send.isPending, send: send.mutate };
}
