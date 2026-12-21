import { lstat } from "node:fs/promises";
import { basename, join } from "node:path";

import type {
  ExportDestination,
  ExportDestinationCheck,
  ExportDestinationInput,
  ExportReceiptInput,
  ExportReceiptDestination,
  ExportSaveFolder,
  WritePngInput,
  WritePngRequest,
} from "@gameartcraft/contracts";
import { app, dialog } from "electron";
import type { BrowserWindow } from "electron";

interface ExportDestinationBridge {
  getExportSaveFolder: (
    projectId: string,
    fallbackFolders: string[]
  ) => Promise<ExportSaveFolder | null>;
  checkExportDestination: (
    projectId: string,
    file: string
  ) => Promise<ExportDestinationCheck | null>;
  getExportReceipt: (
    input: ExportReceiptInput,
    verifyReplacement: boolean
  ) => Promise<ExportReceiptDestination | null>;
  reserveExport: (
    input: WritePngInput,
    retrySelectionId?: string
  ) => Promise<string | null>;
  getExportRetryDestination: (
    input: WritePngRequest
  ) => Promise<{ file: string; confirmedVersion: string | null } | null>;
  selectExportDestination: (
    id: string,
    file: string,
    confirmedVersion: string | null
  ) => Promise<boolean>;
}

async function fileVersion(file: string) {
  try {
    const stats = await lstat(file, { bigint: true });
    if (!stats.isFile()) {
      return null;
    }
    if (process.platform === "win32") {
      return [stats.size, stats.mtimeNs].join(":");
    }
    // Same nanosecond file version checked by Rust at publication.
    return [
      stats.dev,
      stats.ino,
      stats.size,
      stats.mtimeNs,
      stats.ctimeNs,
    ].join(":");
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error.code === "ENOENT" ||
        error.code === "EACCES" ||
        error.code === "EPERM")
    ) {
      return null;
    }
    throw error;
  }
}

export function createExportDestinationChooser(
  window: BrowserWindow,
  bridge: ExportDestinationBridge
) {
  let choosing = false;
  const pickFile = async (
    input: ExportDestinationInput
  ): Promise<{
    file: string;
    acceptedVersion: string | null | undefined;
    nativeConfirmed: boolean;
  } | null> => {
    if (input.retrySelectionId !== undefined) {
      const previous = await bridge.getExportRetryDestination({
        projectId: input.projectId,
        revisionId: input.revisionId,
        selectionId: input.retrySelectionId,
      });
      if (previous === null) {
        throw new Error("Export retry destination unavailable");
      }
      return {
        file: previous.file,
        acceptedVersion: previous.confirmedVersion,
        nativeConfirmed: false,
      };
    }
    if (input.previousExportId !== undefined) {
      const previous = await bridge.getExportReceipt(
        { projectId: input.projectId, exportId: input.previousExportId },
        true
      );
      if (previous === null) {
        throw new Error("Previous export receipt unavailable");
      }
      return {
        file: previous.path,
        acceptedVersion: previous.verifiedVersion,
        nativeConfirmed: false,
      };
    }
    const name =
      input.suggestedName ?? `revision-${input.revisionId.slice(0, 8)}.png`;
    const fallbackFolders = [app.getPath("desktop"), app.getPath("pictures")];
    /* oxlint-disable eslint/no-await-in-loop -- Each dialog depends on the choice from the previous dialog. */
    for (;;) {
      const folders = await bridge.getExportSaveFolder(
        input.projectId,
        fallbackFolders
      );
      if (folders === null) {
        throw new Error("No export save folder available outside the project");
      }
      const result = await dialog.showSaveDialog(window, {
        title: "Export PNG",
        defaultPath: join(folders.saveFolder, name),
        filters: [{ name: "PNG images", extensions: ["png"] }],
        properties: ["createDirectory"],
      });
      if (result.canceled || result.filePath === undefined) {
        return null;
      }
      const check = await bridge.checkExportDestination(
        input.projectId,
        result.filePath
      );
      if (
        check === null ||
        ("Err" in check && check.Err === "PROJECT_REQUIRED")
      ) {
        throw new Error("Core export destination unavailable");
      }
      if ("Err" in check && check.Err === "DESTINATION_INSIDE_PROJECT") {
        await dialog.showMessageBox(window, {
          type: "warning",
          title: "Choose a folder outside the project",
          message: `“${basename(folders.projectFolder) || folders.projectFolder}” is the project folder.`,
          detail: "Choose a location outside that folder to export your PNG.",
        });
        continue;
      }
      return {
        file: result.filePath,
        acceptedVersion: undefined,
        // The macOS save panel already asks before replacing an existing file.
        nativeConfirmed: process.platform === "darwin",
      };
    }
    /* oxlint-enable eslint/no-await-in-loop */
  };
  return async (
    input: ExportDestinationInput
  ): Promise<ExportDestination | null> => {
    if (choosing) {
      return null;
    }
    choosing = true;
    try {
      const revision = {
        projectId: input.projectId,
        revisionId: input.revisionId,
      };
      const initialId =
        input.retrySelectionId === undefined
          ? await bridge.reserveExport(revision)
          : undefined;
      if (initialId === null) {
        throw new Error("Core export destination unavailable");
      }
      const picked = await pickFile(input);
      if (picked === null) {
        return null;
      }
      const { file, acceptedVersion, nativeConfirmed } = picked;
      const confirmedVersion = await fileVersion(file);
      if (
        confirmedVersion !== null &&
        confirmedVersion !== acceptedVersion &&
        !nativeConfirmed
      ) {
        const label =
          input.revisionLabel ?? `Revision ${input.revisionId.slice(0, 8)}`;
        const confirmation = await dialog.showMessageBox(window, {
          type: "warning",
          title: "Replace PNG",
          message: `Replace “${basename(file)}”?`,
          detail: `Write ${label} to ${file}.`,
          buttons: ["Cancel", "Replace PNG"],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        });
        if (confirmation.response !== 1) {
          return null;
        }
      }
      const id =
        initialId ??
        (await bridge.reserveExport(revision, input.retrySelectionId));
      if (id === null) {
        throw new Error("Export retry destination unavailable");
      }
      if (!(await bridge.selectExportDestination(id, file, confirmedVersion))) {
        throw new Error("Core export destination unavailable");
      }
      return {
        selectionId: id,
        path: file,
        replacesExisting: confirmedVersion !== null,
      };
    } finally {
      choosing = false;
    }
  };
}
