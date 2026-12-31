import {
  referenceErrors,
  saveReferenceSetInputSchema,
} from "@gameartcraft/contracts";
import type {
  Candidate,
  DeleteReferenceSetInput,
  PickedReference,
  ReferenceSet,
  ReferenceSetItem,
  ReferenceSetList,
  SaveReferenceSetInput,
  VfxPartRole,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

export type ReferenceSetQueries = Pick<
  CoreQueryUtils["references"],
  "listSets" | "saveSet" | "deleteSet"
>;

export function referenceErrorMessage(error: unknown) {
  const code: unknown = error instanceof ORPCError ? error.code : undefined;
  return (
    Object.entries(referenceErrors).find(([key]) => key === code)?.[1]
      .message ?? "Could not save the change. Try again."
  );
}

type PictureKey = Pick<Candidate, "resultId" | "sha256">;

/** An approval copies its Candidate, so the same bytes are the same picture. */
export function holdsPicture(
  set: ReferenceSet,
  { resultId, sha256 }: PictureKey
) {
  return set.items.some(
    (item) => item.resultId === resultId || item.sha256 === sha256
  );
}

type SavedPick = SaveReferenceSetInput["items"][number];

function picked({ resultId, purpose, part }: ReferenceSetItem): SavedPick {
  return part === undefined
    ? { resultId, purpose }
    : { resultId, purpose, part };
}

export function fitsSet(set: ReferenceSet, added: number) {
  const picks = [
    ...set.items.map(picked),
    ...Array.from({ length: added }, () => ({
      resultId: crypto.randomUUID(),
      purpose: "style" as const,
    })),
  ];
  return saveReferenceSetInputSchema.shape.items.safeParse(picks).success;
}

/** The saved items with the picks a running save asks for. An added picture
 * shows once it is saved. */
function withPicks(set: ReferenceSet, picks: readonly SavedPick[]) {
  const saved = new Map(set.items.map((item) => [item.resultId, item]));
  return {
    ...set,
    items: picks.flatMap(({ resultId, purpose, part }) => {
      const item = saved.get(resultId);
      return item === undefined ? [] : [{ ...item, purpose, part }];
    }),
  };
}

const byName = (first: ReferenceSet, second: ReferenceSet) => {
  if (first.name === second.name) {
    return first.id < second.id ? -1 : 1;
  }
  return first.name < second.name ? -1 : 1;
};

/** The project's Reference Sets and the changes a user can make to them. */
export function useReferenceSets(
  references: ReferenceSetQueries | undefined,
  projectId: string
) {
  const queries = useQueryClient();
  const input = { projectId };
  const list = useQuery(
    references
      ? references.listSets.queryOptions({
          input,
          networkMode: "always",
          retry: false,
        })
      : { queryKey: ["reference-sets", "off"], queryFn: skipToken }
  );
  const store = (change: (sets: ReferenceSet[]) => ReferenceSet[]) => {
    if (references) {
      queries.setQueryData<ReferenceSetList>(
        references.listSets.queryKey({ input }),
        (saved) => saved && { ...saved, sets: change(saved.sets) }
      );
    }
  };
  // A save carries the whole set, so saves run in the order they were asked.
  const scope = { id: `reference-sets-${projectId}` };
  const mutationKey = ["reference-sets", projectId, "save"];
  const saving = {
    mutationKey,
    scope,
    networkMode: "always",
    mutationFn: async (change: SaveReferenceSetInput) => {
      if (!references) {
        throw new Error("Reference Sets are unavailable");
      }
      return await references.saveSet.call(change);
    },
    onSuccess: (saved: ReferenceSet) => {
      store((sets) =>
        [...sets.filter(({ id }) => id !== saved.id), saved].toSorted(byName)
      );
    },
  } as const;
  const save = useMutation(saving);
  // The name form shows its own progress and failure.
  const naming = useMutation(saving);
  const remove = useMutation({
    scope,
    networkMode: "always",
    mutationFn: async (target: DeleteReferenceSetInput) => {
      if (!references) {
        throw new Error("Reference Sets are unavailable");
      }
      return await references.deleteSet.call(target);
    },
    onSuccess: (_deleted, { setId }) => {
      store((sets) => sets.filter(({ id }) => id !== setId));
    },
  });

  /** The set as the last change asked for it, saved or still on its way. */
  const latest = (setId: string) => {
    const set =
      references &&
      queries
        .getQueryData<ReferenceSetList>(references.listSets.queryKey({ input }))
        ?.sets.find(({ id }) => id === setId);
    if (!set) {
      return null;
    }
    const running = queries
      .getMutationCache()
      .findAll({ mutationKey, status: "pending" })
      .flatMap(({ state }) => {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only saves use this mutation key.
        const change = state.variables as SaveReferenceSetInput | undefined;
        return change?.editingId === setId ? [change] : [];
      })
      .at(-1);
    return {
      set,
      name: running?.name ?? set.name,
      items: running?.items ?? set.items.map(picked),
    };
  };
  const change = (
    setId: string,
    edit: (items: readonly SavedPick[]) => SavedPick[]
  ) => {
    const now = latest(setId);
    if (now) {
      save.mutate({
        projectId,
        editingId: setId,
        name: now.name,
        items: edit(now.items),
      });
    }
  };
  const asked = save.variables;
  return {
    /** False when the host has no Reference Sets. */
    offered: references !== undefined,
    list,
    /** The sets as the user last arranged them. */
    sets: list.data?.sets.map((set) =>
      save.isPending && asked?.editingId === set.id
        ? withPicks(set, asked.items)
        : set
    ),
    save,
    naming,
    remove,
    /** Adds the pictures the set does not hold yet. */
    add: (setId: string, pictures: readonly PictureKey[]) => {
      const now = latest(setId);
      const added = pictures.filter(
        (picture) =>
          now !== null &&
          !holdsPicture(now.set, picture) &&
          !now.items.some(({ resultId }) => resultId === picture.resultId)
      );
      if (added.length > 0) {
        change(setId, (items) => [
          ...items,
          ...added.map(({ resultId }) => ({
            resultId,
            purpose: "style" as const,
          })),
        ]);
      }
    },
    setPurpose: (setId: string, { resultId, purpose }: PickedReference) => {
      change(setId, (items) =>
        items.map((item) =>
          item.resultId === resultId ? { ...item, purpose } : item
        )
      );
    },
    /** What the picture gives an effect. */
    setPart: (setId: string, resultId: string, part: VfxPartRole) => {
      change(setId, (items) =>
        items.map((item) =>
          item.resultId === resultId ? { ...item, part } : item
        )
      );
    },
    removePicture: (setId: string, resultId: string) => {
      change(setId, (items) =>
        items.filter((item) => item.resultId !== resultId)
      );
    },
    create: (name: string, onCreated: (set: ReferenceSet) => void) => {
      naming.mutate({ projectId, name, items: [] }, { onSuccess: onCreated });
    },
    rename: (setId: string, name: string, onRenamed: () => void) => {
      const now = latest(setId);
      if (now) {
        naming.mutate(
          { projectId, editingId: setId, name, items: now.items },
          {
            onSuccess: () => {
              // A failed change kept for retry still carries the old name.
              save.reset();
              onRenamed();
            },
          }
        );
      }
    },
  };
}

export type ReferenceSetsModel = ReturnType<typeof useReferenceSets>;
