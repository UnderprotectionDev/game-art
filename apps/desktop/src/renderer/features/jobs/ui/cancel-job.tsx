import type { GenerationJob } from "@gameartcraft/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@gameartcraft/ui/components/alert-dialog";
import { Button } from "@gameartcraft/ui/components/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { shortJobId, slotNames } from "./job-view-model";

function cancellationImpact(job: GenerationJob) {
  const running = job.slots.filter(
    (slot) =>
      slot.status === "running" || slot.status === "candidateAwaitingTurn"
  );
  const name = `Job ${shortJobId(job)}`;
  const target = slotNames(running);
  const unsent = job.slots.filter((slot) => slot.status === "waiting");
  const rest =
    unsent.length > 0
      ? ` ${slotNames(unsent)} ${unsent.length === 1 ? "is" : "are"} never sent.`
      : "";
  return running.length > 0
    ? `${name} stops waiting for generation on ${target}.${rest}`
    : `${name} stops before sending any remaining requests.`;
}

export function CancelJob({
  jobs,
  projectId,
  job,
  label = "Cancel job",
  variant = "secondary",
}: {
  jobs: CoreQueryUtils["jobs"];
  projectId: string;
  job: GenerationJob;
  label?: string;
  variant?: "secondary" | "quiet";
}) {
  const queries = useQueryClient();
  const [open, setOpen] = useState(false);
  const cancel = useMutation(
    jobs.cancel.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({
          queryKey: jobs.list.queryOptions({ input: { projectId } }).queryKey,
        });
      },
    })
  );
  const requested = cancel.isPending || job.cancelRequested;
  const id = shortJobId(job);
  return (
    <>
      {job.canCancel && (
        <AlertDialog open={open && !requested} onOpenChange={setOpen}>
          <AlertDialogTrigger
            render={
              <Button
                type="button"
                variant={variant}
                size="compact"
                className="jobs-cancel"
                disabled={requested}
                focusableWhenDisabled
              />
            }
          >
            {requested ? "Cancelling…" : label}
          </AlertDialogTrigger>
          <AlertDialogContent className="max-h-[calc(100%-2rem)] overflow-auto overscroll-contain">
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel {id}?</AlertDialogTitle>
              <AlertDialogDescription className="wrap-anywhere">
                {cancellationImpact(job)} Checked PNGs stay as Candidates. Your
                approved Assets are unchanged.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="flex-wrap">
              <AlertDialogCancel>Keep running</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  setOpen(false);
                  cancel.mutate({ projectId, jobId: job.id });
                }}
              >
                Cancel {id}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {cancel.isError && (
        <p role="alert">Could not confirm cancellation for {id}. Retry.</p>
      )}
    </>
  );
}
