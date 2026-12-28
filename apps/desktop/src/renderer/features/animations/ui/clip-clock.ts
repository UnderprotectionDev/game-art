import type { GenerationJob } from "@gameartcraft/contracts";
import { useEffect, useState } from "react";

import { latestAttempt } from "../../jobs/ui/job-view-model";

/** When the job's latest request was sent. Older journals did not record it. */
export function jobStartedAt(job: GenerationJob) {
  return job.slots.map(latestAttempt)[0]?.startedAt;
}

export function clockTime(startedAt: number) {
  return new Date(startedAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function elapsedLabel(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The time since a request was sent, as "0:38". */
export function useElapsed(startedAt: number | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === undefined) {
      return () => {
        /* Nothing is running. */
      };
    }
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [startedAt]);
  return startedAt === undefined ? undefined : elapsedLabel(now - startedAt);
}
