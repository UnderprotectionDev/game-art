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
import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useState } from "react";

import type { RevisionEntry } from "../../candidates/ui/import-session";
import type { ExportIntent, ExportQueries, Lens } from "./export-data";

/** Leads from one picture of a UI kit to the delivery of the whole kit. */
export interface KitLink {
  name: string;
  handleOpen: () => void;
}

export interface WorkspaceProps {
  orpc: ExportQueries;
  project: Project;
  entry: RevisionEntry;
  intent: ExportIntent;
  chooseDestination: (
    input: ExportDestinationInput
  ) => Promise<ExportDestination | null>;
  chooseGodotRoot: () => Promise<string | null>;
  showInFolder: (input: ExportReceiptInput) => Promise<boolean>;
  onBack: () => void;
  onViewRevision: (entry: RevisionEntry) => void;
  kit?: KitLink;
  /** The picture is a texture that repeats. */
  repeats?: boolean;
}

type Surface =
  | { kind: "prepare" | "history" | "replacement" }
  | { kind: "receipt"; exportId: string };
export type SaveAction =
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

export function destinationRequest(
  input: WritePngInput,
  assetName: string | null | undefined,
  revisionLabel: string,
  action: SaveAction
): ExportDestinationInput {
  const request = { ...input, revisionLabel };
  if (action.action === "previous") {
    return { ...request, previousExportId: action.previousExportId };
  }
  if (action.action === "retry") {
    return { ...request, retrySelectionId: action.retrySelectionId };
  }
  return {
    ...request,
    suggestedName: exportFileName(assetName, input.revisionId),
  };
}

export function writePngOptions(
  exports: Pick<ExportQueries["exports"], "list" | "writePng">,
  queryClient: QueryClient
) {
  return {
    ...exports.writePng.mutationOptions(),
    networkMode: "always",
    gcTime: 0,
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: exports.list.key() });
    },
  } as const;
}

export function errorCode(error: unknown): unknown {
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

function describeFailure(
  chooseFailed: boolean,
  writeFailed: boolean,
  writeError: unknown
) {
  const code = pngExportErrorSchema.safeParse(errorCode(writeError)).data;
  const verificationFailed = code === "VALIDATION_FAILED";
  let error: string | undefined;
  if (chooseFailed) {
    error = "Could not choose a save location. Try again.";
  } else if (writeFailed) {
    error =
      code === undefined
        ? "Could not export the PNG. Choose a save location to try again."
        : pngExportErrors[code].message;
  }
  return {
    error,
    verificationFailed,
    writeFailed: writeFailed && !verificationFailed,
    writeErrorCode: chooseFailed ? undefined : code,
  };
}

function useExportNavigation(
  exports: ExportQueries["exports"],
  input: WritePngInput,
  intent: WorkspaceProps["intent"],
  chooseDestination: WorkspaceProps["chooseDestination"],
  assetName: string | null | undefined,
  revisionLabel: string
) {
  const queryClient = useQueryClient();
  const [surface, setSurface] = useState<Surface>(
    intent.kind === "failed" || intent.kind === "godot"
      ? { kind: "prepare" }
      : intent
  );
  const [quickFailure, setQuickFailure] = useState(
    intent.kind === "failed" ? intent : undefined
  );
  const [destination, setDestination] = useState<ExportDestination>();
  const [attempted, setAttempted] = useState(quickFailure?.destination);
  const [lens, setLens] = useState<Lens>();
  const write = useMutation({
    ...writePngOptions(exports, queryClient),
    onSuccess: (receipt) => {
      setSurface({ kind: "receipt", exportId: receipt.exportId });
      setLens(undefined);
    },
  });
  const startWrite = (selection: ExportDestination) => {
    setAttempted(selection);
    setDestination(undefined);
    setSurface({ kind: "prepare" });
    setLens(undefined);
    setQuickFailure(undefined);
    write.mutate({ ...input, selectionId: selection.selectionId });
  };
  const choose = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: async (action: SaveAction) =>
      await chooseDestination(
        destinationRequest(input, assetName, revisionLabel, action)
      ),
    onMutate: () => {
      setQuickFailure((failed) => (failed?.destination ? failed : undefined));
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
    setQuickFailure(undefined);
    choose.reset();
    write.reset();
  };
  const chooseFailed =
    choose.isError ||
    (quickFailure !== undefined && quickFailure.destination === undefined);
  const writeError =
    write.error ?? (quickFailure?.destination && quickFailure.error);
  const writeFailed = write.isError || quickFailure?.destination !== undefined;
  const failure = describeFailure(chooseFailed, writeFailed, writeError);
  // Failed validation leaves the destination untouched: retry the same path.
  // Any other failure may be the folder itself, so Retry asks for a path.
  const retryPath =
    failure.verificationFailed && !chooseFailed ? attempted : undefined;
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
    setQuickFailure(undefined);
    write.reset();
    choose.mutate(action);
  };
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
    ...failure,
    retryPath: retryPath?.path,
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
    assetName,
    revisionLabel
  );
  // A finished delivery opens its receipt, which resets the PNG export.
  const delivering =
    useIsMutating({ mutationKey: exports.deliverToGodot.mutationKey() }) > 0;
  const history = useQuery(
    exports.list.queryOptions({
      input: { projectId, assetId },
      retry: false,
      networkMode: "always",
      refetchOnMount: "always",
    })
  );
  const entries = history.data?.entries ?? [];
  const [latest] = entries;
  const { written, surface } = navigation;
  const receipts =
    written && !receiptFor(entries, written.exportId)
      ? [
          { receipt: written, replacedByExportId: null, orderUnknown: false },
          ...entries,
        ]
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
    busy: navigation.busy || delivering,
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
