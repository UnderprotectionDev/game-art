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
import type { UseQueryResult } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { ArrowLeftIcon, UploadIcon } from "lucide-react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { revealDetail } from "./reveal-detail";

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
  approved,
  selected = false,
  externalFile,
  onOpen,
  onBack,
  renderTools,
  renderApproval,
}: {
  assets: AssetsQueryUtils;
  projectId: string;
  candidate: Candidate;
  approved: boolean;
  selected?: boolean;
  externalFile?: string;
  onOpen?: () => void;
  onBack?: () => void;
  renderTools?: () => ReactNode;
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
  const ready = preview.isFetchedAfterMount && preview.isSuccess;
  const status = (
    <Badge variant={approved ? "success" : "working-draft"}>
      {approved ? "Approved as Revision" : "Pending approval"}
    </Badge>
  );
  const image = (
    <>
      {!preview.isFetchedAfterMount && <output>Loading source preview…</output>}
      {preview.isFetchedAfterMount && preview.isError && (
        <p role="alert">
          Imported source preview unavailable. Check the saved project files.
        </p>
      )}
      {ready && (
        <PreviewWell
          src={preview.data}
          alt={selected ? "Imported source preview" : "Candidate thumbnail"}
          size={selected ? "large" : "default"}
          pixelated={candidate.width <= 128 && candidate.height <= 128}
          showTransparency
        />
      )}
    </>
  );
  const dimensions = (
    <p className="text-caption text-workbench-muted-text">
      {candidate.width} × {candidate.height} px
    </p>
  );
  if (!selected) {
    return (
      <article className="border-workbench-divider rounded-card min-w-0 space-y-2 border p-3">
        {image}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {status}
          {dimensions}
        </div>
        <p className="text-caption text-workbench-muted-text">
          Candidate {candidate.resultId.slice(0, 8)}
        </p>
        <Button
          variant="secondary"
          className="w-full"
          onClick={onOpen}
          aria-label={`Open candidate ${candidate.resultId}`}
        >
          Open candidate
        </Button>
      </article>
    );
  }
  return (
    <section aria-label="Selected candidate" className="min-w-0 space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="compact" onClick={onBack}>
            <ArrowLeftIcon aria-hidden="true" /> Back to candidates
          </Button>
          <h2
            ref={revealDetail}
            tabIndex={-1}
            className="text-heading-compact scroll-mt-36 font-semibold outline-none"
          >
            Candidate editor
          </h2>
          {status}
        </div>
      </header>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="border-workbench-divider rounded-card min-w-0 space-y-2 border p-3 lg:sticky lg:top-32">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Original Source</h3>
            {dimensions}
          </div>
          {image}
          {externalFile !== undefined && (
            <p className="text-label break-all">
              {externalFile.split(/[/\\]/u).at(-1)}
            </p>
          )}
          <details className="text-caption space-y-2">
            <summary className="cursor-pointer">Source details</summary>
            {externalFile !== undefined && (
              <div>
                <p>External file</p>
                <p className="font-mono break-all">{externalFile}</p>
              </div>
            )}
            <dl className="grid min-w-0 gap-1">
              <dt>Candidate ID</dt>
              <dd className="font-mono break-all">{candidate.resultId}</dd>
              <dt>Source ID</dt>
              <dd className="font-mono break-all">{candidate.sourceId}</dd>
              <dt>Saved immutable Source</dt>
              <dd className="font-mono break-all">{candidate.imagePath}</dd>
            </dl>
          </details>
          {ready && renderApproval?.(preview.data)}
        </div>
        <div className="border-workbench-divider rounded-card min-w-0 space-y-3 border p-3">
          {renderTools?.()}
        </div>
      </div>
    </section>
  );
}

function SavedImportsStatus({
  imports,
}: {
  imports: UseQueryResult<Candidate[]>;
}) {
  if (!imports.isFetchedAfterMount) {
    return <output>Reading saved imports…</output>;
  }
  if (imports.isError) {
    return (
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
    );
  }
  if (imports.isSuccess && imports.data.length === 0) {
    return (
      <p className="text-caption text-workbench-muted-text">
        No imported candidates yet.
      </p>
    );
  }
  return null;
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
  const selection = useCreateStore<{ resultId: string | null }>({
    resultId: null,
  });
  const selectedId = useSelector(selection, (state) => state.resultId);
  const select = (resultId: string | null) => {
    selection.setState(() => ({ resultId }));
  };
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
      onSuccess: async (candidate) => {
        await queries.invalidateQueries({ queryKey: list.queryKey });
        select(candidate.resultId);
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
  const selected = orderedCandidates.find(
    (candidate) => candidate.resultId === selectedId
  );
  const approved = (candidate: Candidate) =>
    approvedCandidateIds?.has(candidate.resultId) ?? false;
  const action = (
    <div className="min-w-0 space-y-1">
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
    </div>
  );
  const content = (
    <Card className={selected ? "overflow-visible" : undefined}>
      {!selected && (
        <CardHeader>
          <CardTitle>
            <h2>Imported candidates</h2>
          </CardTitle>
          <CardDescription>
            Choose a candidate to edit. Import PNG opens the new candidate
            directly.
          </CardDescription>
        </CardHeader>
      )}
      <CardContent className="flex flex-col gap-3">
        {!renderLayout && <div>{action}</div>}
        <SavedImportsStatus imports={imports} />
        {imports.isFetchedAfterMount &&
          imports.isSuccess &&
          imports.data.length > 0 &&
          (selected ? (
            <ImportedCandidate
              key={selected.resultId}
              assets={assets}
              projectId={projectId}
              candidate={selected}
              selected
              approved={approved(selected)}
              externalFile={
                importPng.data?.resultId === selected.resultId
                  ? (chooser.data ?? undefined)
                  : undefined
              }
              onBack={() => {
                select(null);
              }}
              renderTools={(): ReactNode => renderCandidateTools?.(selected)}
              renderApproval={(png): ReactNode =>
                renderCandidateApproval?.(selected, png)
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {orderedCandidates.map((candidate) => (
                <ImportedCandidate
                  key={candidate.resultId}
                  assets={assets}
                  projectId={projectId}
                  candidate={candidate}
                  approved={approved(candidate)}
                  onOpen={() => {
                    select(candidate.resultId);
                  }}
                />
              ))}
            </div>
          ))}
      </CardContent>
    </Card>
  );
  return renderLayout ? renderLayout(action, content) : content;
}
