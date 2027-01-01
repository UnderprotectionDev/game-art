import type {
  GenerationJob,
  StartJob,
  StyleProfile,
  UiKitPiece,
} from "@gameartcraft/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import {
  ConnectionLink,
  generationBlocked,
} from "../../generation/ui/components/generation-capabilities";
import type { GenerationGate } from "../../jobs/ui/generation-gate";
import { jobErrorMessage, jobListOptions } from "../../jobs/ui/job-queries";
import { UiKitComposer } from "./composer";
import type { UiKitComposerSubmission, UiKitComposerTarget } from "./composer";

export interface KitTarget extends UiKitComposerTarget {
  plannedPieces: UiKitPiece[];
}

interface PendingBatch {
  draft: string;
  requests: StartJob[];
}

/** A button state keeps the colors its Ready was made in: the palette of the
 * profile that Ready used. */
function readyPalette(
  target: KitTarget | undefined,
  jobs: readonly GenerationJob[],
  profile: StyleProfile | null | undefined
) {
  const sharesProfile = jobs.some(
    ({ request, artDirection }) =>
      request.uiKit?.kitId === target?.kitId &&
      request.uiKit?.piece === "ready" &&
      artDirection?.profile?.id === profile?.id
  );
  const paletteId = profile?.paletteId ?? undefined;
  return target && profile && sharesProfile && paletteId !== undefined
    ? { paletteId, paletteLock: profile.paletteLock }
    : undefined;
}

/** A later state starts with as many candidates as the kit was made with. A
 * piece drawn again asks for one, so the largest count is the chosen one. */
function kitCandidates(
  target: KitTarget | undefined,
  jobs: readonly GenerationJob[]
) {
  const counts = jobs.flatMap(({ request }) =>
    target && request.uiKit?.kitId === target.kitId
      ? [request.candidateCount]
      : []
  );
  return counts.length > 0 ? Math.max(...counts) : undefined;
}

export function UiKitGenerate({
  orpc,
  projectId,
  gate,
  target,
  onChangeTarget,
  openJob,
}: {
  orpc: Pick<CoreQueryUtils, "jobs" | "styles">;
  projectId: string;
  gate: GenerationGate;
  target?: KitTarget;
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
  const { data: made } = useQuery({
    ...jobListOptions(orpc.jobs, target ? projectId : undefined),
    select: (jobs) => ({
      palette: readyPalette(target, jobs, profile),
      candidates: kitCandidates(target, jobs),
    }),
  });
  const palette = made?.palette;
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
      const direction =
        draft.kind === "targeted"
          ? { referenceRevisionId: draft.referenceRevisionId, ...palette }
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
          ...direction,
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
  let artDirection: string | undefined;
  if (target) {
    artDirection = palette
      ? `Follows Ready · Palette Lock ${palette.paletteLock ? "on" : "off"}`
      : "Follows Ready";
  } else if (profile) {
    artDirection = `${profile.name} · Palette Lock ${profile.paletteLock ? "on" : "off"}`;
  }
  return (
    <UiKitComposer
      target={target}
      candidates={made?.candidates}
      onChangeTarget={onChangeTarget}
      onSubmit={submit}
      blockedReason={blockedReason}
      connection={<ConnectionLink gate={gate} />}
      artDirection={artDirection}
    />
  );
}
