import type {
  ExportDestinationInput,
  ExportReceiptInput,
  Project,
  WrittenPng,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { toast } from "@gameartcraft/ui/components/sonner";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { plainPath } from "@gameartcraft/ui/lib/data-format";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { ComponentProps } from "react";

import { fileManager } from "../../../file-manager";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { sizeLabel } from "../../image-viewer/ui/hd-delivery-summary";
import { assetRevisions, fileName, revisionLabel } from "./export-data";
import type { ExportIntent, ExportQueries } from "./export-data";
import { destinationRequest, writePngOptions } from "./export-flow";
import type { SaveAction, WorkspaceProps } from "./export-flow";

const toastMs = 10_000;

function revealFailed() {
  toast.error("Could not show the PNG at this path.");
}

/** Callbacks belong to each `mutate` call, so closing the project mid-write
 * ends them. */
export function useQuickExport({
  exports,
  project,
  chooseDestination,
  showInFolder,
  onOpenPage,
  view,
}: Pick<WorkspaceProps, "chooseDestination" | "showInFolder"> & {
  exports: Pick<ExportQueries["exports"], "list" | "writePng">;
  project: Project;
  onOpenPage: (revisionId: string, intent: ExportIntent) => void;
  /** The workspace on screen. */
  view: string;
}) {
  const projectId = project.id;
  const choose = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: async (request: ExportDestinationInput) =>
      await chooseDestination(request),
  });
  const write = useMutation(writePngOptions(exports, useQueryClient()));
  const reveal = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: async (receipt: ExportReceiptInput) =>
      await showInFolder(receipt),
  });
  // Sonner replays open toasts to the next Toaster; these end with the project.
  useEffect(
    () => () => {
      toast.dismiss();
    },
    []
  );
  // The message belongs to the page it came from and would cover the next one.
  const message = useRef<string>(null);
  const shownView = useRef(view);
  useEffect(() => {
    if (shownView.current === view) {
      return;
    }
    shownView.current = view;
    if (message.current !== null) {
      toast.dismiss(message.current);
      message.current = null;
    }
  }, [view]);
  const notify = ({ exportId, path, actualSize, revision }: WrittenPng) => {
    message.current = exportId;
    toast.success(`Exported ${shortId("E", exportId)}`, {
      id: exportId,
      description: `${fileName(path)} · ${sizeLabel(actualSize)} · verified`,
      duration: toastMs,
      classNames: { toast: "flex-wrap" },
      action: (
        <div className="flex basis-full gap-2 pl-11">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              reveal.mutate(
                { projectId, exportId },
                {
                  onSuccess: (shown) => {
                    if (!shown) {
                      revealFailed();
                    }
                  },
                  onError: revealFailed,
                }
              );
            }}
          >
            Show in {fileManager}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              toast.dismiss(exportId);
              onOpenPage(revision.revisionId, { kind: "receipt", exportId });
            }}
          >
            View receipt
          </Button>
        </div>
      ),
    });
  };
  const pending = choose.isPending || write.isPending;
  const start = (
    { assetName, approvedRevision: { assetId, revisionId } }: RevisionEntry,
    action: SaveAction
  ) => {
    if (pending) {
      return;
    }
    const input = { projectId, revisionId };
    const label = revisionLabel(
      assetRevisions(project.generationRecords, assetId),
      revisionId
    );
    choose.mutate(destinationRequest(input, assetName, label, action), {
      onSuccess: (destination) => {
        if (destination === null) {
          return;
        }
        write.mutate(
          { ...input, selectionId: destination.selectionId },
          {
            onSuccess: notify,
            onError: (error) => {
              onOpenPage(revisionId, { kind: "failed", error, destination });
            },
          }
        );
      },
      onError: (error) => {
        onOpenPage(revisionId, { kind: "failed", error });
      },
    });
  };
  return {
    pending,
    writingRevisionId: write.isPending ? write.variables.revisionId : undefined,
    exportPng: (entry: RevisionEntry) => {
      start(entry, { action: "export" });
    },
    exportAgain: (entry: RevisionEntry, previousExportId: string) => {
      start(entry, { action: "previous", previousExportId });
    },
  };
}

type ButtonProps = Pick<
  ComponentProps<typeof Button>,
  "size" | "variant" | "children" | "className"
> & {
  quick: ReturnType<typeof useQuickExport>;
  entry: RevisionEntry;
};

export function QuickExportButton({
  quick,
  entry,
  children,
  ...props
}: ButtonProps) {
  const writing = quick.writingRevisionId === entry.approvedRevision.revisionId;
  return (
    <Button
      {...props}
      disabled={quick.pending}
      focusableWhenDisabled
      aria-busy={writing}
      onClick={() => {
        quick.exportPng(entry);
      }}
    >
      {writing ? (
        <>
          <Spinner aria-hidden="true" />
          Writing PNG…
        </>
      ) : (
        children
      )}
    </Button>
  );
}

export function ExportAgainButton({
  quick,
  entry,
  previous,
}: Omit<ButtonProps, "size" | "children"> & {
  previous: Pick<WrittenPng, "exportId" | "path">;
}) {
  return (
    <Button
      variant="secondary"
      size="compact"
      className="min-w-0"
      title={plainPath(previous.path)}
      disabled={quick.pending}
      focusableWhenDisabled
      onClick={() => {
        quick.exportAgain(entry, previous.exportId);
      }}
    >
      <span className="truncate">
        Export again to {fileName(previous.path)}
      </span>
    </Button>
  );
}
