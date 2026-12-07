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
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

type AssetsQueryUtils = CoreQueryUtils["assets"];

function errorMessage(error: unknown, fallback: string) {
  const code = importErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? importErrors[code.data].message : fallback;
}

function ImportedCandidate({
  assets,
  projectId,
  candidate,
}: {
  assets: AssetsQueryUtils;
  projectId: string;
  candidate: Candidate;
}) {
  const preview = useQuery(
    assets.importedSourcePreview.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      retry: false,
      gcTime: 0,
      networkMode: "always",
    })
  );
  return (
    <figure className="border-workbench-divider rounded-card min-w-0 space-y-2 border p-3">
      <Badge variant="working-draft">Pending approval</Badge>
      {!preview.isFetchedAfterMount && <output>Loading source preview…</output>}
      {preview.isFetchedAfterMount && preview.isError && (
        <p role="alert">
          Imported source preview unavailable. Check the saved project files.
        </p>
      )}
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <div className="bg-workbench-preview shadow-recessed rounded-card flex min-h-40 items-center justify-center overflow-hidden p-3">
          <img
            src={preview.data}
            alt="Imported source preview"
            className="h-40 max-w-full object-contain"
          />
        </div>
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
    </figure>
  );
}

export function PngImport({
  assets,
  projectId,
  choosePng,
}: {
  assets: AssetsQueryUtils;
  projectId: string;
  choosePng: () => Promise<string | null>;
}) {
  const queries = useQueryClient();
  const input = { projectId };
  const list = assets.listImports.queryOptions({
    input,
    retry: false,
    gcTime: 0,
    networkMode: "always",
  });
  const imports = useQuery(list);
  const importPng = useMutation(
    assets.importPng.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({ queryKey: list.queryKey });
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
  return (
    <Card>
      <CardHeader>
        <CardTitle>Imported candidates</CardTitle>
        <CardDescription>
          Import a single PNG for local editing. The original file is not
          changed and no AI connection is required.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div>
          <Button
            disabled={pending}
            onClick={() => {
              importPng.reset();
              chooser.mutate();
            }}
          >
            Import PNG
          </Button>
        </div>
        {chooser.data !== undefined && chooser.data !== null && (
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
              {imports.data.map((candidate) => (
                <ImportedCandidate
                  key={candidate.resultId}
                  assets={assets}
                  projectId={projectId}
                  candidate={candidate}
                />
              ))}
            </div>
          )}
      </CardContent>
    </Card>
  );
}
