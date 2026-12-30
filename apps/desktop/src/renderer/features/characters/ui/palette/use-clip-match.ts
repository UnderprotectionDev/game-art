import { clipMatchInputSchema } from "@gameartcraft/contracts";
import type { ColorFamily, Facing } from "@gameartcraft/contracts";
import { useForm, useSelector } from "@tanstack/react-form";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { useCharacter } from "../character-env";
import {
  directionErrorCode,
  directionErrorMessage,
} from "../clips/clip-errors";

const seedSchema = clipMatchInputSchema.shape.seed;

export interface MatchPlace {
  characterAssetId: string;
  action: string;
  facing: Facing;
}

interface MatchDraft {
  seed: string;
  /** What the seed field holds while it is no seed. The preview keeps the last
   * number then. */
  typed: string | null;
  /** Null until the user picks; the core picks then. */
  families: ColorFamily[] | null;
  names: Partial<Record<ColorFamily, string>>;
}
const emptyDraft: MatchDraft = {
  seed: "1",
  typed: null,
  families: null,
  names: {},
};

export function matchErrorMessage(error: unknown, fallback: string) {
  return directionErrorCode(error) === "CLIP_CHANGED"
    ? "The clip changed. Check the new preview, then save again."
    : directionErrorMessage(error, fallback);
}

/** The draft, its preview from the core and the save. */
export function useClipMatch(
  place: MatchPlace,
  onReview: (jobId: string, resultId: string) => void
) {
  const { orpc, projectId } = useCharacter();
  const queries = useQueryClient();
  const form = useForm({ defaultValues: emptyDraft });
  const draft = useSelector(form.store, ({ values }) => values);
  const input = {
    projectId,
    ...place,
    seed: draft.seed,
    families: draft.families,
  };
  const preview = useQuery(
    orpc.characters.previewMatch.queryOptions({
      input,
      networkMode: "always",
      retry: false,
      // The clip can change on another page between two visits.
      gcTime: 0,
      placeholderData: keepPreviousData,
    })
  );
  const save = useMutation(
    orpc.characters.saveMatch.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: ({ jobId, resultId }) => {
        void queries.invalidateQueries({
          queryKey: orpc.characters.clips.key(),
        });
        onReview(jobId, resultId);
      },
      onError: () => {
        void preview.refetch();
      },
    })
  );
  const match = preview.data;
  const groups = (match?.groups ?? []).map((group) => ({
    ...group,
    selected: draft.families?.includes(group.family) ?? group.selected,
    name: draft.names[group.family],
  }));
  const chosen = groups.filter(({ selected }) => selected);
  return {
    form,
    seedText: draft.typed ?? draft.seed,
    seedValid: draft.typed === null,
    onSeed: (value: string) => {
      if (seedSchema.safeParse(value).success) {
        form.setFieldValue("seed", value);
        form.setFieldValue("typed", null);
      } else {
        form.setFieldValue("typed", value);
      }
    },
    preview,
    match,
    groups,
    chosen,
    save,
    canSave:
      draft.typed === null &&
      chosen.length > 0 &&
      match !== undefined &&
      !preview.isPlaceholderData &&
      !preview.isError &&
      Object.values(match.checks).every(Boolean),
    onSave: () => {
      if (match === undefined || save.isPending) {
        return;
      }
      const request = {
        input,
        expectedSha256: match.sha256,
        names: chosen.flatMap(({ family, name }) =>
          name === undefined ? [] : [{ family, name }]
        ),
      };
      // A repeated try must not save a second clip.
      const { operationId, ...before } = save.variables ?? {};
      save.mutate({
        ...request,
        operationId:
          operationId !== undefined &&
          JSON.stringify(before) === JSON.stringify(request)
            ? operationId
            : crypto.randomUUID(),
      });
    },
  };
}
export type ClipMatchWork = ReturnType<typeof useClipMatch>;
