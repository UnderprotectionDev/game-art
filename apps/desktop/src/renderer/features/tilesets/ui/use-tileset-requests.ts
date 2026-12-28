import type {
  GenerationJob,
  Project,
  StartJob,
  TilesetIntent,
} from "@gameartcraft/contracts";
import { tilesetPrompt } from "@gameartcraft/contracts";
import {
  hashKey,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";
import { sessionMessages } from "../../generation/ui/components/generation-capabilities";
import type { GenerationGate } from "../../jobs/ui/generation-gate";
import { jobErrorMessage } from "../../jobs/ui/job-queries";
import type { TilesetEntry } from "./tileset-entries";

type JobInput = Omit<StartJob, "projectId" | "requestId">;

/** Sends one tileset request. A resend of the same words keeps its request ID,
 * so an answer that got lost can't be paid for twice. */
export function useStartTileset(
  jobs: CoreQueryUtils["jobs"],
  projectId: string
) {
  const queries = useQueryClient();
  const { queryKey } = jobs.list.queryOptions({ input: { projectId } });
  const start = useMutation(
    jobs.start.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: (job) => {
        queries.setQueryData<GenerationJob[]>(queryKey, (current = []) =>
          current.some(({ id }) => id === job.id) ? current : [job, ...current]
        );
      },
      onSettled: async () => {
        await queries.invalidateQueries({ queryKey });
      },
    })
  );
  const send = (input: JobInput, onStarted: (job: GenerationJob) => void) => {
    if (start.isPending) {
      return;
    }
    const previous = start.variables;
    const same =
      start.isError &&
      previous !== undefined &&
      hashKey([{ ...previous, requestId: "" }]) ===
        hashKey([{ ...input, projectId, requestId: "" }]);
    start.mutate(
      {
        ...input,
        projectId,
        requestId: same ? previous.requestId : crypto.randomUUID(),
      },
      { onSuccess: onStarted }
    );
  };
  return {
    send,
    reset: start.reset,
    pending: start.isPending,
    variables: start.variables,
    error: start.isError
      ? jobErrorMessage(
          start.error,
          "The request could not be confirmed. Check the list before you try again."
        )
      : undefined,
  };
}

/** The request that draws one candidate of a tileset again. */
export function remakeInput(
  { id, name, content, tileSize, artType, job }: TilesetEntry,
  slotId: string
): JobInput {
  const tileset: TilesetIntent = {
    name: job?.request.tileset?.name ?? name,
    content,
    replaces: { tilesetId: id, slotId },
  };
  const styleProfileId = job?.request.styleProfileId;
  return {
    prompt: tilesetPrompt(content),
    candidateCount: 1,
    settings: {
      artType,
      targetSize: { width: tileSize, height: tileSize },
      grid: "none",
      transparentBackground: content.kind === "platform",
    },
    tileset,
    ...(styleProfileId === undefined ? {} : { styleProfileId }),
  };
}

export interface GenerationBlock {
  reason: string;
  /** AI Connection can fix it. */
  connection: boolean;
}

/** Why no tileset request can be sent now. */
export function generationBlock(
  { journal, availability, canGenerate, generationAllowed }: GenerationGate,
  jobs: readonly GenerationJob[]
): GenerationBlock | undefined {
  if (journal.unavailable) {
    return {
      reason: "Generation is off: the job journal can't be read.",
      connection: false,
    };
  }
  if (!canGenerate) {
    return {
      reason: sessionMessages[availability],
      connection: availability !== "checking" && availability !== "offline",
    };
  }
  if (!generationAllowed) {
    let reason = "Checking the usage limit…";
    if (journal.usageError) {
      reason = "The usage limit could not be checked. It is tried again.";
    } else if (journal.usage !== undefined) {
      reason = "Requests are paused by the usage limit.";
    }
    return { reason, connection: false };
  }
  return availability === "firstGeneration" &&
    jobs.some((job) => job.canCancel && job.verifiedCount === 0)
    ? {
        reason: "Waiting for the first job to verify the image tool.",
        connection: false,
      }
    : undefined;
}

/** The saved style and palettes, for the Style list. */
export function useSavedStyle(
  styles: Pick<CoreQueryUtils["styles"], "getStyleProfile" | "listPalettes">,
  projectId: Project["id"],
  enabled: boolean
) {
  const options = {
    input: { projectId },
    networkMode: "always",
    retry: false,
  } as const;
  const profile = useQuery({
    ...styles.getStyleProfile.queryOptions(options),
    enabled,
  });
  const palettes = useQuery({
    ...styles.listPalettes.queryOptions(options),
    enabled,
  });
  return {
    profile: profile.data ?? null,
    palettes: palettes.data?.palettes ?? [],
    loading: profile.isPending || palettes.isPending,
    failed: profile.isError || palettes.isError,
    retry: () => {
      void profile.refetch();
      void palettes.refetch();
    },
  };
}
