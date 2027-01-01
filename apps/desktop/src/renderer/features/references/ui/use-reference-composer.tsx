import type {
  GenerationJob,
  JobReferences,
  Project,
  ReferenceSetList,
} from "@gameartcraft/contracts";
import { referenceErrors } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { UseQueryResult } from "@tanstack/react-query";

import { ReferenceShelf } from "./components/reference-shelf";
import { ReferenceStage } from "./components/reference-stage";
import type { SentResult } from "./components/reference-stage";
import { referenceMode } from "./reference-picks";
import type { ReferenceDraft } from "./reference-picks";
import { useReferencePictures } from "./use-reference-pictures";
import type { ReferenceCatalog } from "./use-reference-pictures";

function setProblem(
  sets: UseQueryResult<ReferenceSetList>,
  setId: string | undefined
) {
  if (sets.isError) {
    return referenceErrors.READ_FAILED.message;
  }
  if (sets.data === undefined) {
    return "Loading the Reference Set…";
  }
  if (setId !== undefined && sets.data.damaged.includes(setId)) {
    return "This Reference Set can't be read. Its file stays unchanged in the project. Choose another set below.";
  }
  const set = sets.data.sets.find(({ id }) => id === setId);
  if (set === undefined) {
    return setId === undefined
      ? "Choose a set below to pick its pictures."
      : `${referenceErrors.RECORD_NOT_FOUND.message} Choose another set below.`;
  }
  return set.items.length === 0
    ? "This set has no pictures yet. Add some in the Library."
    : "Pick a picture from the set below.";
}

/** The pictures of one reference draft: what goes, what stays and why Generate
 * has to wait. */
export function useReferenceComposer({
  draft,
  sets,
  limit,
  catalog,
  projectId,
  records,
  listing,
}: {
  draft?: ReferenceDraft;
  sets: UseQueryResult<ReferenceSetList>;
  limit: number;
  catalog?: ReferenceCatalog;
  projectId: string;
  records: Project["generationRecords"];
  listing: readonly GenerationJob[];
}) {
  const picks = draft?.picks;
  const picked = picks ? [...picks.sent, ...picks.kept] : [];
  // A reused job names no set, so the set that holds its pictures is offered.
  const current =
    draft &&
    (draft.setId === undefined
      ? sets.data?.sets.find(
          ({ items }) =>
            picked.length > 0 &&
            picked.every(({ resultId }) =>
              items.some((item) => item.resultId === resultId)
            )
        )
      : sets.data?.sets.find(({ id }) => id === draft.setId));
  const pictures = useReferencePictures(
    { catalog, projectId, records, listing },
    current,
    picked.map(({ resultId }) => resultId)
  );
  const sent = picks?.sent ?? [];
  const sentPictures = sent.flatMap(
    ({ resultId }) => pictures.get(resultId) ?? []
  );
  const mode = picks ? referenceMode(picks, limit) : "ready";
  let blocked: string | null = null;
  if (sent.length === 0) {
    blocked = "Choose a picture to send.";
  } else if (mode === "over") {
    blocked = "Take one image out first.";
  } else if (sentPictures.some(({ missing }) => missing)) {
    blocked = "Swap the missing picture or take it out.";
  } else if (sentPictures.some(({ src }) => src === undefined)) {
    blocked = "Loading the pictures…";
  }
  const describe = (
    items: readonly {
      resultId: string;
      purpose: JobReferences["sent"][number]["purpose"];
    }[]
  ) =>
    items.flatMap(({ resultId, purpose }) => {
      const picture = pictures.get(resultId);
      return picture ? [{ ...picture, purpose }] : [];
    });
  const composer = {
    mode,
    blocked,
    limit,
    sent: describe(sent),
    /** Everything picked or saved in the set that Codex does not get. */
    stays: describe([
      ...(picks?.kept ?? []),
      ...(current?.items ?? []).filter(
        ({ resultId }) => !picked.some((item) => item.resultId === resultId)
      ),
    ]),
    renderStage: ({
      count,
      disabled,
      result,
      onDraft,
    }: {
      count: number;
      disabled: boolean;
      result: SentResult | null;
      onDraft: (next: ReferenceDraft | undefined) => void;
    }) => {
      const onChange = (next: JobReferences) => {
        onDraft({ setId: draft?.setId ?? current?.id, picks: next });
      };
      return (
        <ReferenceStage
          picks={picks}
          pictures={pictures}
          limit={limit}
          count={count}
          disabled={disabled}
          result={result}
          problem={
            <>
              <p role={sets.isError ? "alert" : "status"}>
                {setProblem(sets, current?.id ?? draft?.setId)}
              </p>
              {sets.isError && (
                <Button
                  type="button"
                  size="compact"
                  variant="secondary"
                  onClick={() => {
                    void sets.refetch();
                  }}
                >
                  Try again
                </Button>
              )}
            </>
          }
          onChange={onChange}
        >
          <ReferenceShelf
            list={sets.data}
            current={current}
            picks={picks ?? { sent: [], kept: [] }}
            pictures={pictures}
            limit={limit}
            disabled={disabled}
            onChange={onChange}
            onSet={(setId) => {
              onDraft({ setId });
            }}
            onLeave={() => {
              onDraft(undefined);
            }}
          />
        </ReferenceStage>
      );
    },
  };
  return draft && composer;
}

export type ReferenceComposer = NonNullable<
  ReturnType<typeof useReferenceComposer>
>;
