import { discardErrors, discardErrorSchema } from "@gameartcraft/contracts";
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
import { toast } from "@gameartcraft/ui/components/sonner";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import type { CandidateItem } from "./library-state";

const UNDO_MS = 10_000;
/** Routers whose queries can list or draw a removed result. */
const affected = new Set(["assets", "library", "editing", "projects"]);

function discardCode(error: unknown) {
  return discardErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
}

function removalError(error: unknown, fallback: string) {
  const code = discardCode(error);
  return code.success ? discardErrors[code.data].message : fallback;
}

function earlierSteps(count: number) {
  return `${count} earlier ${count === 1 ? "step" : "steps"}`;
}

export type CandidateRemoval = ReturnType<typeof useCandidateRemoval>;

export function useCandidateRemoval(
  assets: Pick<
    CoreQueryUtils["assets"],
    "discardCandidates" | "restoreDiscarded"
  >,
  catalog: Pick<CoreQueryUtils["library"], "list">,
  projectId: string,
  onRestored: (resultId: string) => void
) {
  const queries = useQueryClient();
  const refresh = async () => {
    // Drop removed tiles first, so nothing reads their images again.
    await queries.invalidateQueries({ queryKey: catalog.list.key() });
    await queries.invalidateQueries({
      // A key's path ends with its router and procedure.
      predicate: ({ queryKey: [path] }) =>
        Array.isArray(path) &&
        affected.has(String(path.at(-2))) &&
        path.at(-1) !== "list",
    });
  };
  const restore = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async (input: { discardId: string; resultId: string }) =>
      await assets.restoreDiscarded.call({
        projectId,
        discardId: input.discardId,
      }),
    onSuccess: async (_restored, { resultId }) => {
      await refresh();
      onRestored(resultId);
    },
    onError: (error, input) => {
      if (discardCode(error).data === "RESTORE_UNAVAILABLE") {
        toast.error("Could not undo the removal", {
          description: discardErrors.RESTORE_UNAVAILABLE.message,
        });
        return;
      }
      // The results are still in the project's trash, so Undo stays in reach.
      toast.error("Could not undo the removal", {
        description: removalError(error, "The results are safe. Try again."),
        duration: Number.POSITIVE_INFINITY,
        closeButton: true,
        action: {
          label: "Undo",
          onClick: () => {
            restore.mutate(input);
          },
        },
      });
    },
  });
  const remove = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async ({
      resultIds,
    }: {
      item: CandidateItem;
      resultIds: string[];
    }) => await assets.discardCandidates.call({ projectId, resultIds }),
    onSuccess: async ({ discardId, removed }, { item }) => {
      toast(`Removed ${item.name}`, {
        description:
          removed.length > 1
            ? `With ${earlierSteps(removed.length - 1)}.`
            : undefined,
        duration: UNDO_MS,
        action: {
          label: "Undo",
          onClick: () => {
            restore.mutate({ discardId, resultId: item.candidate.resultId });
          },
        },
      });
      await refresh();
    },
    onError: (error, { item }) => {
      toast.error(`Could not remove ${item.name}`, {
        description: removalError(error, "Nothing was changed. Try again."),
      });
    },
  });
  return {
    pending: remove.isPending || restore.isPending,
    remove: (item: CandidateItem, resultIds: string[]) => {
      remove.mutate({ item, resultIds });
    },
  };
}

/** Undo covers a single result; more than one asks first. */
export function RemoveCandidate({
  item,
  resultIds,
  removal,
}: {
  item: CandidateItem;
  resultIds: string[];
  removal: CandidateRemoval;
}) {
  const [open, setOpen] = useState(false);
  const confirm = () => {
    setOpen(false);
    removal.remove(item, resultIds);
  };
  if (resultIds.length === 1) {
    return (
      <Button variant="quiet" disabled={removal.pending} onClick={confirm}>
        Remove
      </Button>
    );
  }
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        render={<Button variant="quiet" disabled={removal.pending} />}
      >
        Remove…
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Remove {resultIds.length} results?
          </AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            {item.name} and {earlierSteps(resultIds.length - 1)} it was made
            from leave this project. Approved Assets stay as they are. You can
            undo this right after.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep</AlertDialogCancel>
          <AlertDialogAction onClick={confirm}>
            Remove {resultIds.length} results
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
