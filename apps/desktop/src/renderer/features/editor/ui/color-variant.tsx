import type { Candidate } from "@gameartcraft/contracts";
import {
  colorVariantErrorSchema,
  colorVariantErrors,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { ImageViewer } from "../../image-viewer/ui/image-viewer";

type Editing = Pick<
  CoreQueryUtils["editing"],
  "listColorVariants" | "colorVariantPreview"
>;
interface Props {
  editing: Editing;
  projectId: string;
  candidate: Candidate;
  renderApproval: (candidate: Candidate, png: string) => ReactNode;
  approvedCandidateIds?: ReadonlySet<string>;
}

function errorMessage(error: unknown, fallback: string) {
  const code = colorVariantErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? colorVariantErrors[code.data].message : fallback;
}

function SavedVariant({
  editing,
  projectId,
  candidate,
  renderApproval,
  approvedCandidateIds,
}: Props) {
  const preview = useQuery(
    editing.colorVariantPreview.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  return (
    <figure className="border-workbench-divider rounded-card space-y-2 border p-3">
      <figcaption>
        <p>
          Color Variant ·{" "}
          {approvedCandidateIds?.has(candidate.resultId) === true
            ? "Approved as Revision"
            : "Pending approval"}
        </p>
        <p className="text-caption break-all">Result: {candidate.imagePath}</p>
      </figcaption>
      {!preview.isFetchedAfterMount && (
        <output>Loading saved color variant…</output>
      )}
      {preview.isFetchedAfterMount && preview.isError && (
        <p role="alert">Saved color variant unavailable.</p>
      )}
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <>
          <ImageViewer
            width={candidate.width}
            height={candidate.height}
            src={preview.data}
            label="Saved color variant"
            canvasLabel="Saved color variant preview"
            identity={candidate.resultId}
          />
          {renderApproval(candidate, preview.data)}
        </>
      )}
    </figure>
  );
}

/** Saved results of one input; they stay approvable when it is read-only. */
export function SavedVariants(props: Props) {
  const { editing, projectId, candidate } = props;
  const list = useQuery(
    editing.listColorVariants.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  if (!list.isFetchedAfterMount) {
    return null;
  }
  if (list.isError) {
    return (
      <p role="alert">
        {errorMessage(list.error, "Saved color variants unavailable.")}
      </p>
    );
  }
  return list.data?.map((saved) => (
    <SavedVariant key={saved.resultId} {...props} candidate={saved} />
  ));
}
