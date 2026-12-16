import { quitImpactSchema } from "@gameartcraft/contracts";
import type { QuitImpact } from "@gameartcraft/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@gameartcraft/ui/components/alert-dialog";
import { useEffect, useState } from "react";

import { shortJobId } from "../../jobs/ui/job-view-model";

interface Request {
  port: MessagePort;
  impact: QuitImpact;
}

function describeImpact({ projectName, activeJobIds }: QuitImpact) {
  if (activeJobIds === null) {
    return "The current job status could not be verified.";
  }
  const jobs =
    activeJobIds.length > 3
      ? `${activeJobIds.length} jobs`
      : activeJobIds.map((id) => shortJobId({ id })).join(", ");
  const activity =
    activeJobIds.length === 1 ? "is still active" : "are still active";
  return projectName === null
    ? `${jobs} ${activity}.`
    : `${jobs} ${activity} in ${projectName}.`;
}

export function QuitConfirmation() {
  const [request, setRequest] = useState<Request>();
  useEffect(() => {
    const receive = (event: MessageEvent<unknown>) => {
      const [port] = event.ports;
      if (
        event.source !== window ||
        port === undefined ||
        typeof event.data !== "object" ||
        event.data === null ||
        !("type" in event.data) ||
        event.data.type !== "app:confirm-quit" ||
        !("impact" in event.data)
      ) {
        return;
      }
      const impact = quitImpactSchema.safeParse(event.data.impact);
      if (!impact.success) {
        port.close();
        return;
      }
      setRequest({ port, impact: impact.data });
      port.postMessage("shown");
    };
    window.addEventListener("message", receive);
    return () => {
      window.removeEventListener("message", receive);
    };
  }, []);

  const answer = (approved: boolean) => {
    if (request === undefined) {
      return;
    }
    const { port } = request;
    port.postMessage(approved);
    setRequest(undefined);
  };
  return (
    <AlertDialog
      open={request !== undefined}
      onOpenChange={(open) => {
        if (!open) {
          answer(false);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Quit GameArtCraft?</AlertDialogTitle>
          <AlertDialogDescription className="text-sm leading-5 font-normal wrap-anywhere">
            {request && describeImpact(request.impact)} Quitting stops these
            jobs. Checked PNGs stay. On reopen, unfinished requests are checked
            against the journal without being sent again.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="flex-1 px-4">
            Keep working
          </AlertDialogCancel>
          <AlertDialogAction
            className="flex-1 px-4"
            onClick={() => {
              answer(true);
            }}
          >
            Stop jobs and quit
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
