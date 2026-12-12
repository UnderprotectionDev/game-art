import { lstat } from "node:fs/promises";
import { basename } from "node:path";

import type { WritePngInput } from "@gameartcraft/contracts";
import { dialog } from "electron";
import type { BrowserWindow } from "electron";

interface ExportDestinationBridge {
  reserveExport: (input: WritePngInput) => Promise<string | null>;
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
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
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
  return async (input: WritePngInput): Promise<string | null> => {
    if (choosing) {
      return null;
    }
    choosing = true;
    try {
      const id = await bridge.reserveExport(input);
      if (id === null) {
        throw new Error("Core export destination unavailable");
      }
      const result = await dialog.showSaveDialog(window, {
        title: "Export PNG",
        defaultPath: `revision-${input.revisionId.slice(0, 8)}.png`,
        filters: [{ name: "PNG images", extensions: ["png"] }],
        properties: ["createDirectory"],
      });
      const file = result.filePath;
      if (result.canceled || file === undefined) {
        return null;
      }
      const confirmedVersion = await fileVersion(file);
      if (confirmedVersion !== null) {
        const confirmation = await dialog.showMessageBox(window, {
          type: "warning",
          title: "Replace PNG",
          message: `Replace “${basename(file)}”?`,
          detail: "Exporting this Revision will replace the existing file.",
          buttons: ["Cancel", "Replace PNG"],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        });
        if (confirmation.response !== 1) {
          return null;
        }
      }
      if (!(await bridge.selectExportDestination(id, file, confirmedVersion))) {
        throw new Error("Core export destination unavailable");
      }
      return id;
    } finally {
      choosing = false;
    }
  };
}
