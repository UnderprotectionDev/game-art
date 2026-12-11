import type { Candidate } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { AssetsQueryUtils } from "./import-session";

export function CandidateDetail({
  assets,
  projectId,
  candidate,
  approved,
  renderApproval,
  externalFile,
}: {
  assets: AssetsQueryUtils;
  projectId: string;
  candidate: Candidate;
  approved: boolean;
  renderApproval?: (png: string) => ReactNode;
  externalFile?: string;
}) {
  const preview = useQuery(
    assets.importedSourcePreview.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  return (
    <div className="min-w-0 space-y-3">
      <Badge variant={approved ? "success" : "working-draft"}>
        {approved ? "Approved as Revision" : "Pending approval"}
      </Badge>
      {!preview.isFetchedAfterMount && <output>Loading source preview…</output>}
      {preview.isFetchedAfterMount && preview.isError && (
        <p role="alert">
          Imported source preview unavailable. Check the saved project files.
        </p>
      )}
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <PreviewWell
          src={preview.data}
          alt="Imported source preview"
          pixelated={candidate.width <= 128 && candidate.height <= 128}
          showTransparency
        />
      )}
      <p className="text-caption text-workbench-muted-text">
        {candidate.width} × {candidate.height} px
      </p>
      <details className="text-caption">
        <summary className="cursor-pointer">Source details</summary>
        <dl className="library-details pt-2">
          {externalFile !== undefined && (
            <>
              <dt>External file</dt>
              <dd>{externalFile}</dd>
            </>
          )}
          <dt>Candidate ID</dt>
          <dd title={candidate.resultId}>{candidate.resultId}</dd>
          <dt>Source ID</dt>
          <dd title={candidate.sourceId}>{candidate.sourceId}</dd>
          <dt>Saved immutable Source</dt>
          <dd title={candidate.imagePath}>{candidate.imagePath}</dd>
        </dl>
      </details>
      {preview.isFetchedAfterMount &&
        preview.isSuccess &&
        renderApproval?.(preview.data)}
    </div>
  );
}
