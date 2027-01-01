import type { CodexDiagnosis } from "@gameartcraft/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { useOnline } from "../../ai-connection/ui/use-online";
import {
  allowsGeneration,
  generationAvailability,
} from "../../generation/ui/generation-availability";
import {
  jobListOptions,
  journalStatusOptions,
  refreshJournal,
  usageLimitOptions,
} from "./job-queries";

type GateJobs = Pick<CoreQueryUtils["jobs"], "journal" | "list" | "usageLimit">;

function useJournal(jobs: GateJobs, projectId: string, enabled: boolean) {
  const queries = useQueryClient();
  const journal = useQuery({
    ...journalStatusOptions(jobs, projectId),
    enabled,
  });
  const usage = useQuery({ ...usageLimitOptions(jobs), enabled });
  const listing = useQuery({ ...jobListOptions(jobs, projectId), enabled });
  const available = journal.data?.state === "available";
  const readFailed = enabled && (usage.isError || listing.isError);
  const refresh = useEffectEvent(() => {
    void refreshJournal(queries, jobs, projectId);
  });
  // The three reads poll separately. When they disagree the journal just broke
  // or just recovered, so read all of them again once.
  useEffect(() => {
    if (available && readFailed) {
      refresh();
    }
  }, [available, readFailed]);
  const unavailable = journal.data?.state === "unavailable";
  // A closed journal can't confirm a usage limit it reported earlier, and a
  // failed read can't confirm that AI is still available.
  const unconfirmed =
    unavailable || (usage.isError && usage.data?.state === "available");
  return {
    status: journal.data,
    unavailable,
    usage: unconfirmed ? undefined : usage.data,
    usageError: usage.isError,
    listing,
  };
}

export interface GenerationGate {
  journal: ReturnType<typeof useJournal>;
  availability: ReturnType<typeof generationAvailability>;
  /** Codex can draw. */
  canGenerate: boolean;
  /** Codex can draw and the usage limit is open. */
  generationAllowed: boolean;
  /** Goes to the place where Codex is connected. */
  openConnection?: () => void;
}

/** Everything that decides whether a new AI request may be sent. */
export function useGenerationGate({
  jobs,
  projectId,
  diagnosis,
  codexEnabled,
  codexChecking,
  enabled = true,
  openConnection,
}: {
  jobs: GateJobs;
  projectId: string;
  diagnosis?: CodexDiagnosis;
  codexEnabled?: boolean;
  codexChecking?: boolean;
  /** Off while the surface that asks is hidden. */
  enabled?: boolean;
  openConnection?: () => void;
}): GenerationGate {
  const online = useOnline();
  const journal = useJournal(jobs, projectId, enabled);
  const canGenerate = allowsGeneration(diagnosis, online, codexEnabled);
  return {
    journal,
    availability: generationAvailability(
      diagnosis,
      online,
      codexEnabled,
      codexChecking
    ),
    canGenerate,
    openConnection,
    generationAllowed: canGenerate && journal.usage?.state === "available",
  };
}
