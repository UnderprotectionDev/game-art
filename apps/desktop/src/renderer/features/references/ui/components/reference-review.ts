import type {
  LibraryRecord,
  PickedReference,
  Project,
  ReferenceCheck,
} from "@gameartcraft/contracts";
import { referencePurposeSchema } from "@gameartcraft/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { clipReference } from "../../../animations/ui/clip-reference";
import { readableFileName } from "../../../candidates/ui/candidate-size";
import { promptTitle, shortCandidateId } from "../../../jobs/ui/job-view-model";

export interface ReferenceReview {
  library: Pick<CoreQueryUtils["library"], "preview" | "record">;
  references: Pick<CoreQueryUtils["references"], "checks" | "answerCheck">;
}
type Generation = NonNullable<LibraryRecord["generation"]>;

function savedName(record: LibraryRecord | undefined) {
  const file = record?.steps.at(-1)?.fileName;
  if (file !== undefined) {
    return readableFileName(file);
  }
  return record?.generation ? promptTitle(record.generation.prompt) : undefined;
}

/** What the user calls a sent picture, and the exact version it names. */
export function useReferencePicture(
  { library }: ReferenceReview,
  projectId: string,
  records: Project["generationRecords"] | undefined,
  resultId: string
) {
  const revision = records?.find(
    (entry) => entry.resultId === resultId
  )?.approvedRevision;
  const approved = revision && clipReference(records, revision.revisionId);
  const image = useQuery(
    library.preview.queryOptions({
      input: { projectId, resultId },
      networkMode: "always",
      retry: false,
    })
  );
  const record = useQuery(
    library.record.queryOptions({
      input: approved ? skipToken : { projectId, resultId },
      networkMode: "always",
      retry: false,
    })
  );
  const code = shortCandidateId({ resultId });
  return {
    image,
    name: approved?.name ?? savedName(record.data) ?? code,
    version: approved?.revision ?? code,
    sha256: approved
      ? revision?.sha256
      : record.data?.steps.find(({ result }) => result.resultId === resultId)
          ?.result.sha256,
  };
}

/** The record of what one Candidate was made from. `state` separates what was
 * read while the turn still ran from what the finished turn recorded. */
export function useCandidateRecord(
  { library }: ReferenceReview,
  projectId: string,
  resultId: string | undefined,
  state: string
) {
  const options = library.record.queryOptions({
    input: resultId === undefined ? skipToken : { projectId, resultId },
    networkMode: "always",
    retry: false,
  });
  return useQuery({ ...options, queryKey: [...options.queryKey, state] });
}

/** The record's own entries for one picture. */
export function referenceEvidence(
  { sentReferences, usedReferences }: Generation,
  { resultId }: PickedReference,
  sha256: string | undefined
) {
  const sent = sentReferences?.find((entry) =>
    entry.resultId === null
      ? entry.sha256 === sha256
      : entry.resultId === resultId
  );
  const confirmed =
    sent &&
    usedReferences?.find(
      (entry) =>
        entry.sha256 === sent.sha256 &&
        (entry.resultId === null || entry.resultId === resultId)
    );
  return { sent, confirmed };
}

/** Whether the job sent pictures with a purpose, so approval may need answers. */
export function sentWithPurpose(record: LibraryRecord | undefined) {
  return (
    record?.generation?.sentReferences?.some(
      ({ role }) => referencePurposeSchema.safeParse(role).success
    ) === true
  );
}

/** Why the answers still hold approval back. */
export function approvalHold(
  checks: readonly ReferenceCheck[],
  inJobs: boolean
) {
  const place = inJobs ? "" : " in Jobs";
  if (checks.some(({ answer }) => answer === "no")) {
    return inJobs
      ? "You answered No, so this can’t be approved."
      : "You answered No in Jobs, so this can’t be approved.";
  }
  const open = checks.filter(({ answer }) => answer === null);
  if (checks.length > 2 && open.length > 0) {
    return `Answer the remaining questions${place} first.`;
  }
  if (checks.length === 1 && open.length === 1) {
    return `Answer the question${place} first.`;
  }
  if (open.length > 1) {
    return `Answer both questions${place} first.`;
  }
  const position = checks[0]?.answer === null ? "first" : "second";
  return open.length === 0
    ? undefined
    : `Answer the ${position} question${place} first.`;
}
