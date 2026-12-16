import { exportDestinationSchema } from "@gameartcraft/contracts";
import type {
  ExportDestinationInput,
  ExportReceiptInput,
} from "@gameartcraft/contracts";

declare global {
  interface Window {
    gameArtCraftDesktop: {
      chooseExportDestination: (
        input: ExportDestinationInput
      ) => Promise<unknown>;
      showExportInFolder: (input: ExportReceiptInput) => Promise<boolean>;
      chooseExportPng: () => Promise<string | null>;
      chooseImportPng: () => Promise<string | null>;
      showProjectFolder: () => Promise<boolean>;
      chooseProjectFolder: () => Promise<string | null>;
      chooseCodexExecutable: () => Promise<boolean>;
    };
  }
}

export async function chooseCodexExecutable() {
  return await window.gameArtCraftDesktop.chooseCodexExecutable();
}

export async function chooseProjectFolder() {
  return await window.gameArtCraftDesktop.chooseProjectFolder();
}

export async function chooseImportPng() {
  return await window.gameArtCraftDesktop.chooseImportPng();
}

export async function chooseExportDestination(input: ExportDestinationInput) {
  const result =
    await window.gameArtCraftDesktop.chooseExportDestination(input);
  return result === null ? null : exportDestinationSchema.parse(result);
}

export async function showExportInFolder(input: ExportReceiptInput) {
  return await window.gameArtCraftDesktop.showExportInFolder(input);
}

export async function chooseExportPng() {
  return await window.gameArtCraftDesktop.chooseExportPng();
}

export async function showProjectFolder() {
  return await window.gameArtCraftDesktop.showProjectFolder();
}
