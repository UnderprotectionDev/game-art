import type { JournalStatus } from "@gameartcraft/contracts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@gameartcraft/ui/components/alert";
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
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@gameartcraft/ui/components/collapsible";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileWarningIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { refreshJournal } from "./job-queries";

type Unavailable = Extract<JournalStatus, { state: "unavailable" }>;

const reasons: Record<Unavailable["reason"], { title: string; next?: string }> =
  {
    damaged: { title: "Generation is off: the job journal is damaged" },
    newerVersion: {
      title: "Generation is off: a newer GameArtCraft wrote the job journal",
      next: "Update GameArtCraft to generate again.",
    },
    inaccessible: {
      title: "Generation is off: the job journal can't be opened",
      next: "Check free disk space and folder permissions. GameArtCraft tries again on its own.",
    },
  };

function Notice({ title, children }: { title: string; children: ReactNode }) {
  // A polite live region: the Project stays open and usable.
  return (
    <output className="block">
      <Alert role="presentation" variant="warning">
        <FileWarningIcon aria-hidden="true" />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>{children}</AlertDescription>
      </Alert>
    </output>
  );
}

function SetAsideDialog({
  pending,
  onConfirm,
}: {
  pending: boolean;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        render={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={pending}
            focusableWhenDisabled
          />
        }
      >
        {pending ? "Setting aside…" : "Set journal aside…"}
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[calc(100%-2rem)] overflow-auto overscroll-contain">
        <AlertDialogHeader>
          <AlertDialogTitle>Set the damaged journal aside?</AlertDialogTitle>
          <AlertDialogDescription render={<div className="space-y-3" />}>
            <p>
              The old file is kept in the app data folder and an empty journal
              starts. Jobs from all projects on this device leave the Jobs list.
              Saved PNGs and Assets stay.
            </p>
            <p className="text-workbench-text">
              Some requests may have an unknown result. They may have reached
              ChatGPT and used your limit. GameArtCraft doesn&apos;t send them
              again, so check before you generate the same image.
            </p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-wrap">
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setOpen(false);
              onConfirm();
            }}
          >
            Set aside
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DamagedJobs({ ids }: { ids: readonly string[] }) {
  const [open, setOpen] = useState(false);
  const single = ids.length === 1;
  return (
    <Notice title={`${ids.length} ${single ? "job" : "jobs"} couldn't be read`}>
      <p>
        {single ? "It's" : "They're"} hidden and left unchanged. Other jobs
        work.
      </p>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger render={<Button variant="secondary" size="sm" />}>
          {open ? "Hide job IDs" : "Show job IDs"}
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul
            aria-label="Damaged jobs"
            className="text-caption mt-2 max-h-40 overflow-auto font-mono wrap-anywhere"
          >
            {ids.map((id) => (
              <li key={id}>{id}</li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </Notice>
  );
}

/** Why generation is off, or which jobs were left out. Stays mounted across
 * the recovery so the kept file's name outlives the damaged state. */
export function JournalNotice({
  jobs,
  projectId,
  status,
}: {
  jobs: Pick<
    CoreQueryUtils["jobs"],
    "journal" | "list" | "usageLimit" | "setJournalAside"
  >;
  projectId: string;
  status: JournalStatus | undefined;
}) {
  const queries = useQueryClient();
  const setAside = useMutation(
    jobs.setJournalAside.mutationOptions({
      networkMode: "always",
      retry: false,
      onSettled: async () => {
        await refreshJournal(queries, jobs, projectId);
      },
    })
  );
  if (status?.state === "unavailable") {
    const { title, next } = reasons[status.reason];
    return (
      <div className="mx-3 my-2 flex-none">
        <Notice title={title}>
          {next !== undefined && <p>{next}</p>}
          <p>
            Your project files are safe. Import, editing, approval and export
            still work.
          </p>
          {status.reason === "damaged" && (
            <SetAsideDialog
              pending={setAside.isPending}
              onConfirm={() => {
                setAside.mutate({ projectId });
              }}
            />
          )}
        </Notice>
        {status.reason === "damaged" && setAside.isError && (
          <p
            role="alert"
            className="text-label text-workbench-danger-soft mt-2"
          >
            Could not set the journal aside. Check free disk space and folder
            permissions, then try again.
          </p>
        )}
      </div>
    );
  }
  const keptFile = setAside.data?.keptFile ?? null;
  const damaged = status?.damagedJobIds ?? [];
  if (keptFile === null && damaged.length === 0) {
    return null;
  }
  return (
    <div className="mx-3 my-2 flex-none space-y-2">
      {keptFile !== null && (
        <output className="text-label text-workbench-muted-text block wrap-anywhere">
          The old journal is kept as {keptFile} in the app data folder.
        </output>
      )}
      {damaged.length > 0 && <DamagedJobs ids={damaged} />}
    </div>
  );
}
