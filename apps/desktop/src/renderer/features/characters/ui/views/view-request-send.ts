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
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useRef } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { jobErrorMessage } from "../../../jobs/ui/job-queries";
import { viewTitle } from "./view-words";

export type ViewRequest = Omit<StartJob, "requestId"> & {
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

function startError(error: unknown) {
  return error instanceof ORPCError && error.code === "INVALID_REQUEST"
    ? "This direction can't be made now. It may be approved, on its way or waiting for your decision, or the character changed. Check its views, then try again."
    : jobErrorMessage(
        error,
        "The request could not be confirmed. Send it again to check; it is not sent twice."
      );
}

export type Outcome = { jobId: string } | { error: string };

/** Sends one job per direction. Each keeps its request ID until the core
 * accepts it, so sending again only fills in what is missing. */
export function useSendViews(
  {
    jobs,
    characters,
  }: {
    jobs: Pick<CoreQueryUtils["jobs"], "start" | "list">;
    characters: Pick<CoreQueryUtils["characters"], "views">;
  },
  projectId: string,
  onAccepted: (facing: Facing) => void
) {
  const queries = useQueryClient();
  const queryKey = jobs.list.queryKey({ input: { projectId } });
  const requestIds = useRef(new Map<string, string>());
  const store = useCreateStore<Partial<Record<Facing, Outcome>>>({});
  const outcomes = useSelector(store);
  const start = async (request: ViewRequest) => {
    const { facing } = request.view;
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
      outcome = { error: startError(error) };
    }
    store.setState((current) => ({ ...current, [facing]: outcome }));
  };
  // One after another, so the jobs run in the order they are shown.
  const startInOrder = async ([
    request,
    ...rest
  ]: readonly ViewRequest[]): Promise<void> => {
    if (request !== undefined) {
      await start(request);
      await startInOrder(rest);
    }
  };
  const send = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async (requests: readonly ViewRequest[]) => {
      await startInOrder(requests);
    },
    onSettled: async () => {
      await Promise.all([
        queries.invalidateQueries({ queryKey }),
        queries.invalidateQueries({ queryKey: characters.views.key() }),
      ]);
    },
  });
  return { outcomes, pending: send.isPending, send: send.mutate };
}
