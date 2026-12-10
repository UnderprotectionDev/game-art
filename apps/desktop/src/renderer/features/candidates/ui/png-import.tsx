import { importErrors, importErrorSchema } from "@gameartcraft/contracts";
import type { Candidate } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@gameartcraft/ui/components/card";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UploadIcon } from "lucide-react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";

type AssetsQueryUtils = Pick<
  CoreQueryUtils["assets"],
  "importPng" | "listImports" | "importedSourcePreview"
>;

function errorMessage(error: unknown, fallback: string) {
  const code = importErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? importErrors[code.data].message : fallback;
}

function prioritizeLatest(
  candidates: Candidate[],
  latestId: string | undefined
) {
  // The latest successful import is a derived presentation order, not a
  // second copy of the persisted Candidate list.
  if (latestId === undefined) {
    return candidates;
  }
  return [
    ...candidates.filter((candidate) => candidate.resultId === latestId),
    ...candidates.filter((candidate) => candidate.resultId !== latestId),
  ];
}

function ImportedCandidate({
  assets,
  projectId,
  candidate,
  tools,
  renderApproval,
  approved,
}: {
  assets: AssetsQueryUtils;
  projectId: string;
  candidate: Candidate;
  tools?: ReactNode;
  approved: boolean;
  renderApproval?: (png: string) => ReactNode;
}) {
  // Reopening the same Project must not show cached results before a new core
  // read, so every read below renders only once fetched after mount.
  const preview = useQuery(
    assets.importedSourcePreview.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      retry: false,
      networkMode: "always",
    })
  );
  return (
    <figure className="border-workbench-divider rounded-card min-w-0 space-y-2 border p-3">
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
        <PreviewWell src={preview.data} alt="Imported source preview" />
      )}
      <figcaption className="flex flex-col gap-2">
        <p className="text-caption text-workbench-muted-text">
          {candidate.width} × {candidate.height} px
        </p>
        <dl className="text-caption grid min-w-0 gap-1">
          <dt>Candidate ID</dt>
          <dd className="font-mono break-all">{candidate.resultId}</dd>
          <dt>Source ID</dt>
          <dd className="font-mono break-all">{candidate.sourceId}</dd>
          <dt>Saved immutable Source</dt>
          <dd className="font-mono break-all">{candidate.imagePath}</dd>
        </dl>
      </figcaption>
      {preview.isFetchedAfterMount &&
        preview.isSuccess &&
        renderApproval?.(preview.data)}
      {tools}
    </figure>
  );
}

export function PngImport({
  assets,
  projectId,
  choosePng,
  renderCandidateTools,
  renderCandidateApproval,
  approvedCandidateIds,
  onImported,
  renderLayout,
}: {
  assets: AssetsQueryUtils;
  projectId: string;
  choosePng: () => Promise<string | null>;
  renderCandidateTools?: (candidate: Candidate) => ReactNode;
  renderCandidateApproval?: (candidate: Candidate, png: string) => ReactNode;
  approvedCandidateIds?: ReadonlySet<string>;
  onImported?: () => void;
  renderLayout?: (action: ReactNode, candidates: ReactNode) => ReactNode;
}): ReactNode {
  const queries = useQueryClient();
  const input = { projectId };
  const list = assets.listImports.queryOptions({
    input,
    retry: false,
    networkMode: "always",
  });
  const imports = useQuery(list);
  const importPng = useMutation(
    assets.importPng.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({ queryKey: list.queryKey });
        onImported?.();
      },
    })
  );
  const chooser = useMutation({
    networkMode: "always",
    mutationFn: choosePng,
    onSuccess: (file) => {
      if (file !== null) {
        importPng.mutate(input);
      }
    },
  });
  const pending = chooser.isPending || importPng.isPending;
  const orderedCandidates = prioritizeLatest(
    imports.data ?? [],
    importPng.data?.resultId
  );
  const action = (
    <Button
      disabled={pending}
      onClick={() => {
        importPng.reset();
        chooser.mutate();
      }}
    >
      <UploadIcon aria-hidden="true" />
      Import PNG
    </Button>
  );
  const content = (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Imported candidates</h2>
        </CardTitle>
        <CardDescription>
          Import a single PNG for local editing. The original file is not
          changed and no AI connection is required.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!renderLayout && <div>{action}</div>}
        {importPng.isSuccess && typeof chooser.data === "string" && (
          <div className="text-caption min-w-0">
            <p>External file</p>
            <p className="font-mono break-all">{chooser.data}</p>
          </div>
        )}
        {pending && <output>Importing PNG…</output>}
        {chooser.isError && (
          <p role="alert">Could not select a PNG. Try again.</p>
        )}
        {importPng.isError && (
          <p role="alert">
            {errorMessage(
              importPng.error,
              "Could not import the PNG. Try again."
            )}
          </p>
        )}
        {!imports.isFetchedAfterMount && (
          <output>Reading saved imports…</output>
        )}
        {imports.isFetchedAfterMount && imports.isError && (
          <div className="flex flex-wrap items-center gap-2">
            <p role="alert">
              {errorMessage(
                imports.error,
                "Could not read saved imported candidates."
              )}
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                void imports.refetch();
              }}
            >
              Retry saved imports
            </Button>
          </div>
        )}
        {imports.isFetchedAfterMount &&
          imports.isSuccess &&
          imports.data.length === 0 && (
            <p className="text-caption text-workbench-muted-text">
              No imported candidates yet.
            </p>
          )}
        {imports.isFetchedAfterMount &&
          imports.isSuccess &&
          imports.data.length > 0 && (
            <div className="grid gap-3 xl:grid-cols-2">
              {orderedCandidates.map((candidate) => (
                <ImportedCandidate
                  key={candidate.resultId}
                  assets={assets}
                  projectId={projectId}
                  candidate={candidate}
                  tools={renderCandidateTools?.(candidate)}
                  approved={
                    approvedCandidateIds?.has(candidate.resultId) ?? false
                  }
                  renderApproval={(png): ReactNode =>
                    renderCandidateApproval?.(candidate, png)
                  }
                />
              ))}
            </div>
          )}
      </CardContent>
    </Card>
  );
  return renderLayout ? renderLayout(action, content) : content;
}
