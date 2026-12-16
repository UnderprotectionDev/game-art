import {
  exportInspectionErrors,
  exportInspectionErrorSchema,
  pngExportErrors,
  pngExportErrorSchema,
} from "@gameartcraft/contracts";
import type {
  ExportDestinationInput,
  ExportHistoryEntry,
  ExportReceiptInput,
  WritePngInput,
  WrittenPng,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";
import { shortId } from "../../editor/ui/workspace/editor-env";
import {
  HdDeliverySummary,
  sizeLabel,
} from "../../image-viewer/ui/hd-delivery-summary";
import type { HdDelivery } from "../../image-viewer/ui/hd-delivery-summary";
import { ExportFileViewer, exportSize } from "./components/export-file-viewer";

function errorCode(error: unknown): unknown {
  return error instanceof ORPCError ? error.code : undefined;
}

function ValidationSummary({ file, hd }: { file: WrittenPng; hd: boolean }) {
  const { alpha, blockFactor, paletteId } = file.validation;
  let transparency = "Alpha verified · Opaque";
  if (alpha.hasPartialAlpha) {
    transparency = "Partial alpha verified";
  } else if (alpha.hasTransparentPixels) {
    transparency = "Transparency verified";
  }
  return (
    <div className="space-y-1">
      <p>PNG validated at export</p>
      <ul className="text-caption space-y-1">
        <li>{exportSize(file.actualSize)} decoded</li>
        <li>{transparency}</li>
        {(!hd || blockFactor !== null) && (
          <li>
            {blockFactor === null
              ? "Integer scaling · Not applicable"
              : `${blockFactor} × ${blockFactor} RGBA blocks verified`}
          </li>
        )}
        {(!hd || paletteId !== null) && (
          <li>
            {paletteId === null
              ? "Palette Lock · Not applicable"
              : "Saved Palette Lock verified"}
          </li>
        )}
      </ul>
    </div>
  );
}

type ExportQueries = Pick<
  CoreQueryUtils["exports"],
  "list" | "writePng" | "openWrittenPng"
>;

export function RevisionExportBinding({
  exports,
  projectId,
  assetId,
  revisionId,
}: {
  exports: Pick<ExportQueries, "list">;
  projectId: string;
  assetId: string;
  revisionId: string;
}) {
  const history = useQuery(
    exports.list.queryOptions({
      input: { projectId, assetId },
      networkMode: "always",
      retry: false,
    })
  );
  const previous = history.data?.find(
    (entry) => entry.receipt.revision.revisionId === revisionId
  );
  return previous ? (
    <>
      Export {shortId("E", previous.receipt.exportId)} stays on{" "}
      {shortId("R", revisionId)}. ~/…/
      {previous.receipt.path.split(/[\\/]/u).at(-1)} is not rewritten.
    </>
  ) : (
    "Existing exports stay bound to their original Revision."
  );
}

function Receipt({
  entry,
  projectId,
  exports,
  showInFolder,
  hd = false,
}: {
  hd?: boolean;
  entry: ExportHistoryEntry;
  projectId: string;
  exports: ExportQueries;
  showInFolder: (input: ExportReceiptInput) => Promise<boolean>;
}) {
  const { receipt, replacedByExportId } = entry;
  const { hdResize } = receipt.validation;
  const isHd = hd || hdResize !== undefined;
  const reopen = useMutation({
    ...exports.openWrittenPng.mutationOptions(),
    networkMode: "always",
    gcTime: 0,
  });
  const reveal = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: showInFolder,
  });
  const reopenError = exportInspectionErrorSchema.safeParse(
    errorCode(reopen.error)
  );
  const input = { projectId, exportId: receipt.exportId };
  const verifiedContext =
    reopen.data?.matchesWrittenPng === true && replacedByExportId === null;
  return (
    <section
      aria-label={`Export ${receipt.exportId.slice(0, 8)}`}
      className="space-y-2"
    >
      <p className="font-semibold">Export {receipt.exportId.slice(0, 8)}</p>
      <p className="text-caption">
        Source Revision {receipt.revision.revisionId.slice(0, 8)}
      </p>
      <p className="text-caption font-mono break-all">{receipt.path}</p>
      {replacedByExportId !== null && (
        <p>Replaced by Export {replacedByExportId.slice(0, 8)} at this path.</p>
      )}
      {isHd && (
        <>
          <p>Source Size {sizeLabel(receipt.sourceSize)}</p>
          {receipt.targetSize && (
            <p>Target Size {sizeLabel(receipt.targetSize)}</p>
          )}
          {hdResize && <HdDeliverySummary recipe={hdResize} />}
        </>
      )}
      <ValidationSummary file={receipt} hd={isHd} />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={reopen.isPending}
          onClick={() => {
            reopen.mutate(input);
          }}
        >
          Open written PNG
        </Button>
        <Button
          variant="secondary"
          disabled={reveal.isPending}
          onClick={() => {
            reveal.mutate(input);
          }}
        >
          Show in Finder
        </Button>
      </div>
      {reveal.isError || reveal.data === false ? (
        <p role="alert">Could not show the PNG at this path.</p>
      ) : null}
      {reopen.isPending && <output>Reading exported PNG…</output>}
      {reopen.isError && (
        <p role="alert">
          {reopenError.success
            ? exportInspectionErrors[reopenError.data].message
            : "Could not open the written PNG. Try again."}
        </p>
      )}
      {reopen.isSuccess && (
        <>
          {!reopen.data.matchesWrittenPng && (
            <output>The file has changed since export.</output>
          )}
          <ExportFileViewer
            path={receipt.path}
            file={reopen.data}
            sourceSize={verifiedContext ? receipt.sourceSize : null}
            targetSize={verifiedContext ? receipt.targetSize : null}
            smooth={isHd}
          />
        </>
      )}
    </section>
  );
}

export function RevisionExport({
  exports,
  revision,
  assetId,
  size,
  hdDelivery,
  chooseDestination,
  showInFolder,
  compact = false,
  label = "Export PNG",
}: {
  exports: ExportQueries;
  revision: WritePngInput;
  assetId: string;
  size: WrittenPng["actualSize"];
  hdDelivery?: HdDelivery;
  chooseDestination: (input: ExportDestinationInput) => Promise<string | null>;
  showInFolder: (input: ExportReceiptInput) => Promise<boolean>;
  compact?: boolean | "primary";
  label?: string;
}) {
  const queries = useQueryClient();
  const history = useQuery(
    exports.list.queryOptions({
      input: { projectId: revision.projectId, assetId },
      networkMode: "always",
      retry: false,
      refetchOnMount: "always",
    })
  );
  const [latest, ...earlier] = history.data ?? [];
  const write = useMutation({
    ...exports.writePng.mutationOptions(),
    networkMode: "always",
    gcTime: 0,
    // A path can also have been used by another Asset in this Project.
    onSettled: async () => {
      await queries.invalidateQueries({ queryKey: exports.list.key() });
    },
  });
  const chooser = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: async (previousExportId?: string) =>
      await chooseDestination({ ...revision, previousExportId }),
    onSuccess: (selectionId) => {
      if (selectionId !== null) {
        write.mutate({ ...revision, selectionId });
      }
    },
  });
  const busy = chooser.isPending || write.isPending;
  const writeError = pngExportErrorSchema.safeParse(errorCode(write.error));
  const isHdReceipt = ({ receipt }: ExportHistoryEntry) =>
    hdDelivery !== undefined &&
    receipt.revision.revisionId === revision.revisionId;
  const exportButton = (
    <Button
      className="w-full"
      variant={compact === true ? "secondary" : "default"}
      disabled={busy}
      onClick={() => {
        chooser.mutate(undefined);
      }}
    >
      {label}
    </Button>
  );
  const feedback = (
    <>
      {chooser.isError && (
        <p role="alert">Could not choose a save location. Try again.</p>
      )}
      {write.isPending && <output>Writing and validating PNG…</output>}
      {write.isError && !chooser.isPending && (
        <p role="alert">
          {writeError.success
            ? pngExportErrors[writeError.data].message
            : "Could not export the PNG. Choose a save location to try again."}
        </p>
      )}
    </>
  );
  if (compact !== false) {
    return (
      <div className="approval-export">
        {exportButton}
        {feedback}
        {write.isSuccess && <output>PNG exported</output>}
      </div>
    );
  }
  return (
    <section aria-label="PNG export" className="space-y-3">
      {hdDelivery && (
        <div className="space-y-1" aria-label="HD Revision dimensions">
          <p>Source Size {sizeLabel(hdDelivery.sourceSize)}</p>
          <p>Target Size {sizeLabel(hdDelivery.targetSize)}</p>
          <p>Actual Size {sizeLabel(size)}</p>
          {hdDelivery.resize && (
            <HdDeliverySummary recipe={hdDelivery.resize} />
          )}
        </div>
      )}
      {exportButton}
      {feedback}
      {history.isError && (
        <p role="alert">
          Could not load PNG export receipts.{" "}
          <Button
            variant="secondary"
            onClick={() => {
              void history.refetch();
            }}
          >
            Retry
          </Button>
        </p>
      )}
      {latest !== undefined && (
        <>
          <h2 className="text-subhead font-semibold">Latest export</h2>
          {latest.receipt.revision.revisionId !== revision.revisionId && (
            <p>
              Selected Revision {revision.revisionId.slice(0, 8)} ·{" "}
              {exportSize(size)}
            </p>
          )}
          {/* Another Asset's export holds this path now. */}
          {latest.replacedByExportId === null && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                chooser.mutate(latest.receipt.exportId);
              }}
            >
              Re-export to this path
            </Button>
          )}
          <Receipt
            key={latest.receipt.exportId}
            entry={latest}
            hd={isHdReceipt(latest)}
            projectId={revision.projectId}
            exports={exports}
            showInFolder={showInFolder}
          />
        </>
      )}
      {earlier.length > 0 && (
        <details className="space-y-3">
          <summary className="cursor-pointer">
            Earlier exports ({earlier.length})
          </summary>
          {earlier.map((entry) => (
            <Receipt
              key={entry.receipt.exportId}
              entry={entry}
              hd={isHdReceipt(entry)}
              projectId={revision.projectId}
              exports={exports}
              showInFolder={showInFolder}
            />
          ))}
        </details>
      )}
    </section>
  );
}
