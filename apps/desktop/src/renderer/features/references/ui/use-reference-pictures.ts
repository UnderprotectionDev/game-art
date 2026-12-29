import type {
  GenerationJob,
  Project,
  ReferenceSet,
} from "@gameartcraft/contracts";
import { skipToken, useQueries, useQuery } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";
import { clipReference } from "../../animations/ui/clip-reference";
import { isRevisionEntry } from "../../candidates/ui/import-session";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { candidateName } from "../../jobs/ui/job-view-model";
import { candidateItems } from "../../library/ui/library-candidates";
import type { LibraryItem } from "../../library/ui/library-state";

export type ReferenceCatalog = Pick<CoreQueryUtils["library"], "list"> &
  Partial<Pick<CoreQueryUtils["library"], "preview">>;

export interface ReferencePicture {
  resultId: string;
  name: string;
  /** The exact Revision, or what the picture is while it is not an Asset. */
  version: string;
  /** Where the exact file is in the project folder. */
  path?: string;
  size?: string;
  src?: string;
  missing: boolean;
}

function savedPath(
  entry: RevisionEntry | undefined,
  saved: LibraryItem | undefined
) {
  return (entry?.revisionResult ?? saved?.candidate)?.imagePath;
}

/** Names, versions and images of the pictures one generation can use. */
export function useReferencePictures(
  {
    catalog,
    projectId,
    records,
    listing,
  }: {
    catalog?: ReferenceCatalog;
    projectId: string;
    records: Project["generationRecords"];
    listing: readonly GenerationJob[];
  },
  set: ReferenceSet | undefined,
  pickedIds: readonly string[]
) {
  const ids = [
    ...new Set([
      ...pickedIds,
      ...(set?.items.map(({ resultId }) => resultId) ?? []),
    ]),
  ];
  const known = ids.map((resultId) => {
    const item = set?.items.find((entry) => entry.resultId === resultId);
    const entry = records
      .filter(isRevisionEntry)
      .find(
        ({ approvedRevision, revisionResult }) =>
          revisionResult.resultId === resultId ||
          approvedRevision.revisionId === item?.revision?.revisionId
      );
    return { resultId, item, entry };
  });
  const gallery = useQuery(
    catalog && known.some(({ entry }) => entry === undefined)
      ? catalog.list.queryOptions({
          input: { projectId },
          networkMode: "always",
          retry: false,
        })
      : { queryKey: ["reference-gallery", "not-needed"], queryFn: skipToken }
  );
  const loadPreview = catalog?.preview;
  const previews = useQueries({
    queries: loadPreview
      ? ids.map((resultId) =>
          loadPreview.queryOptions({
            input: { projectId, resultId },
            networkMode: "always",
            retry: false,
          })
        )
      : [],
  });
  const { all, imports } = candidateItems(gallery.data, {
    jobNames: new Map(
      listing.flatMap((job) =>
        job.slots.flatMap((slot) =>
          slot.attempts.flatMap(({ candidate }) =>
            candidate ? [[candidate.sourceId, candidateName(job, slot)]] : []
          )
        )
      )
    ),
  });
  const pictures = known.map(({ resultId, item, entry }, index) => {
    const preview = previews[index];
    const reference =
      entry && clipReference(records, entry.approvedRevision.revisionId);
    const saved = [...all, ...imports].find(
      ({ candidate }) => candidate.resultId === resultId
    );
    const pixels = item ?? entry?.revisionResult ?? saved?.candidate;
    const imported = saved?.kind === "import";
    const picture: ReferencePicture = {
      resultId,
      name: reference?.name ?? saved?.name ?? "Saved picture",
      version:
        reference?.revision ??
        (imported ? "Imported PNG" : shortId("C", resultId)),
      path: savedPath(entry, saved),
      size: pixels && `${pixels.width} × ${pixels.height}`,
      src: preview?.data,
      missing: item?.available === false || (preview?.isError ?? false),
    };
    return [resultId, picture] as const;
  });
  return new Map(pictures);
}

export type ReferencePictures = ReturnType<typeof useReferencePictures>;
