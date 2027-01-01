import type { GenerationJob, StartJob } from "@gameartcraft/contracts";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { jobListOptions } from "../../../jobs/ui/job-queries";
import { defaultDraft, earlierDraft, effectRequest } from "./effect-draft";
import type { EffectDraft } from "./effect-draft";

type EffectJobs = Pick<CoreQueryUtils["jobs"], "start" | "list">;

/** Starts one job and keeps its request ID until the core confirms it. */
function useStartEffect(
  jobs: EffectJobs,
  projectId: string,
  openJob: (jobId: string) => void
) {
  const queries = useQueryClient();
  const pending = useRef<{ draft: string; request: StartJob }>(null);
  const { queryKey } = jobListOptions(jobs, projectId);
  return useMutation({
    networkMode: "always",
    mutationFn: async (draft: EffectDraft) => {
      const request = effectRequest(projectId, draft);
      const fingerprint = JSON.stringify(request);
      if (pending.current?.draft !== fingerprint) {
        pending.current = {
          draft: fingerprint,
          request: { ...request, requestId: crypto.randomUUID() },
        };
      }
      return await jobs.start.call(pending.current.request);
    },
    onSuccess: (job) => {
      pending.current = null;
      queries.setQueryData(queryKey, (existing) => [
        job,
        ...(existing ?? []).filter(({ id }) => id !== job.id),
      ]);
      openJob(job.id);
    },
    onSettled: () => {
      void queries.invalidateQueries({ queryKey });
    },
  });
}

/** The effect being described. Its owner outlives the form on screen, so the
 * draft and its request ID stay until the core confirms the submission. */
export function useEffectForm(
  jobs: EffectJobs,
  projectId: string,
  openJob: (jobId: string) => void
) {
  const start = useStartEffect(jobs, projectId, openJob);
  const form = useForm({
    defaultValues: defaultDraft,
    onSubmit: async ({ value, formApi }) => {
      // The failure shows above the button.
      const job = await start.mutateAsync(value).catch(() => null);
      if (job) {
        formApi.reset();
      }
    },
  });
  const fillFrom = (job: GenerationJob) => {
    const draft = earlierDraft(job);
    start.reset();
    form.setFieldValue("mode", draft.mode);
    form.setFieldValue("prompt", draft.prompt);
    form.setFieldValue("effect", draft.effect);
    form.setFieldValue("plays", draft.plays);
    form.setFieldValue("frames", draft.frames);
    form.setFieldValue("parts", draft.parts);
    form.setFieldValue("size", draft.size);
    form.setFieldValue("count", draft.count);
  };
  return { form, start, fillFrom };
}

export type EffectDraftForm = ReturnType<typeof useEffectForm>;
export type EffectForm = EffectDraftForm["form"];
