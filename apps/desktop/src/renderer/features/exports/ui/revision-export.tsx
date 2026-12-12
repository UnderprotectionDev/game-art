import {
  exportInspectionErrors,
  exportInspectionErrorSchema,
  pngExportErrors,
  pngExportErrorSchema,
} from "@gameartcraft/contracts";
import type { WritePngInput, WrittenPng } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";
import { ExportFileViewer, exportSize } from "./export-file-viewer";

function errorCode(error: unknown): unknown {
  return error instanceof ORPCError ? error.code : undefined;
}

function ValidationSummary({ file }: { file: WrittenPng }) {
  const { alpha, blockFactor, paletteId } = file.validation;
  let transparency = "Alpha verified · Opaque";
  if (alpha.hasPartialAlpha) {
    transparency = "Partial alpha verified";
  } else if (alpha.hasTransparentPixels) {
    transparency = "Transparency verified";
  }
  return (
    <div className="space-y-1">
      <output>PNG validated</output>
      <ul className="text-caption space-y-1">
        <li>{exportSize(file.actualSize)} decoded</li>
        <li>{transparency}</li>
        <li>
          {blockFactor === null
            ? "Integer scaling · Not applicable"
            : `${blockFactor} × ${blockFactor} RGBA blocks verified`}
        </li>
        <li>
          {paletteId === null
            ? "Palette Lock · Not applicable"
            : "Saved Palette Lock verified"}
        </li>
      </ul>
    </div>
  );
}

export function RevisionExport({
  exports,
  revision,
  chooseDestination,
}: {
  exports: Pick<CoreQueryUtils["exports"], "writePng" | "openWrittenPng">;
  revision: WritePngInput;
  chooseDestination: (input: WritePngInput) => Promise<string | null>;
}) {
  const reopen = useMutation({
    ...exports.openWrittenPng.mutationOptions(),
    networkMode: "always",
    gcTime: 0,
  });
  const write = useMutation({
    ...exports.writePng.mutationOptions(),
    networkMode: "always",
    gcTime: 0,
  });
  const chooser = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: async () => await chooseDestination(revision),
    onSuccess: (selectionId) => {
      if (selectionId !== null) {
        reopen.reset();
        write.mutate({ ...revision, selectionId });
      }
    },
  });
  const writeError = pngExportErrorSchema.safeParse(errorCode(write.error));
  const reopenError = exportInspectionErrorSchema.safeParse(
    errorCode(reopen.error)
  );
  return (
    <section aria-label="PNG export" className="space-y-2">
      <Button
        className="w-full"
        disabled={chooser.isPending || write.isPending || reopen.isPending}
        onClick={() => {
          chooser.mutate();
        }}
      >
        Export PNG
      </Button>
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
      {write.isSuccess && (
        <>
          <ValidationSummary file={write.data} />
          {!reopen.isSuccess && (
            <p className="text-caption font-mono break-all">
              {write.data.path}
            </p>
          )}
          <Button
            variant="secondary"
            disabled={reopen.isPending || chooser.isPending}
            onClick={() => {
              reopen.mutate(write.variables);
            }}
          >
            Open written PNG
          </Button>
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
                path={write.data.path}
                file={reopen.data}
                sourceSize={
                  reopen.data.matchesWrittenPng ? write.data.sourceSize : null
                }
                targetSize={
                  reopen.data.matchesWrittenPng ? write.data.targetSize : null
                }
              />
            </>
          )}
        </>
      )}
    </section>
  );
}
