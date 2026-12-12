import type { Candidate, Gallery } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import { useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { AssetsQueryUtils } from "./import-session";

function CandidateStatus({
  approved,
  saved,
}: {
  approved: boolean;
  saved?: Gallery["candidates"][number];
}) {
  if (approved) {
    return <Badge variant="success">Approved as Revision</Badge>;
  }
  return (
    <Badge variant="working-draft">
      {saved?.sourceOnly === true
        ? "Original Source saved; not Palette Locked"
        : "Pending approval"}
    </Badge>
  );
}

export function CandidateDetails({
  candidate,
  preview,
  approved,
  saved,
  renderApproval,
  externalFile,
}: {
  candidate: Candidate;
  preview: UseQueryResult<string>;
  approved: boolean;
  saved?: Gallery["candidates"][number];
  renderApproval?: (png: string) => ReactNode;
  externalFile?: string;
}) {
  const label = saved ? "Saved Candidate preview" : "Imported source preview";
  const target = saved?.targetSize;
  return (
    <div className="min-w-0 space-y-3">
      <CandidateStatus approved={approved} saved={saved} />
      {!preview.isFetchedAfterMount && <output>Loading source preview…</output>}
      {preview.isFetchedAfterMount && preview.isError && (
        <p role="alert">{label} unavailable. Check the saved project files.</p>
      )}
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <PreviewWell
          src={preview.data}
          alt={label}
          pixelated={candidate.width <= 128 && candidate.height <= 128}
          showTransparency
        />
      )}
      <p className="text-caption text-workbench-muted-text">
        {target && (
          <>
            Target {target.width} × {target.height} px · Actual{" "}
          </>
        )}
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
          <dt>{saved ? "Saved result" : "Saved immutable Source"}</dt>
          <dd title={candidate.imagePath}>{candidate.imagePath}</dd>
          {saved && (
            <>
              <dt>Generation Record</dt>
              <dd title={candidate.recordPath}>{candidate.recordPath}</dd>
            </>
          )}
        </dl>
      </details>
      {preview.isFetchedAfterMount &&
        preview.isSuccess &&
        renderApproval?.(preview.data)}
    </div>
  );
}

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
    <CandidateDetails
      candidate={candidate}
      preview={preview}
      approved={approved}
      renderApproval={renderApproval}
      externalFile={externalFile}
    />
  );
}
