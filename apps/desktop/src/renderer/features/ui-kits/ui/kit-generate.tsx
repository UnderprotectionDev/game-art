import type {
  GenerationJob,
  StartJob,
  UiKitPiece,
} from "@gameartcraft/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { generationBlocked } from "../../generation/ui/components/generation-capabilities";
import type { GenerationGate } from "../../jobs/ui/generation-gate";
import { jobErrorMessage, jobListOptions } from "../../jobs/ui/job-queries";
import { UiKitComposer } from "./composer";
import type {
  GenerationType,
  UiKitComposerSubmission,
  UiKitComposerTarget,
} from "./composer";

export interface KitTarget extends UiKitComposerTarget {
  plannedPieces: UiKitPiece[];
}

interface PendingBatch {
  draft: string;
  requests: StartJob[];
}

export function UiKitGenerate({
  orpc,
  projectId,
  gate,
  target,
  onMode,
  onChangeTarget,
  openJob,
}: {
  orpc: Pick<CoreQueryUtils, "jobs" | "styles">;
  projectId: string;
  gate: GenerationGate;
  target?: KitTarget;
  onMode: (mode: GenerationType) => void;
  onChangeTarget?: () => void;
  openJob: (jobId: string) => void;
}) {
  const queries = useQueryClient();
  const pending = useRef<PendingBatch>(null);
  const { data: profile, isError: profileFailed } = useQuery(
    orpc.styles.getStyleProfile.queryOptions({
      input: { projectId },
      networkMode: "always",
      retry: false,
    })
  );
  let blockedReason = generationBlocked(gate);
  if (blockedReason === undefined && profileFailed && !target) {
    blockedReason = "Art direction could not be read.";
  }
  const submit = async (draft: UiKitComposerSubmission) => {
    const fingerprint = JSON.stringify(draft);
    if (pending.current?.draft !== fingerprint) {
      const kitId =
        draft.kind === "initial" ? crypto.randomUUID() : draft.kitId;
      const pieces = draft.kind === "initial" ? draft.pieces : [draft];
      const plannedPieces =
        draft.kind === "initial"
          ? [...draft.pieces.map(({ piece }) => piece), ...draft.later]
          : target?.plannedPieces;
      const artDirection =
        draft.kind === "targeted"
          ? { referenceRevisionId: draft.referenceRevisionId }
          : { styleProfileId: profile?.id };
      pending.current = {
        draft: fingerprint,
        requests: pieces.map(({ piece, width, height }) => ({
          projectId,
          requestId: crypto.randomUUID(),
          prompt: draft.prompt,
          candidateCount: draft.candidateCount,
          settings: {
            artType: "pixelArt",
            grid: "auto",
            targetSize: { width, height },
            transparentBackground: true,
          },
          uiKit: { kitId, name: draft.name, piece, plannedPieces },
          ...artDirection,
        })),
      };
    }
    const options = jobListOptions(orpc.jobs, projectId);
    let submitted: Promise<GenerationJob | undefined> =
      Promise.resolve(undefined);
    for (const request of pending.current.requests) {
      submitted = submitted.then(async (first) => {
        const job = await orpc.jobs.start.call(request);
        queries.setQueryData(options.queryKey, (existing) => [
          job,
          ...(existing ?? []).filter(({ id }) => id !== job.id),
        ]);
        return first ?? job;
      });
    }
    const first = await submitted.catch((error: unknown) => {
      void queries.invalidateQueries({ queryKey: options.queryKey });
      throw new Error(
        jobErrorMessage(
          error,
          "Could not confirm every request. Open Jobs to check what was accepted, or submit the same draft again."
        ),
        { cause: error }
      );
    });
    void queries.invalidateQueries({ queryKey: options.queryKey });
    pending.current = null;
    if (first) {
      openJob(first.id);
    }
  };
  return (
    <UiKitComposer
      target={target}
      onMode={onMode}
      onChangeTarget={onChangeTarget}
      onSubmit={submit}
      blockedReason={blockedReason}
      artDirection={
        profile && !target
          ? `${profile.name} · Palette Lock ${profile.paletteLock ? "on" : "off"}`
          : undefined
      }
    />
  );
}
