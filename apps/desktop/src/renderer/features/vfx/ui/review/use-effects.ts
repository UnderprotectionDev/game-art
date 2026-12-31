import type { GenerationJob, VfxCandidate } from "@gameartcraft/contracts";
import { useQueries, useQuery } from "@tanstack/react-query";

import { slotCandidate } from "../../../jobs/ui/job-view-model";
import { candidatesOptions, effectOptions } from "../effect-queries";
import type { VfxQueryUtils } from "../effect-queries";

const none: VfxCandidate[] = [];

/** Every effect of the job that can play: drawn ones in slot order, then the
 * ones made from them on this Mac. */
export function useEffects(
  vfx: VfxQueryUtils,
  projectId: string,
  job: GenerationJob
) {
  const saved = useQuery(candidatesOptions(vfx, projectId, job.id));
  const drawn = job.slots.flatMap(
    (slot) => slotCandidate(slot)?.resultId ?? []
  );
  const local = (saved.data ?? none).filter(
    ({ parentResultId }) => parentResultId !== null
  );
  const ids = [...drawn, ...local.map(({ resultId }) => resultId)];
  const opened = useQueries({
    queries: ids.map((resultId) =>
      effectOptions(vfx, { projectId, jobId: job.id, resultId })
    ),
  });
  const effects = ids.flatMap((resultId, index) => {
    const query = opened[index];
    return query === undefined
      ? []
      : [
          {
            resultId,
            query,
            recipe:
              local.find((candidate) => candidate.resultId === resultId)
                ?.recipe ?? undefined,
          },
        ];
  });
  return { effects, saved };
}
export type ReviewedEffect = ReturnType<typeof useEffects>["effects"][number];
