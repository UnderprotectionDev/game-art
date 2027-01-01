import { randomUUID } from "node:crypto";

import {
  exportDialogRequestSchema,
  godotDeliveryPathRequestSchema,
  godotUiKitPictureRequestSchema,
} from "@gameartcraft/contracts";
import type {
  ImportInspectionResult,
  ImportResult,
  OpenedProject,
  ProjectResult,
  ProjectChange,
} from "@gameartcraft/contracts";
import { RPCHandler } from "@orpc/server/message-port";

import { createExportSelection } from "./export-selection";
import { withFreeSpace } from "./free-space";
import { createGodotTarget } from "./godot-target";
import { createRouter, projectWasClosed } from "./ipc/router";
import { loadCore } from "./native";

const [appVersion, directory, appData] = process.argv.slice(-3);
if (!appVersion || !directory || !appData) {
  throw new Error("Missing core worker configuration");
}
const core = loadCore(directory, appData);
let selectedExecutable: string | undefined;
let selectedProjectFolder: string | undefined;
let shuttingDown = false;
const projectFolder = async () => {
  const project = await core.currentProjectIdentity();
  return project?.folder ?? null;
};
// Each action owns a separate single-use selection. Closing a project or
// choosing again invalidates any in-flight lookup of the previous project.
function createPathSelection() {
  let selected:
    | {
        file: string;
        projectId: string;
        selectionId: string;
        hash?: string;
        busy: boolean;
      }
    | undefined;
  let version = 0;
  const clear = () => {
    selected = undefined;
    version += 1;
  };
  return {
    clear,
    discard(projectId: string) {
      if (selected?.projectId === projectId && !selected.busy) {
        clear();
      }
    },
    async inspect(
      projectId: string,
      run: (
        file: string,
        selectionId: string
      ) => Promise<ImportInspectionResult>
    ): Promise<ImportInspectionResult> {
      const current = selected;
      if (current?.projectId !== projectId || current.busy) {
        return { Err: "FILE_REQUIRED" };
      }
      current.busy = true;
      current.hash = undefined;
      current.selectionId = randomUUID();
      try {
        const result = await run(current.file, current.selectionId);
        if (current !== selected) {
          return { Err: "FILE_REQUIRED" };
        }
        if ("Ok" in result) {
          current.hash = result.Ok.sha256;
        }
        return result;
      } finally {
        current.busy = false;
      }
    },
    /** Publishes only the previewed selection; a failed copy stays retryable. */
    async publish(
      input: { projectId: string; selectionId: string },
      run: (file: string, hash: string) => Promise<ImportResult>
    ): Promise<ImportResult> {
      const current = selected;
      if (
        current?.projectId !== input.projectId ||
        current.selectionId !== input.selectionId ||
        current.hash === undefined ||
        current.busy
      ) {
        return { Err: "FILE_REQUIRED" };
      }
      current.busy = true;
      try {
        const result = await run(current.file, current.hash);
        if (
          current === selected &&
          ("Ok" in result ||
            (result.Err !== "COPY_FAILED" && result.Err !== "ACTION_CONFLICT"))
        ) {
          clear();
        }
        return result;
      } finally {
        current.busy = false;
      }
    },
    current: () => selected,
    consume() {
      const value = selected;
      clear();
      return value;
    },
    async select(file: string) {
      clear();
      const selectingVersion = version;
      const project = await core.currentProjectIdentity();
      if (project === null || selectingVersion !== version || shuttingDown) {
        return false;
      }
      selected = {
        file,
        projectId: project.id,
        selectionId: randomUUID(),
        busy: false,
      };
      return true;
    },
  };
}

/** Main lists recent folders and enables menu items from this. */
function reportProject(project: OpenedProject | null) {
  const message: ProjectChange = {
    type: "project:changed",
    project: project && { name: project.name, folder: project.folder },
  };
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Electron's parentPort takes only a message.
  process.parentPort.postMessage(message);
}
function reportOpened(result: ProjectResult) {
  if ("Ok" in result) {
    reportProject(result.Ok);
  }
  return result;
}
const importSelection = createPathSelection();
const exportSelection = createPathSelection();
const godotSelection = createPathSelection();
const destinationSelection = createExportSelection(
  async (projectId) => {
    const project = await core.currentProjectIdentity();
    return !shuttingDown && project?.id === projectId;
  },
  async (input, verifyReplacement) =>
    shuttingDown ? null : await core.getExportReceipt(input, verifyReplacement)
);

async function readExportDialog(
  request: ReturnType<typeof exportDialogRequestSchema.parse>
) {
  if (request.type === "export:save-folder") {
    return await core.getExportSaveFolder(
      request.projectId,
      request.fallbackFolders
    );
  }
  return await core.checkExportDestination(request.projectId, request.file);
}

const handler = new RPCHandler(
  createRouter(
    appVersion,
    core.coreVersion,
    {
      enabled: () => core.codexEnabled(),
      setEnabled: async (value) => await core.setCodexEnabled(value),
      diagnose: async () => await core.diagnoseCodex(selectedExecutable),
      current: () => core.currentDiagnosis(),
    },
    {
      inspectFolder: async () =>
        shuttingDown || selectedProjectFolder === undefined
          ? { Err: "FOLDER_REQUIRED" }
          : await core.inspectFolder(selectedProjectFolder),
      create: async (name) =>
        shuttingDown || selectedProjectFolder === undefined
          ? { Err: "FOLDER_REQUIRED" }
          : reportOpened(await core.createProject(selectedProjectFolder, name)),
      current: async () => await core.currentProject(),
      open: async () =>
        shuttingDown || selectedProjectFolder === undefined
          ? { Err: "FOLDER_REQUIRED" }
          : reportOpened(await core.openProject(selectedProjectFolder)),
      close: async () => {
        importSelection.clear();
        exportSelection.clear();
        godotSelection.clear();
        destinationSelection.clear();
        selectedProjectFolder = undefined;
        try {
          const result = await core.closeProject();
          if (projectWasClosed(result)) {
            reportProject(null);
          }
          return result;
        } finally {
          importSelection.clear();
          exportSelection.clear();
          godotSelection.clear();
          destinationSelection.clear();
        }
      },
    },
    {
      start: async (input) =>
        shuttingDown ? { Err: "PROJECT_REQUIRED" } : await core.startJob(input),
      cancel: async (input) => await core.cancelJob(input),
      retry: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.retrySlot(input),
      usageLimit: async () => await core.usageLimit(),
      recheckUsageLimit: async () =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.recheckUsageLimit(),
      continueAfterLimit: async (projectId) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.continueAfterLimit(projectId),
      preview: async (input) => await core.previewCandidate(input),
      clipPreview: async (input) => await core.previewClip(input),
      editClipReview: async (input) => await core.editClipReview(input),
      referencePreview: async (input) => await core.previewReference(input),
      list: async (projectId) => await core.listJobs(projectId),
      journal: async (projectId) => await core.journalStatus(projectId),
      setJournalAside: async (projectId) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.setJournalAside(projectId),
    },
    {
      approvedRevisionPreview: async (input) =>
        shuttingDown ? null : await core.previewApprovedRevision(input),
      approve: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.approveCandidate(input),
      inspectImport: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await importSelection.inspect(
              input.projectId,
              async (file, selectionId) =>
                await core.inspectImport(input, file, selectionId)
            ),
      discardImport(input) {
        importSelection.discard(input.projectId);
        return null;
      },
      importPng: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await importSelection.publish(
              input,
              async (file, hash) =>
                await core.importPng(
                  {
                    projectId: input.projectId,
                    artType: input.artType,
                    targetSize: input.targetSize,
                  },
                  file,
                  hash,
                  input.actionId
                )
            ),
      discardCandidates: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.discardCandidates(input),
      restoreDiscarded: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.restoreDiscarded(input),
      listImports: async (input) => await core.listImports(input),
      importedSourcePreview: async (input) =>
        await core.importedSourcePreview(input),
    },
    {
      saveStyleProfile: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.saveStyleProfile(input),
      getStyleProfile: async (input) => await core.getStyleProfile(input),
      savePalette: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.savePalette(input),
      listPalettes: async (input) => await core.listPalettes(input),
    },
    {
      inspectBackground: async (input) => await core.inspectBackground(input),
      applyBackground: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyBackground(input),
      previewBackgroundCutout: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.previewBackgroundCutout(input),
      previewAlphaThreshold: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.previewAlphaThreshold(input),
      applyAlphaThreshold: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyAlphaThreshold(input),
      listBackgroundResults: async (input) =>
        await core.listBackgroundResults(input),
      backgroundPreview: async (input) => await core.backgroundPreview(input),
      previewCleanup: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.previewCleanup(input),
      undoCleanup: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.undoCleanup(input),
      applyCleanup: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyCleanup(input),
      listCleanupResults: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.listCleanupResults(input),
      previewColorVariant: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.previewColorVariant(input),
      applyColorVariant: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyColorVariant(input),
      listColorVariants: async (input) => await core.listColorVariants(input),
      colorVariantPreview: async (input) =>
        await core.colorVariantPreview(input),
      inspectPixelGrid: async (input) => await core.inspectPixelGrid(input),
      gridInputPreview: async (input) => await core.gridInputPreview(input),
      previewPixelGrid: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.previewPixelGrid(input),
      applyPixelGrid: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyPixelGrid(input),
      listPixelGridResults: async (input) =>
        await core.listPixelGridResults(input),
      applyHdResize: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyHdResize(input),
      hdResizePreview: async (input) => await core.hdResizePreview(input),
      applyIntegerScale: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyIntegerScale(input),
      listIntegerScaleResults: async (input) =>
        await core.listIntegerScaleResults(input),
      previewScaleRemoval: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.previewScaleRemoval(input),
      removeIntegerScale: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.removeIntegerScale(input),
      integerScalePreview: async (input) =>
        await core.integerScalePreview(input),
      pixelGridPreview: async (input) => await core.pixelGridPreview(input),
      previewPaletteRemap: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.previewPaletteRemap(input),
      applyPaletteRemap: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyPaletteRemap(input),
      listPaletteRemapResults: async (input) =>
        await core.listPaletteRemapResults(input),
      paletteRemapPreview: async (input) =>
        await core.paletteRemapPreview(input),
      applyPaletteLock: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.applyPaletteLock(input),
      listPaletteLockResults: async (input) =>
        await core.listPaletteLockResults(input),
      paletteLockPreview: async (input) => await core.paletteLockPreview(input),
    },
    {
      async inspectPng(input) {
        const selected = exportSelection.consume();
        if (shuttingDown) {
          return { Err: "PROJECT_REQUIRED" };
        }
        if (selected === undefined || selected.projectId !== input.projectId) {
          return { Err: "FILE_REQUIRED" };
        }
        return await core.inspectExportPng(input, selected.file);
      },
      async writePng(input) {
        if (shuttingDown) {
          return { Err: "PROJECT_REQUIRED" };
        }
        return await destinationSelection.write(
          input,
          async (revision, file, version) =>
            await core.writeExportPng(revision, file, version)
        );
      },
      async preparePng(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.prepareExportPng(input);
      },
      async list(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.listExports(input);
      },
      async openWrittenPng(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.openWrittenPng(input);
      },
      async godotTarget(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.godotTarget(input);
      },
      ...createGodotTarget(godotSelection, core, () => shuttingDown),
      async godotClip(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.godotClip(input);
      },
      async startGodotClip(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.startGodotClip(input);
      },
      async advanceGodotClip(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.advanceGodotClip(input);
      },
      async returnGodotClip(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.returnGodotClip(input);
      },
      async recordGodotCheck(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.recordGodotCheck(input);
      },
      async godotClipSet(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.godotClipSet(input);
      },
      async startGodotClipSet(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.startGodotClipSet(input);
      },
      async advanceGodotClipSet(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.advanceGodotClipSet(input);
      },
      async returnGodotClipSet(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.returnGodotClipSet(input);
      },
      async recordGodotClipSetCheck(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.recordGodotClipSetCheck(input);
      },
      async godotTileset(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.godotTileset(input);
      },
      async godotTilesetPicture(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.godotTilesetPicture(input);
      },
      async startGodotTileset(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.startGodotTileset(input);
      },
      async advanceGodotTileset(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.advanceGodotTileset(input);
      },
      async returnGodotTileset(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.returnGodotTileset(input);
      },
      async recordGodotTilesetCheck(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.recordGodotTilesetCheck(input);
      },
      async sentTilesets(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.sentTilesets(input);
      },
      async godotUiKit(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.godotUiKit(input);
      },
      async startGodotUiKit(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.startGodotUiKit(input);
      },
      async advanceGodotUiKit(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.advanceGodotUiKit(input);
      },
      async returnGodotUiKit(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.returnGodotUiKit(input);
      },
      async planGodotDelivery(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.planGodotDelivery(input);
      },
      async deliverToGodot(input) {
        return shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.deliverToGodot(input);
      },
    },
    {
      catalogNeedsRebuild: async (input) =>
        await core.catalogNeedsRebuild(input),
      list: async (input) => await core.listGallery(input),
      saveAssetTags: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.saveAssetTags(input),
      preview: async (input) => await core.galleryPreview(input),
      record: async (input) => await core.inspectLibraryRecord(input),
    },
    {
      renameAsset: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.renameAsset(input),
      setAside: async (input) => await core.listSetAside(input),
      saveSetAside: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.saveSetAside(input),
    },
    {
      list: async (input) => await core.listClips(input),
      open: async (input) => await core.openClip(input),
      edit: async (input) =>
        shuttingDown ? { Err: "PROJECT_REQUIRED" } : await core.editClip(input),
      approve: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.approveClip(input),
      spriteSheet: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.spriteSheet(input),
    },
    {
      list: async (input) => await core.listTilesets(input),
      cover: async (input) => await core.coverTileset(input),
      inspect: async (input) => await core.inspectTileset(input),
      derive: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await withFreeSpace(await core.deriveTileset(input), projectFolder),
      approve: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.approveTileset(input),
      drawTerrain: async (input) => await core.drawTerrain(input, randomUUID()),
      buildTerrain: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await withFreeSpace(await core.buildTerrain(input), projectFolder),
      terrainSource: async (input) => await core.terrainSource(input),
    },
    {
      list: async (input) => await core.listCharacters(input),
      link: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.linkCharacterAsset(input),
      unlink: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.unlinkCharacterAsset(input),
      views: async (input) => await core.characterViews(input),
      viewPreview: async (input) => await core.viewPreview(input),
      approveView: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.approveView(input),
      rejectView: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.rejectView(input),
      clips: async (input) => await core.characterClips(input),
      approveClip: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.approveDirectionClip(input),
      rejectClip: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.rejectDirectionClip(input),
      previewMatch: async (input) => await core.previewClipMatch(input),
      saveMatch: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.saveClipMatch(input),
    },
    {
      listSets: async (input) => await core.listReferenceSets(input),
      saveSet: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.saveReferenceSet(input),
      deleteSet: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.deleteReferenceSet(input),
      checks: async (input) => await core.listReferenceChecks(input),
      answerCheck: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.answerReferenceCheck(input),
    },
    {
      margins: async (input) => await core.readNineSliceMargins(input),
      saveMargins: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.saveNineSliceMargins(input),
      drawNineSlice: async (input) => await core.drawNineSlice(input),
    },
    {
      sendPreview: async (input) => await core.previewVfxSend(input),
      candidates: async (input) => await core.listVfxCandidates(input),
      open: async (input) => await core.openVfxEffect(input),
      previewEdit: async (input) => await core.previewVfxEdit(input),
      saveEdit: async (input) =>
        shuttingDown
          ? { Err: "PROJECT_REQUIRED" }
          : await core.saveVfxEdit(input),
    }
  )
);
function selection(message: unknown, type: string, key: string): string | null {
  if (
    typeof message === "object" &&
    message !== null &&
    "type" in message &&
    message.type === type
  ) {
    const value: unknown = Reflect.get(message, key);
    if (typeof value === "string") {
      return value;
    }
  }
  return null;
}

process.parentPort.on("message", (event) => {
  const message: unknown = event.data;
  if (message === "shutdown") {
    shuttingDown = true;
    importSelection.clear();
    exportSelection.clear();
    godotSelection.clear();
    destinationSelection.clear();
    const [reply] = event.ports;
    void (async () => {
      try {
        const result = await core.closeProject();
        try {
          if (!(await core.waitForClosedProjects())) {
            console.warn("Project lease drain timed out during shutdown");
          }
        } catch (error) {
          console.warn("Project lease drain failed during shutdown", {
            name: error instanceof Error ? error.name : "Unknown",
          });
        }
        reply?.postMessage(result, []);
      } catch {
        reply?.postMessage({ Err: "WORKER_SHUTDOWN_UNCONFIRMED" }, []);
      } finally {
        reply?.close();
      }
    })();
    return;
  }
  if (shuttingDown) {
    return;
  }
  if (message === "shutdown:impact") {
    const [reply] = event.ports;
    void (async () => {
      try {
        reply?.postMessage(await core.quitImpact(), []);
      } catch {
        reply?.postMessage(null, []);
      } finally {
        reply?.close();
      }
    })();
    return;
  }
  if (message === "project:current-folder") {
    const [reply] = event.ports;
    void (async () => {
      try {
        reply?.postMessage(await projectFolder(), []);
      } catch {
        reply?.postMessage(null, []);
      } finally {
        reply?.close();
      }
    })();
    return;
  }
  const exportDialog = exportDialogRequestSchema.safeParse(message);
  const exportReply = exportDialog.success
    ? readExportDialog(exportDialog.data)
    : destinationSelection.receive(message);
  if (exportReply !== undefined) {
    const [reply] = event.ports;
    void (async () => {
      try {
        reply?.postMessage(await exportReply, []);
      } catch {
        reply?.postMessage(null, []);
      } finally {
        reply?.close();
      }
    })();
    return;
  }
  const shownDelivery = godotDeliveryPathRequestSchema.safeParse(message);
  if (shownDelivery.success) {
    const [reply] = event.ports;
    void (async () => {
      try {
        const path = await core.godotDeliveryPath(shownDelivery.data.input);
        reply?.postMessage(path, []);
      } catch {
        reply?.postMessage(null, []);
      } finally {
        reply?.close();
      }
    })();
    return;
  }
  const openedPicture = godotUiKitPictureRequestSchema.safeParse(message);
  if (openedPicture.success) {
    const [reply] = event.ports;
    void (async () => {
      try {
        const path = await core.godotUiKitPicturePath(openedPicture.data.input);
        reply?.postMessage(path, []);
      } catch {
        reply?.postMessage(null, []);
      } finally {
        reply?.close();
      }
    })();
    return;
  }
  const picked = (
    [
      ["import:select", importSelection],
      ["export:select", exportSelection],
      ["godot:select", godotSelection],
    ] as const
  )
    .map(([type, slot]) => ({ slot, file: selection(message, type, "file") }))
    .find(({ file }) => file !== null);
  if (picked !== undefined && picked.file !== null) {
    const { slot, file: selectedFile } = picked;
    const [reply] = event.ports;
    void (async () => {
      try {
        const accepted = await slot.select(selectedFile);
        reply?.postMessage(accepted, []);
      } catch {
        reply?.postMessage(false, []);
      } finally {
        reply?.close();
      }
    })();
    return;
  }
  const executable = selection(message, "codex:select", "executable");
  const folder = selection(message, "project:select", "folder");
  if (executable !== null || folder !== null) {
    if (executable !== null) {
      selectedExecutable = executable;
      core.clearDiagnosis();
    }
    if (folder !== null) {
      selectedProjectFolder = folder;
    }
    const [reply] = event.ports;
    reply?.postMessage(true, []);
    reply?.close();
    return;
  }
  const [port] = event.ports;
  if (event.data === "connect" && port !== undefined) {
    handler.upgrade(port);
    port.start();
  }
});
