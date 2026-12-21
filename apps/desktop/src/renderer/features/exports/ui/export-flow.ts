import {
  exportInspectionErrors,
  exportInspectionErrorSchema,
  pngExportErrors,
  pngExportErrorSchema,
} from "@gameartcraft/contracts";
import type {
  ExportDestination,
  ExportDestinationInput,
  ExportHistoryEntry,
  ExportReceiptInput,
  Project,
  WritePngInput,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import type { RevisionEntry } from "../../candidates/ui/import-session";
import type { ExportIntent, ExportQueries, Lens } from "./export-data";

export interface WorkspaceProps {
  orpc: ExportQueries;
  project: Project;
  entry: RevisionEntry;
  intent: ExportIntent;
  chooseDestination: (
    input: ExportDestinationInput
  ) => Promise<ExportDestination | null>;
  showInFolder: (input: ExportReceiptInput) => Promise<boolean>;
  onBack: () => void;
  onViewRevision: (entry: RevisionEntry) => void;
}

type Surface =
  | { kind: "prepare" | "history" | "replacement" }
  | { kind: "receipt"; exportId: string };
type SaveAction =
  | { action: "choose" | "export" }
  | { action: "previous"; previousExportId: string }
  | { action: "retry"; retrySelectionId: string };

/** A file name for the Save dialog: the Asset name as a lowercase slug. */
export function exportFileName(
  assetName: string | null | undefined,
  revisionId: string
) {
  const slug = (assetName ?? "")
    .toLocaleLowerCase("en")
    .replaceAll("ı", "i")
    .normalize("NFKD")
    .replaceAll(/\p{M}/gu, "")
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "")
    .slice(0, 80)
    .replace(/-+$/u, "");
  return `${slug === "" ? `revision-${revisionId.slice(0, 8)}` : slug}.png`;
}

function errorCode(error: unknown): unknown {
  return error instanceof ORPCError ? error.code : undefined;
}

function receiptFor(history: ExportHistoryEntry[], id: string) {
  return history.find(({ receipt }) => receipt.exportId === id);
}

function initialReceipt(
  surface: Surface,
  history: ExportHistoryEntry[],
  revisionId: string
) {
  if (surface.kind === "receipt") {
    return receiptFor(history, surface.exportId);
  }
  return surface.kind === "history"
    ? history.find(({ receipt }) => receipt.revision.revisionId === revisionId)
    : undefined;
}

function useExportNavigation(
  exports: ExportQueries["exports"],
  input: WritePngInput,
  intent: WorkspaceProps["intent"],
  chooseDestination: WorkspaceProps["chooseDestination"],
  suggestedName: string,
  revisionLabel: string
) {
  const queryClient = useQueryClient();
  const [surface, setSurface] = useState<Surface>({ kind: intent });
  const [destination, setDestination] = useState<ExportDestination>();
  const [attempted, setAttempted] = useState<ExportDestination>();
  const [lens, setLens] = useState<Lens>();
  const write = useMutation({
    ...exports.writePng.mutationOptions(),
    networkMode: "always",
    gcTime: 0,
    onSuccess: (receipt) => {
      setSurface({ kind: "receipt", exportId: receipt.exportId });
      setLens(undefined);
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: exports.list.key() });
    },
  });
  const startWrite = (selection: ExportDestination) => {
    setAttempted(selection);
    setDestination(undefined);
    setSurface({ kind: "prepare" });
    setLens(undefined);
    write.mutate({ ...input, selectionId: selection.selectionId });
  };
  const choose = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: async (action: SaveAction) => {
      const request = { ...input, revisionLabel };
      if (action.action === "previous") {
        return await chooseDestination({
          ...request,
          previousExportId: action.previousExportId,
        });
      }
      if (action.action === "retry") {
        return await chooseDestination({
          ...request,
          retrySelectionId: action.retrySelectionId,
        });
      }
      return await chooseDestination({ ...request, suggestedName });
    },
    onSuccess: (selection, { action }) => {
      if (selection === null) {
        return;
      }
      if (action === "export" || action === "retry") {
        startWrite(selection);
      } else {
        setDestination(selection);
        setSurface({ kind: action === "previous" ? "replacement" : "prepare" });
      }
    },
  });
  const navigate = (next: Surface) => {
    setSurface(next);
    setDestination(undefined);
    setAttempted(undefined);
    setLens(undefined);
    choose.reset();
    write.reset();
  };
  const code = pngExportErrorSchema.safeParse(errorCode(write.error));
  const writeErrorCode = code.success ? code.data : undefined;
  const verificationFailed = writeErrorCode === "VALIDATION_FAILED";
  // Failed validation leaves the destination untouched: retry the same path.
  // Any other failure may be the folder itself, so Retry asks for a path.
  const retryPath =
    verificationFailed && !choose.isError ? attempted : undefined;
  const save = () => {
    if (destination !== undefined) {
      startWrite(destination);
    } else if (retryPath === undefined) {
      choose.mutate({ action: "export" });
    } else {
      choose.mutate({
        action: "retry",
        retrySelectionId: retryPath.selectionId,
      });
    }
  };
  const selectPath = (action: SaveAction) => {
    write.reset();
    choose.mutate(action);
  };
  let error: string | undefined;
  if (choose.isError) {
    error = "Could not choose a save location. Try again.";
  } else if (write.isError) {
    error = code.success
      ? pngExportErrors[code.data].message
      : "Could not export the PNG. Choose a save location to try again.";
  }
  return {
    surface,
    destination,
    lens,
    setLens,
    navigate,
    save,
    selectPath,
    path: destination?.path ?? attempted?.path,
    writing: write.isPending,
    busy: write.isPending || choose.isPending,
    written: write.data,
    writeFailed: write.isError && !verificationFailed,
    writeErrorCode: choose.isError ? undefined : writeErrorCode,
    verificationFailed,
    retryPath: retryPath?.path,
    error,
  };
}

function useReceiptActions(
  exports: ExportQueries["exports"],
  showInFolder: WorkspaceProps["showInFolder"],
  input: ExportReceiptInput | undefined
) {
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
  const code = exportInspectionErrorSchema.safeParse(errorCode(reopen.error));
  let reopenError: string | undefined;
  if (reopen.isError) {
    reopenError = code.success
      ? exportInspectionErrors[code.data].message
      : "Could not open the written PNG. Try again.";
  }
  return {
    opened:
      reopen.variables?.exportId === input?.exportId ? reopen.data : undefined,
    reading: reopen.isPending,
    revealing: reveal.isPending,
    revealFailed: reveal.isError || reveal.data === false,
    reopenError,
    open: () => {
      if (input) {
        reopen.mutate(input);
      }
    },
    reveal: () => {
      if (input) {
        reveal.mutate(input);
      }
    },
    close: reopen.reset,
    reset: () => {
      reopen.reset();
      reveal.reset();
    },
  };
}

export function useExportFlow(
  {
    orpc: { exports },
    project: { id: projectId },
    entry: {
      assetName,
      approvedRevision: { assetId, revisionId },
    },
    intent,
    chooseDestination,
    showInFolder,
  }: WorkspaceProps,
  revisionLabel: string
) {
  const navigation = useExportNavigation(
    exports,
    { projectId, revisionId },
    intent,
    chooseDestination,
    exportFileName(assetName, revisionId),
    revisionLabel
  );
  const history = useQuery(
    exports.list.queryOptions({
      input: { projectId, assetId },
      retry: false,
      networkMode: "always",
      refetchOnMount: "always",
    })
  );
  const entries = history.data ?? [];
  const [latest] = entries;
  const { written, surface } = navigation;
  const receipts =
    written && !receiptFor(entries, written.exportId)
      ? [{ receipt: written, replacedByExportId: null }, ...entries]
      : entries;
  const recorded = initialReceipt(surface, receipts, revisionId);
  const isHistory =
    surface.kind === "history" || surface.kind === "replacement";
  const previous = isHistory && recorded === undefined ? latest : undefined;
  const exportId = recorded?.receipt.exportId ?? previous?.receipt.exportId;
  const file = useReceiptActions(
    exports,
    showInFolder,
    exportId === undefined ? undefined : { projectId, exportId }
  );
  const receipt =
    recorded ?? (file.opened === undefined ? undefined : previous);
  const comparison = file.opened === undefined ? previous : undefined;
  const replacementId = receipt?.replacedByExportId ?? null;
  return {
    ...navigation,
    file,
    receipts,
    history,
    receipt,
    comparison,
    replacementId,
    replacing: comparison !== undefined && surface.kind === "replacement",
    replacement:
      replacementId === null ? undefined : receiptFor(receipts, replacementId),
    returnToReceipt: () => {
      file.close();
      navigation.setLens(undefined);
    },
    openFile: () => {
      navigation.setLens("Image");
      file.open();
    },
    navigate: (next: Surface) => {
      file.reset();
      navigation.navigate(next);
    },
  };
}

export type ExportFlow = ReturnType<typeof useExportFlow>;
