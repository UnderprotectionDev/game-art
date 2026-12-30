import {
  appCommandSchema,
  exportDestinationSchema,
  recentProjectSchema,
} from "@gameartcraft/contracts";
import type {
  AppCommand,
  ExportDestinationInput,
  ExportReceiptInput,
  GodotDeliveryInput,
  GodotUiKitFileInput,
  JobNotice,
} from "@gameartcraft/contracts";
import { z } from "zod";

declare global {
  interface Window {
    gameArtCraftDesktop: {
      chooseExportDestination: (
        input: ExportDestinationInput
      ) => Promise<unknown>;
      showExportInFolder: (input: ExportReceiptInput) => Promise<boolean>;
      showGodotDelivery: (input: GodotDeliveryInput) => Promise<boolean>;
      openGodotUiKitPicture: (input: GodotUiKitFileInput) => Promise<boolean>;
      chooseExportPng: () => Promise<string | null>;
      chooseGodotRoot: () => Promise<string | null>;
      chooseImportPng: () => Promise<string | null>;
      dropImportPng: (file: File) => Promise<string | null>;
      showProjectFolder: () => Promise<boolean>;
      chooseProjectFolder: () => Promise<string | null>;
      selectProjectFolder: (folder: string) => Promise<string | null>;
      recentProjects: () => Promise<unknown>;
      forgetRecentProject: (folder: string) => Promise<unknown>;
      notifyJobFinished: (notice: JobNotice) => Promise<boolean>;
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

/** Reselects a folder that main already trusts: a recent project or the one
 * the native dialog returned last. */
export async function selectProjectFolder(folder: string) {
  return await window.gameArtCraftDesktop.selectProjectFolder(folder);
}

const recentProjectsSchema = z.array(recentProjectSchema);

export async function recentProjects() {
  return recentProjectsSchema.parse(
    await window.gameArtCraftDesktop.recentProjects()
  );
}

export async function forgetRecentProject(folder: string) {
  return recentProjectsSchema.parse(
    await window.gameArtCraftDesktop.forgetRecentProject(folder)
  );
}

const commandMessageSchema = z.object({
  type: z.literal("app:command"),
  command: appCommandSchema,
});

/** Native menu items arrive here and run the action the window offers. */
export function subscribeToAppCommands(run: (command: AppCommand) => void) {
  const receive = (event: MessageEvent<unknown>) => {
    if (event.source !== window) {
      return;
    }
    const message = commandMessageSchema.safeParse(event.data);
    if (message.success) {
      run(message.data.command);
    }
  };
  window.addEventListener("message", receive);
  return () => {
    window.removeEventListener("message", receive);
  };
}

export async function chooseImportPng(dropped?: File) {
  return dropped === undefined
    ? await window.gameArtCraftDesktop.chooseImportPng()
    : await window.gameArtCraftDesktop.dropImportPng(dropped);
}

export async function chooseExportDestination(input: ExportDestinationInput) {
  const result =
    await window.gameArtCraftDesktop.chooseExportDestination(input);
  return result === null ? null : exportDestinationSchema.parse(result);
}

export async function showExportInFolder(input: ExportReceiptInput) {
  return await window.gameArtCraftDesktop.showExportInFolder(input);
}

export async function showGodotDelivery(input: GodotDeliveryInput) {
  return await window.gameArtCraftDesktop.showGodotDelivery(input);
}

/** Opens the delivered PNG of a piece. False when it is not the file the
 * manifest lists. */
export async function openGodotUiKitPicture(input: GodotUiKitFileInput) {
  return await window.gameArtCraftDesktop.openGodotUiKitPicture(input);
}

export async function chooseExportPng() {
  return await window.gameArtCraftDesktop.chooseExportPng();
}

export async function chooseGodotRoot() {
  return await window.gameArtCraftDesktop.chooseGodotRoot();
}

/** Main shows it only while the user is in another app. */
export async function notifyJobFinished(notice: JobNotice) {
  return await window.gameArtCraftDesktop.notifyJobFinished(notice);
}

export async function showProjectFolder() {
  return await window.gameArtCraftDesktop.showProjectFolder();
}
