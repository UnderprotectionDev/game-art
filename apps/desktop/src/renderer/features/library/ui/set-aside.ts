import { libraryNoteErrors } from "@gameartcraft/contracts";
import { toast } from "@gameartcraft/ui/components/sonner";
import { ORPCError } from "@orpc/client";
import {
  hashKey,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";

export type LibraryNotes = CoreQueryUtils["libraryNotes"];

const undoMs = 8000;

export function noteErrorMessage(error: unknown) {
  const code: unknown = error instanceof ORPCError ? error.code : undefined;
  return (
    Object.entries(libraryNoteErrors).find(([key]) => key === code)?.[1]
      .message ?? "Could not save the change. Try again."
  );
}

/** Results reviewed and not wanted. Their files stay where they are. */
export function useSetAsideIds(
  notes: LibraryNotes | undefined,
  projectId: string | undefined
): ReadonlySet<string> {
  const { data } = useQuery(
    notes && projectId !== undefined
      ? notes.setAside.queryOptions({
          input: { projectId },
          networkMode: "always",
          retry: false,
        })
      : { queryKey: ["library-notes", "off"], queryFn: skipToken }
  );
  return useMemo(() => new Set(data), [data]);
}

export type ChangeSetAside = (resultIds: string[], setAside: boolean) => void;

export function useChangeSetAside(
  notes: LibraryNotes,
  projectId: string
): ChangeSetAside {
  const queries = useQueryClient();
  // Saves queue in order, so a quick second pick is never dropped and an older
  // answer cannot overwrite a newer one.
  const scope = `set-aside-${projectId}`;
  const queued = notes.saveSetAside.mutationOptions({
    networkMode: "always",
    scope: { id: scope },
    onSuccess: (saved) => {
      queries.setQueryData(
        notes.setAside.queryKey({ input: { projectId } }),
        saved
      );
    },
    onError: (error) => {
      void queries.invalidateQueries({
        queryKey: notes.setAside.queryKey({ input: { projectId } }),
      });
      toast.error(noteErrorMessage(error));
    },
  });
  // Bringing back is the undo; the result shows up in review again.
  const restore = useMutation(queued);
  const hide = useMutation({
    ...queued,
    onSuccess: (saved, input, ...rest) => {
      queued.onSuccess?.(saved, input, ...rest);
      const count = input.resultIds.length;
      toast.success(`${count} Candidate${count === 1 ? "" : "s"} set aside`, {
        description: "The PNG files stay in the project.",
        duration: undoMs,
        action: {
          label: "Undo",
          onClick: () => {
            restore.mutate({ ...input, setAside: false });
          },
        },
      });
    },
  });
  return (resultIds, setAside) => {
    const input = { projectId, resultIds, setAside };
    // A double click asks for the same change twice; save it once.
    const waiting = queries.isMutating({
      predicate: ({ options, state }) =>
        options.scope?.id === scope &&
        hashKey([state.variables]) === hashKey([input]),
    });
    if (resultIds.length > 0 && waiting === 0) {
      (setAside ? hide : restore).mutate(input);
    }
  };
}
