import { createRequire } from "node:module";
import path from "node:path";

import {
  characterCardResultSchema,
  characterCardsResultSchema,
  cleanupPreviewMetadataResultSchema,
  cleanupPreviewResultSchema,
  cleanupResultSchema,
  cleanupListResultSchema,
  colorVariantPreviewMetadataResultSchema,
  colorVariantPreviewResultSchema,
  colorVariantResultSchema,
  colorVariantListResultSchema,
  backgroundInspectionResultSchema,
  backgroundCutoutPreviewMetadataResultSchema,
  backgroundCutoutPreviewResultSchema,
  backgroundImagePreviewMetadataResultSchema,
  backgroundImagePreviewResultSchema,
  backgroundResultSchema,
  backgroundListResultSchema,
  codexDiagnosisSchema,
  approvalResultSchema,
  clipDocumentResultSchema,
  clipListResultSchema,
  nativeOpenedClipResultSchema,
  nativeSpriteSheetResultSchema,
  nativeTerrainPictureResultSchema,
  nativeNineSliceDrawingResultSchema,
  nativeVfxEditResultSchema,
  nativeVfxEffectResultSchema,
  nativeVfxSendPreviewResultSchema,
  saveVfxEditResultSchema,
  vfxCandidatesResultSchema,
  nineSliceMarginsResultSchema,
  nativeTilesetInspectionResultSchema,
  tilesetApprovalResultSchema,
  tilesetListResultSchema,
  nativeTilesetCoverResultSchema,
  tilesetStepResultSchema,
  characterClipsResultSchema,
  characterViewsResultSchema,
  directionClipApprovalResultSchema,
  directionClipRejectionResultSchema,
  nativeClipMatchResultSchema,
  savedClipMatchResultSchema,
  viewApprovalResultSchema,
  viewPreviewMetadataResultSchema,
  viewRejectionResultSchema,
  paletteLockResultSchema,
  paletteRemapResultSchema,
  paletteRemapListResultSchema,
  paletteRemapPreviewResultSchema,
  paletteRemapPreviewMetadataResultSchema,
  pixelGridInspectionResultSchema,
  gridPreviewMetadataResultSchema,
  gridPreviewResultSchema,
  pixelGridResultSchema,
  hdResizeResultSchema,
  integerScaleResultSchema,
  integerScaleListResultSchema,
  scaleRemovalPreviewMetadataResultSchema,
  scaleRemovalPreviewResultSchema,
  scaleRemovalResultSchema,
  pixelGridListResultSchema,
  paletteLockListResultSchema,
  savePaletteResultSchema,
  listReferenceSetsResultSchema,
  saveReferenceSetResultSchema,
  deleteReferenceSetResultSchema,
  saveStyleProfileResultSchema,
  getStyleProfileResultSchema,
  listPalettesResultSchema,
  referenceChecksResultSchema,
  jobResultSchema,
  jobErrorSchema,
  nativeClipPreviewSchema,
  catalogNeedsRebuildResultSchema,
  galleryListResultSchema,
  saveAssetTagsResultSchema,
  renameAssetResultSchema,
  setAsideResultSchema,
  galleryPreviewMetadataResultSchema,
  galleryPreviewResultSchema,
  libraryRecordResultSchema,
  importResultSchema,
  importMetadataResultSchema,
  discardResultSchema,
  restoreResultSchema,
  exportDimensionsResultSchema,
  godotTargetResultSchema,
  godotTargetInspectionResultSchema,
  godotClipResultSchema,
  godotTilesetDeliveryResultSchema,
  godotTilesetResultSchema,
  godotUiKitDeliveryResultSchema,
  godotUiKitPicturePathResultSchema,
  godotUiKitResultSchema,
  nativeGodotTilesetPictureResultSchema,
  sentTilesetsResultSchema,
  godotClipDeliveryResultSchema,
  godotClipSetDeliveryResultSchema,
  godotClipSetResultSchema,
  godotDeliveryPathResultSchema,
  godotDeliveryPlanResultSchema,
  godotDeliveryResultSchema,
  writePngResultSchema,
  preparePngResultSchema,
  exportHistoryResultSchema,
  exportReceiptResultSchema,
  exportSaveFolderResultSchema,
  exportDestinationCheckSchema,
  importedCandidatesResultSchema,
  jobListResultSchema,
  usageLimitResultSchema,
  journalStatusResultSchema,
  journalSetAsideResultSchema,
  projectResultSchema,
  folderInspectionResultSchema,
  projectCloseResultSchema,
  currentProjectResultSchema,
  projectIdentitySchema,
  quitImpactSchema,
} from "@gameartcraft/contracts";
import type {
  SaveReferenceSetInput,
  DeleteReferenceSetInput,
  LinkCharacterAssetInput,
  UnlinkCharacterAssetInput,
  CleanupInput,
  SaveCleanupInput,
  ColorVariantInput,
  SaveColorVariantInput,
  ApplyBackgroundInput,
  ApplyBackgroundWriteInput,
  AlphaThresholdInput,
  AlphaThresholdWriteInput,
  StartJob,
  ClipPreviewInput,
  ClipReviewEditInput,
  ApprovalInput,
  ApproveClipInput,
  EditClipInput,
  OpenClipInput,
  SpriteSheetInput,
  ApproveTilesetInput,
  ApproveViewInput,
  ApproveDirectionClipInput,
  CharacterViewsInput,
  RejectDirectionClipInput,
  ClipMatchInput,
  SaveClipMatchInput,
  RejectViewInput,
  ViewPreviewInput,
  BuildTerrainInput,
  DeriveTilesetInput,
  DrawTerrainInput,
  TerrainSourceInput,
  DrawNineSliceInput,
  NineSliceDrawingResult,
  NineSliceMarginsInput,
  SaveNineSliceInput,
  SaveVfxEditInput,
  VfxCandidatesInput,
  VfxEditInput,
  VfxEffectInput,
  VfxSendPreviewInput,
  ApplyPaletteLockInput,
  PaletteRemapInput,
  ApplyPaletteRemapInput,
  ApplyPixelGridInput,
  SavePixelGridInput,
  ApplyHdResizeInput,
  ApplyIntegerScaleInput,
  RemoveIntegerScaleInput,
  SavePaletteInput,
  SaveStyleProfileInput,
  GetStyleProfileInput,
  ListPalettesInput,
  AnswerReferenceCheckInput,
  ListReferenceChecksInput,
  ProjectAssetsInput,
  ConfirmImportInput,
  DiscardCandidatesInput,
  RestoreDiscardedInput,
  GalleryListInput,
  GalleryPreviewInput,
  LibraryRecordInput,
  SaveAssetTagsInput,
  RenameAssetInput,
  SaveSetAsideInput,
  ImportedSourceInput,
  BackgroundInspectionInput,
  InspectPngResult,
  ExportReceiptInput,
  ListExportsInput,
  ReopenWrittenPngResult,
  DeliverToGodotInput,
  GodotClipInput,
  GodotClipSetInput,
  GodotDeliveryInput,
  GodotTilesetInput,
  GodotUiKitFileInput,
  GodotUiKitInput,
  InspectGodotTargetInput,
  RecordGodotCheckInput,
  RecordGodotTilesetCheckInput,
  SaveGodotTargetInput,
  StartGodotClipInput,
  StartGodotClipSetInput,
  StartGodotTilesetInput,
  StartGodotUiKitInput,
  WritePngInput,
  ImportInspectionResult,
  CandidatePreviewInput,
  ReferencePreviewInput,
  ApprovedRevisionPreviewInput,
  CancelJobInput,
  RetrySlot,
} from "@gameartcraft/contracts";
import type { z } from "zod";

const isCallable = (value: unknown): value is (...args: unknown[]) => unknown =>
  typeof value === "function";

function hasMethods<const Name extends string>(
  addon: object,
  names: readonly Name[]
): addon is Record<Name, (...args: unknown[]) => unknown> {
  return names.every((name) => isCallable(Reflect.get(addon, name)));
}

const decode = (value: unknown): unknown => {
  if (typeof value !== "string") {
    throw new TypeError("Invalid core native result");
  }
  try {
    return JSON.parse(value);
  } catch {
    throw new TypeError("Invalid core native result");
  }
};

const pngDataUrl = (bytes: unknown) =>
  Buffer.isBuffer(bytes)
    ? `data:image/png;base64,${bytes.toString("base64")}`
    : null;

function jobPreview(result: unknown) {
  if (typeof result !== "object" || result === null) {
    throw new TypeError("Invalid native job preview");
  }
  const error: unknown = Reflect.get(result, "error");
  if (error !== undefined && error !== null) {
    return { Err: jobErrorSchema.parse(decode(error)) };
  }
  const png = pngDataUrl(Reflect.get(result, "png"));
  if (png === null) {
    throw new TypeError("Missing native job preview image");
  }
  return { Ok: png };
}

function decodeClipPreview(result: unknown) {
  if (typeof result !== "object" || result === null) {
    throw new TypeError("Invalid clip preview result");
  }
  const metadata: unknown = decode(Reflect.get(result, "metadata"));
  if (typeof metadata !== "object" || metadata === null) {
    throw new TypeError("Invalid clip preview metadata");
  }
  if ("Err" in metadata) {
    return { Err: jobErrorSchema.parse(metadata.Err) };
  }
  if (!("Ok" in metadata)) {
    throw new TypeError("Missing clip preview");
  }
  const clip = nativeClipPreviewSchema.parse(metadata.Ok);
  const pngs: unknown = Reflect.get(result, "pngs");
  if (!Array.isArray(pngs)) {
    throw new TypeError("Invalid clip preview buffers");
  }
  let index = 0;
  const nextPng = () => {
    const png = pngDataUrl(pngs[index]);
    index += 1;
    if (png === null) {
      throw new TypeError("Missing clip preview buffer");
    }
    return png;
  };
  const sheet = nextPng();
  const pose = (frame: (typeof clip.poses)[number]) =>
    frame && { ...frame, png: nextPng() };
  return {
    Ok: {
      ...clip,
      sheet,
      poses: clip.poses.map(pose),
      replacement: clip.replacement && {
        ...clip.replacement,
        generated: { ...clip.replacement.generated, png: nextPng() },
        headCore: clip.replacement.headCore && {
          full:
            clip.replacement.headCore.full &&
            pose(clip.replacement.headCore.full),
          scaled:
            clip.replacement.headCore.scaled &&
            pose(clip.replacement.headCore.scaled),
          partial:
            clip.replacement.headCore.partial &&
            pose(clip.replacement.headCore.partial),
        },
      },
    },
  };
}

/** The metadata names each picture in the order of the PNGs. */
function decodePictures(names: readonly string[], result: object) {
  const pngs: unknown = Reflect.get(result, "pngs");
  if (!Array.isArray(pngs) || pngs.length !== names.length) {
    throw new TypeError("Invalid clip pictures");
  }
  return Object.fromEntries(
    names.map((name, index) => {
      const png = pngDataUrl(pngs[index]);
      if (png === null) {
        throw new TypeError("Missing clip picture");
      }
      return [name, png];
    })
  );
}

function decodePictured<Ok extends { pictures: string[] }, Err>(
  schema: z.ZodType<{ Ok: Ok } | { Err: Err }>,
  result: unknown
) {
  if (typeof result !== "object" || result === null) {
    throw new TypeError("Invalid effect result");
  }
  const answer = schema.parse(decode(Reflect.get(result, "metadata")));
  if ("Err" in answer) {
    return answer;
  }
  const pictures = decodePictures(answer.Ok.pictures, result);
  return { Ok: { ...answer.Ok, pictures } };
}

function decodeOpenedClip(result: unknown) {
  if (typeof result !== "object" || result === null) {
    throw new TypeError("Invalid clip result");
  }
  const opened = nativeOpenedClipResultSchema.parse(
    decode(Reflect.get(result, "metadata"))
  );
  if ("Err" in opened) {
    return opened;
  }
  const pictures = decodePictures(opened.Ok.pictures, result);
  return { Ok: { document: opened.Ok.document, pictures } };
}

function decodeClipMatch(result: unknown) {
  if (typeof result !== "object" || result === null) {
    throw new TypeError("Invalid clip match");
  }
  const matched = nativeClipMatchResultSchema.parse(
    decode(Reflect.get(result, "metadata"))
  );
  if ("Err" in matched) {
    return matched;
  }
  const names = matched.Ok.pictures;
  const pngs: unknown = Reflect.get(result, "pngs");
  if (!Array.isArray(pngs) || pngs.length !== names.length * 2) {
    throw new TypeError("Invalid clip match pictures");
  }
  const pictures = names.map((name, index) => {
    const now = pngDataUrl(pngs[index]);
    const after = pngDataUrl(pngs[names.length + index]);
    if (now === null || after === null) {
      throw new TypeError("Missing clip match picture");
    }
    return { name, now, after };
  });
  return { Ok: { ...matched.Ok, pictures } };
}

function decodeSpriteSheet(result: unknown) {
  if (typeof result !== "object" || result === null) {
    throw new TypeError("Invalid sprite sheet result");
  }
  const sheet = nativeSpriteSheetResultSchema.parse(
    decode(Reflect.get(result, "metadata"))
  );
  if ("Err" in sheet) {
    return sheet;
  }
  const picture = pngDataUrl(Reflect.get(result, "png"));
  if (picture === null) {
    throw new TypeError("Missing sprite sheet PNG");
  }
  return { Ok: { ...sheet.Ok, picture } };
}

function decodeTilesetInspection(result: unknown) {
  if (typeof result !== "object" || result === null) {
    throw new TypeError("Invalid tileset inspection result");
  }
  const seen = nativeTilesetInspectionResultSchema.parse(
    decode(Reflect.get(result, "metadata"))
  );
  if ("Err" in seen) {
    return seen;
  }
  const image = pngDataUrl(Reflect.get(result, "image"));
  if (image === null) {
    throw new TypeError("Missing tileset picture");
  }
  const source = pngDataUrl(Reflect.get(result, "source"));
  return { Ok: { ...seen.Ok, image, source } };
}

function decodeTerrainPicture(result: unknown) {
  if (typeof result !== "object" || result === null) {
    throw new TypeError("Invalid terrain picture result");
  }
  const metadata = nativeTerrainPictureResultSchema.parse(
    decode(Reflect.get(result, "result"))
  );
  if ("Err" in metadata) {
    return metadata;
  }
  const image = pngDataUrl(Reflect.get(result, "png"));
  if (image === null) {
    throw new TypeError("Missing terrain picture");
  }
  return { Ok: { ...metadata.Ok, image } };
}

function decodeNineSliceDrawing(result: unknown): NineSliceDrawingResult {
  if (typeof result !== "object" || result === null) {
    throw new TypeError("Invalid nine-slice drawing result");
  }
  const metadata = nativeNineSliceDrawingResultSchema.parse(
    decode(Reflect.get(result, "result"))
  );
  if ("Err" in metadata) {
    return metadata;
  }
  const image = pngDataUrl(Reflect.get(result, "png"));
  if (image === null) {
    throw new TypeError("Missing nine-slice picture");
  }
  return { Ok: { ...metadata.Ok, image } };
}

function decodeGodotTilesetPicture(result: unknown) {
  if (typeof result !== "object" || result === null) {
    throw new TypeError("Invalid Godot tileset picture result");
  }
  const metadata = nativeGodotTilesetPictureResultSchema.parse(
    decode(Reflect.get(result, "result"))
  );
  if ("Err" in metadata) {
    return metadata;
  }
  const image = pngDataUrl(Reflect.get(result, "png"));
  if (image === null) {
    throw new TypeError("Missing Godot tileset picture");
  }
  return { Ok: { ...metadata.Ok, image } };
}

const cleanupPreview = (result: unknown) => {
  if (typeof result !== "object" || result === null) {
    throw new TypeError("Invalid native cleanup preview");
  }
  const metadata = cleanupPreviewMetadataResultSchema.parse(
    decode(Reflect.get(result, "metadata"))
  );
  if ("Err" in metadata) {
    return metadata;
  }
  return cleanupPreviewResultSchema.parse({
    Ok: { ...metadata.Ok, png: pngDataUrl(Reflect.get(result, "png")) },
  });
};

function decodeBackgroundPreview(result: unknown) {
  if (typeof result !== "object" || result === null) {
    throw new TypeError("Invalid native background preview");
  }
  const metadata = backgroundImagePreviewMetadataResultSchema.parse(
    decode(Reflect.get(result, "metadata"))
  );
  if ("Err" in metadata) {
    return metadata;
  }
  return backgroundImagePreviewResultSchema.parse({
    Ok: { ...metadata.Ok, png: pngDataUrl(Reflect.get(result, "png")) },
  });
}

function decodeInspectedPng(output: unknown): ReopenWrittenPngResult {
  if (typeof output !== "object" || output === null || !("result" in output)) {
    throw new TypeError("Invalid export inspection result");
  }
  const result = exportDimensionsResultSchema.parse(decode(output.result));
  if ("Err" in result) {
    return result;
  }
  const preview = pngDataUrl("png" in output ? output.png : null);
  if (preview === null) {
    throw new TypeError("Missing inspected PNG");
  }
  const matchesWrittenPng =
    "matchesWrittenPng" in output && output.matchesWrittenPng === true;
  return { Ok: { ...result.Ok, preview, matchesWrittenPng } };
}

export const loadCore = (directory: string, appData: string) => {
  let abi = "";
  if (process.platform === "win32") {
    abi = "-msvc";
  } else if (process.platform === "linux") {
    abi = "-gnu";
  }
  const target = `${process.platform}-${process.arch}${abi}`;
  const addon: unknown = createRequire(import.meta.url)(
    path.join(directory, `gameartcraft-native.${target}.node`)
  );
  if (
    typeof addon !== "object" ||
    addon === null ||
    !hasMethods(addon, [
      "initializeLogging",
      "initializeLibrary",
      "catalogNeedsRebuild",
      "listGallery",
      "listCharacters",
      "linkCharacterAsset",
      "unlinkCharacterAsset",
      "saveAssetTags",
      "renameAsset",
      "listSetAside",
      "saveSetAside",
      "galleryPreview",
      "inspectLibraryRecord",
      "coreVersion",
      "diagnoseCodex",
      "currentCodexDiagnosis",
      "clearCodexDiagnosis",
      "codexEnabled",
      "setCodexEnabled",
      "candidatePreview",
      "clipPreview",
      "editClipReview",
      "listClips",
      "openClip",
      "editClip",
      "approveClip",
      "listTilesets",
      "inspectTileset",
      "coverTileset",
      "deriveTileset",
      "approveTileset",
      "drawTerrain",
      "buildTerrain",
      "terrainSource",
      "listCharacterViews",
      "previewView",
      "approveView",
      "rejectView",
      "listCharacterClips",
      "approveDirectionClip",
      "rejectDirectionClip",
      "previewClipMatch",
      "saveClipMatch",
      "spriteSheet",
      "referencePreview",
      "approvedRevisionPreview",
      "cancelGenerationJob",
      "generationUsageLimit",
      "recheckGenerationUsageLimit",
      "continueGenerationAfterLimit",
      "initializeJobs",
      "startGenerationJob",
      "retryGenerationSlot",
      "listGenerationJobs",
      "generationJournalStatus",
      "setGenerationJournalAside",
      "inspectQuitImpact",
      "importPng",
      "inspectImportPng",
      "discardCandidates",
      "restoreDiscarded",
      "approveCandidate",
      "inspectExportPng",
      "writeExportPng",
      "prepareExportPng",
      "openWrittenPng",
      "listExports",
      "getExportReceipt",
      "getExportSaveFolder",
      "checkExportDestination",
      "getGodotTarget",
      "saveGodotTarget",
      "planGodotDelivery",
      "deliverToGodot",
      "inspectGodotTarget",
      "godotClip",
      "startGodotClip",
      "advanceGodotClip",
      "returnGodotClip",
      "recordGodotCheck",
      "godotClipSet",
      "startGodotClipSet",
      "advanceGodotClipSet",
      "returnGodotClipSet",
      "recordGodotClipSetCheck",
      "godotTileset",
      "godotTilesetPicture",
      "startGodotTileset",
      "advanceGodotTileset",
      "returnGodotTileset",
      "recordGodotTilesetCheck",
      "sentTilesets",
      "godotUiKit",
      "startGodotUiKit",
      "advanceGodotUiKit",
      "returnGodotUiKit",
      "godotUiKitPicturePath",
      "godotDeliveryPath",
      "applyPaletteLock",
      "previewCleanup",
      "undoCleanup",
      "applyCleanup",
      "listCleanupResults",
      "previewColorVariant",
      "applyColorVariant",
      "listColorVariants",
      "colorVariantPreview",
      "inspectBackground",
      "applyBackground",
      "previewBackgroundCutout",
      "previewAlphaThreshold",
      "applyAlphaThreshold",
      "listBackgroundResults",
      "backgroundPreview",
      "inspectPixelGrid",
      "gridInputPreview",
      "applyPixelGrid",
      "previewPixelGrid",
      "listPixelGridResults",
      "pixelGridPreview",
      "applyHdResize",
      "hdResizePreview",
      "applyIntegerScale",
      "listIntegerScaleResults",
      "integerScalePreview",
      "previewScaleRemoval",
      "removeIntegerScale",

      "listPaletteLockResults",
      "paletteLockPreview",
      "previewPaletteRemap",
      "applyPaletteRemap",
      "listPaletteRemapResults",
      "paletteRemapPreview",
      "savePalette",
      "saveStyleProfile",
      "getStyleProfile",
      "listPalettes",
      "listReferenceSets",
      "saveReferenceSet",
      "deleteReferenceSet",
      "listReferenceChecks",
      "answerReferenceCheck",
      "readNineSliceMargins",
      "saveNineSliceMargins",
      "drawNineSlice",
      "previewVfxSend",
      "listVfxCandidates",
      "openVfxEffect",
      "previewVfxEdit",
      "saveVfxEdit",
      "listImports",
      "importedSourcePreview",
      "createProject",
      "inspectProjectFolder",
      "currentProject",
      "currentProjectIdentity",
      "openProject",
      "closeProject",
      "waitForClosedProjects",
    ])
  ) {
    throw new Error("Invalid core addon");
  }
  try {
    addon.initializeLogging(path.join(appData, "logs"));
  } catch {
    // Local work remains usable when the diagnostic directory is unavailable.
    console.warn("Core logging unavailable");
  }
  addon.initializeJobs(path.join(appData, "jobs.sqlite3"));
  addon.initializeLibrary(appData);
  const {
    generationUsageLimit,
    recheckGenerationUsageLimit,
    continueGenerationAfterLimit,
    coreVersion,
    startGenerationJob,
    retryGenerationSlot,
    candidatePreview,
    clipPreview,
    editClipReview,
    listClips,
    openClip,
    editClip,
    approveClip,
    listTilesets,
    inspectTileset,
    coverTileset,
    deriveTileset,
    approveTileset,
    drawTerrain,
    buildTerrain,
    terrainSource,
    listCharacterViews,
    previewView,
    approveView,
    rejectView,
    listCharacterClips,
    approveDirectionClip,
    rejectDirectionClip,
    previewClipMatch,
    saveClipMatch,
    spriteSheet,
    referencePreview,
    approvedRevisionPreview,
    cancelGenerationJob,
    listGenerationJobs,
    generationJournalStatus,
    setGenerationJournalAside,
    inspectQuitImpact,
    currentCodexDiagnosis,
    clearCodexDiagnosis,
    codexEnabled,
    setCodexEnabled,
    diagnoseCodex,
    importPng,
    inspectImportPng,
    discardCandidates,
    restoreDiscarded,
    approveCandidate,
    inspectExportPng,
    writeExportPng,
    prepareExportPng,
    openWrittenPng,
    listExports,
    getExportReceipt,
    getExportSaveFolder,
    checkExportDestination,
    getGodotTarget,
    saveGodotTarget,
    planGodotDelivery,
    deliverToGodot,
    inspectGodotTarget,
    godotClip,
    startGodotClip,
    advanceGodotClip,
    returnGodotClip,
    recordGodotCheck,
    godotClipSet,
    startGodotClipSet,
    advanceGodotClipSet,
    returnGodotClipSet,
    recordGodotClipSetCheck,
    godotTileset,
    godotTilesetPicture,
    startGodotTileset,
    advanceGodotTileset,
    returnGodotTileset,
    recordGodotTilesetCheck,
    sentTilesets,
    godotUiKit,
    startGodotUiKit,
    advanceGodotUiKit,
    returnGodotUiKit,
    godotUiKitPicturePath,
    godotDeliveryPath,
    applyPaletteLock,
    previewCleanup,
    undoCleanup,
    applyCleanup,
    listCleanupResults,
    previewColorVariant,
    applyColorVariant,
    listColorVariants,
    colorVariantPreview,
    inspectBackground,
    applyBackground,
    previewBackgroundCutout,
    previewAlphaThreshold,
    applyAlphaThreshold,
    listBackgroundResults,
    backgroundPreview,
    inspectPixelGrid,
    gridInputPreview,
    applyPixelGrid,
    previewPixelGrid,
    listPixelGridResults,
    pixelGridPreview,
    applyHdResize,
    hdResizePreview,
    applyIntegerScale,
    listIntegerScaleResults,
    integerScalePreview,
    previewScaleRemoval,
    removeIntegerScale,

    listPaletteLockResults,
    paletteLockPreview,
    previewPaletteRemap,
    applyPaletteRemap,
    listPaletteRemapResults,
    paletteRemapPreview,
    savePalette,
    saveStyleProfile,
    getStyleProfile,
    listPalettes,
    listReferenceSets,
    saveReferenceSet,
    deleteReferenceSet,
    listReferenceChecks,
    answerReferenceCheck,
    readNineSliceMargins,
    saveNineSliceMargins,
    drawNineSlice,
    previewVfxSend,
    listVfxCandidates,
    openVfxEffect,
    previewVfxEdit,
    saveVfxEdit,
    listImports,
    catalogNeedsRebuild,
    listGallery,
    listCharacters,
    linkCharacterAsset,
    unlinkCharacterAsset,
    saveAssetTags,
    renameAsset,
    listSetAside,
    saveSetAside,
    galleryPreview,
    inspectLibraryRecord,
    importedSourcePreview,
    createProject,
    inspectProjectFolder,
    currentProject,
    currentProjectIdentity,
    openProject,
    closeProject,
    waitForClosedProjects,
  } = addon;
  const version = (): string => {
    const result: unknown = coreVersion();
    if (typeof result !== "string") {
      throw new TypeError("Invalid core version");
    }
    return result;
  };
  return {
    async catalogNeedsRebuild(input: Pick<GalleryListInput, "projectId">) {
      return catalogNeedsRebuildResultSchema.parse(
        decode(await catalogNeedsRebuild(JSON.stringify(input)))
      );
    },
    async listGallery(input: GalleryListInput) {
      return galleryListResultSchema.parse(
        decode(await listGallery(JSON.stringify(input)))
      );
    },
    async listCharacters(input: ProjectAssetsInput) {
      return characterCardsResultSchema.parse(
        decode(await listCharacters(JSON.stringify(input)))
      );
    },
    async linkCharacterAsset(input: LinkCharacterAssetInput) {
      return characterCardResultSchema.parse(
        decode(await linkCharacterAsset(JSON.stringify(input)))
      );
    },
    async unlinkCharacterAsset(input: UnlinkCharacterAssetInput) {
      return characterCardResultSchema.parse(
        decode(await unlinkCharacterAsset(JSON.stringify(input)))
      );
    },
    async saveAssetTags(input: SaveAssetTagsInput) {
      return saveAssetTagsResultSchema.parse(
        decode(await saveAssetTags(JSON.stringify(input)))
      );
    },
    async renameAsset(input: RenameAssetInput) {
      return renameAssetResultSchema.parse(
        decode(await renameAsset(JSON.stringify(input)))
      );
    },
    async listSetAside(input: ProjectAssetsInput) {
      return setAsideResultSchema.parse(
        decode(await listSetAside(JSON.stringify(input)))
      );
    },
    async saveSetAside(input: SaveSetAsideInput) {
      return setAsideResultSchema.parse(
        decode(await saveSetAside(JSON.stringify(input)))
      );
    },
    async inspectLibraryRecord(input: LibraryRecordInput) {
      return libraryRecordResultSchema.parse(
        decode(await inspectLibraryRecord(JSON.stringify(input)))
      );
    },
    async galleryPreview(input: GalleryPreviewInput) {
      const result = await galleryPreview(JSON.stringify(input));
      if (typeof result !== "object" || result === null) {
        throw new TypeError("Invalid native Library preview");
      }
      const metadata = galleryPreviewMetadataResultSchema.parse(
        decode(Reflect.get(result, "result"))
      );
      return "Err" in metadata
        ? metadata
        : galleryPreviewResultSchema.parse({
            Ok: pngDataUrl(Reflect.get(result, "png")),
          });
    },
    async previewCleanup(input: CleanupInput) {
      return cleanupPreview(await previewCleanup(JSON.stringify(input)));
    },
    async undoCleanup(input: CleanupInput) {
      return cleanupPreview(await undoCleanup(JSON.stringify(input)));
    },
    async applyCleanup(input: SaveCleanupInput) {
      const { actionId, ...payload } = input;
      return cleanupResultSchema.parse(
        decode(await applyCleanup(JSON.stringify(payload), actionId))
      );
    },
    async listCleanupResults(input: ImportedSourceInput) {
      return cleanupListResultSchema.parse(
        decode(await listCleanupResults(JSON.stringify(input)))
      );
    },
    async inspectBackground(input: BackgroundInspectionInput) {
      return backgroundInspectionResultSchema.parse(
        decode(await inspectBackground(JSON.stringify(input)))
      );
    },
    async applyBackground(input: ApplyBackgroundWriteInput) {
      const { actionId, ...payload } = input;
      return backgroundResultSchema.parse(
        decode(await applyBackground(JSON.stringify(payload), actionId))
      );
    },
    async previewBackgroundCutout(input: ApplyBackgroundInput) {
      const result: unknown = await previewBackgroundCutout(
        JSON.stringify(input)
      );
      if (typeof result !== "object" || result === null) {
        throw new TypeError("Invalid native background cutout preview");
      }
      const metadata = backgroundCutoutPreviewMetadataResultSchema.parse(
        decode(Reflect.get(result, "metadata"))
      );
      if ("Err" in metadata) {
        return metadata;
      }
      const { separatePiecesCount, ...dimensions } = metadata.Ok;
      const enclosedMarks: unknown = Reflect.get(result, "enclosedMarks");
      return backgroundCutoutPreviewResultSchema.parse({
        Ok: {
          ...dimensions,
          enclosedMarks:
            typeof enclosedMarks === "string"
              ? decode(enclosedMarks)
              : undefined,
          png: pngDataUrl(Reflect.get(result, "png")),
          ...(separatePiecesCount === undefined
            ? {}
            : {
                separatePieces: {
                  count: separatePiecesCount,
                  png: pngDataUrl(Reflect.get(result, "separatePiecesPng")),
                },
              }),
        },
      });
    },
    async previewColorVariant(input: ColorVariantInput) {
      const result: unknown = await previewColorVariant(JSON.stringify(input));
      if (typeof result !== "object" || result === null) {
        throw new TypeError("Invalid native color variant preview");
      }
      const metadata = colorVariantPreviewMetadataResultSchema.parse(
        decode(Reflect.get(result, "metadata"))
      );
      if ("Err" in metadata) {
        return metadata;
      }
      return colorVariantPreviewResultSchema.parse({
        Ok: {
          ...metadata.Ok,
          png: pngDataUrl(Reflect.get(result, "png")),
          matchesPng: pngDataUrl(Reflect.get(result, "matchesPng")),
        },
      });
    },
    async applyColorVariant(input: SaveColorVariantInput) {
      const { actionId, ...payload } = input;
      return colorVariantResultSchema.parse(
        decode(await applyColorVariant(JSON.stringify(payload), actionId))
      );
    },
    async listColorVariants(input: ImportedSourceInput) {
      return colorVariantListResultSchema.parse(
        decode(await listColorVariants(JSON.stringify(input)))
      );
    },
    async colorVariantPreview(input: ImportedSourceInput) {
      return pngDataUrl(await colorVariantPreview(JSON.stringify(input)));
    },
    async previewAlphaThreshold(input: AlphaThresholdInput) {
      return decodeBackgroundPreview(
        await previewAlphaThreshold(JSON.stringify(input))
      );
    },
    async applyAlphaThreshold(input: AlphaThresholdWriteInput) {
      const { actionId, ...payload } = input;
      return backgroundResultSchema.parse(
        decode(await applyAlphaThreshold(JSON.stringify(payload), actionId))
      );
    },
    async listBackgroundResults(input: ProjectAssetsInput) {
      return backgroundListResultSchema.parse(
        decode(await listBackgroundResults(JSON.stringify(input)))
      );
    },
    async backgroundPreview(input: ImportedSourceInput) {
      return pngDataUrl(await backgroundPreview(JSON.stringify(input)));
    },
    async inspectPixelGrid(input: ImportedSourceInput) {
      return pixelGridInspectionResultSchema.parse(
        decode(await inspectPixelGrid(JSON.stringify(input)))
      );
    },
    async gridInputPreview(input: ImportedSourceInput) {
      return pngDataUrl(await gridInputPreview(JSON.stringify(input)));
    },
    async previewPixelGrid(input: ApplyPixelGridInput) {
      const result: unknown = await previewPixelGrid(JSON.stringify(input));
      if (typeof result !== "object" || result === null) {
        throw new TypeError("Invalid native grid preview");
      }
      const metadata = gridPreviewMetadataResultSchema.parse(
        decode(Reflect.get(result, "metadata"))
      );
      if ("Err" in metadata) {
        return metadata;
      }
      return gridPreviewResultSchema.parse({
        Ok: {
          ...metadata.Ok,
          inputPng: pngDataUrl(Reflect.get(result, "inputPng")),
          targetPng: pngDataUrl(Reflect.get(result, "targetPng")),
        },
      });
    },
    async applyPixelGrid(input: SavePixelGridInput) {
      const { actionId, ...payload } = input;
      return pixelGridResultSchema.parse(
        decode(await applyPixelGrid(JSON.stringify(payload), actionId))
      );
    },
    async listPixelGridResults(input: ProjectAssetsInput) {
      return pixelGridListResultSchema.parse(
        decode(await listPixelGridResults(JSON.stringify(input)))
      );
    },
    async applyHdResize(input: ApplyHdResizeInput) {
      const { actionId, ...payload } = input;
      return hdResizeResultSchema.parse(
        decode(await applyHdResize(JSON.stringify(payload), actionId))
      );
    },
    async hdResizePreview(input: ImportedSourceInput) {
      return pngDataUrl(await hdResizePreview(JSON.stringify(input)));
    },
    async applyIntegerScale(input: ApplyIntegerScaleInput) {
      const { actionId, ...payload } = input;
      return integerScaleResultSchema.parse(
        decode(await applyIntegerScale(JSON.stringify(payload), actionId))
      );
    },
    async listIntegerScaleResults(input: ImportedSourceInput) {
      return integerScaleListResultSchema.parse(
        decode(await listIntegerScaleResults(JSON.stringify(input)))
      );
    },
    async previewScaleRemoval(input: ImportedSourceInput) {
      const result: unknown = await previewScaleRemoval(JSON.stringify(input));
      if (typeof result !== "object" || result === null) {
        throw new TypeError("Invalid native scale removal preview");
      }
      const metadata = scaleRemovalPreviewMetadataResultSchema.parse(
        decode(Reflect.get(result, "metadata"))
      );
      if ("Err" in metadata) {
        return metadata;
      }
      return scaleRemovalPreviewResultSchema.parse({
        Ok: { ...metadata.Ok, png: pngDataUrl(Reflect.get(result, "png")) },
      });
    },
    async removeIntegerScale(input: RemoveIntegerScaleInput) {
      const { actionId, expectedSha256, ...payload } = input;
      return scaleRemovalResultSchema.parse(
        decode(
          await removeIntegerScale(
            JSON.stringify(payload),
            actionId,
            expectedSha256
          )
        )
      );
    },
    async integerScalePreview(input: ImportedSourceInput) {
      return pngDataUrl(await integerScalePreview(JSON.stringify(input)));
    },
    async pixelGridPreview(input: ImportedSourceInput) {
      return pngDataUrl(await pixelGridPreview(JSON.stringify(input)));
    },
    async previewPaletteRemap(input: PaletteRemapInput) {
      const result: unknown = await previewPaletteRemap(JSON.stringify(input));
      if (typeof result !== "object" || result === null) {
        throw new TypeError("Invalid native palette remap preview");
      }
      const metadata = paletteRemapPreviewMetadataResultSchema.parse(
        decode(Reflect.get(result, "metadata"))
      );
      if ("Err" in metadata) {
        return metadata;
      }
      return paletteRemapPreviewResultSchema.parse({
        Ok: {
          ...metadata.Ok,
          beforePng: pngDataUrl(Reflect.get(result, "beforePng")),
          afterPng: pngDataUrl(Reflect.get(result, "afterPng")),
        },
      });
    },
    async applyPaletteRemap(input: ApplyPaletteRemapInput) {
      const { actionId, ...payload } = input;
      return paletteRemapResultSchema.parse(
        decode(await applyPaletteRemap(JSON.stringify(payload), actionId))
      );
    },
    async listPaletteRemapResults(input: ProjectAssetsInput) {
      return paletteRemapListResultSchema.parse(
        decode(await listPaletteRemapResults(JSON.stringify(input)))
      );
    },
    async paletteRemapPreview(input: ImportedSourceInput) {
      return pngDataUrl(await paletteRemapPreview(JSON.stringify(input)));
    },
    async applyPaletteLock(input: ApplyPaletteLockInput) {
      const { actionId, ...payload } = input;
      return paletteLockResultSchema.parse(
        decode(await applyPaletteLock(JSON.stringify(payload), actionId))
      );
    },
    async listPaletteLockResults(input: ProjectAssetsInput) {
      return paletteLockListResultSchema.parse(
        decode(await listPaletteLockResults(JSON.stringify(input)))
      );
    },
    async paletteLockPreview(input: ImportedSourceInput) {
      return pngDataUrl(await paletteLockPreview(JSON.stringify(input)));
    },
    async saveStyleProfile(input: SaveStyleProfileInput) {
      return saveStyleProfileResultSchema.parse(
        decode(await saveStyleProfile(JSON.stringify(input)))
      );
    },
    async getStyleProfile(input: GetStyleProfileInput) {
      return getStyleProfileResultSchema.parse(
        decode(await getStyleProfile(JSON.stringify(input)))
      );
    },
    async listReferenceSets(input: ProjectAssetsInput) {
      return listReferenceSetsResultSchema.parse(
        decode(await listReferenceSets(JSON.stringify(input)))
      );
    },
    async saveReferenceSet(input: SaveReferenceSetInput) {
      const { actionId, ...payload } = input;
      return saveReferenceSetResultSchema.parse(
        decode(await saveReferenceSet(JSON.stringify(payload), actionId))
      );
    },
    async deleteReferenceSet(input: DeleteReferenceSetInput) {
      return deleteReferenceSetResultSchema.parse(
        decode(await deleteReferenceSet(JSON.stringify(input)))
      );
    },
    async savePalette(input: SavePaletteInput) {
      const { actionId, ...payload } = input;
      return savePaletteResultSchema.parse(
        decode(await savePalette(JSON.stringify(payload), actionId))
      );
    },
    async listPalettes(input: ListPalettesInput) {
      return listPalettesResultSchema.parse(
        decode(await listPalettes(JSON.stringify(input)))
      );
    },
    async listReferenceChecks(input: ListReferenceChecksInput) {
      return referenceChecksResultSchema.parse(
        decode(await listReferenceChecks(JSON.stringify(input)))
      );
    },
    async answerReferenceCheck(input: AnswerReferenceCheckInput) {
      return referenceChecksResultSchema.parse(
        decode(await answerReferenceCheck(JSON.stringify(input)))
      );
    },
    async readNineSliceMargins(input: NineSliceMarginsInput) {
      return nineSliceMarginsResultSchema.parse(
        decode(await readNineSliceMargins(JSON.stringify(input)))
      );
    },
    async saveNineSliceMargins(input: SaveNineSliceInput) {
      return nineSliceMarginsResultSchema.parse(
        decode(await saveNineSliceMargins(JSON.stringify(input)))
      );
    },
    async drawNineSlice(input: DrawNineSliceInput) {
      return decodeNineSliceDrawing(await drawNineSlice(JSON.stringify(input)));
    },
    async previewVfxSend(input: VfxSendPreviewInput) {
      return decodePictured(
        nativeVfxSendPreviewResultSchema,
        await previewVfxSend(JSON.stringify(input))
      );
    },
    async listVfxCandidates(input: VfxCandidatesInput) {
      return vfxCandidatesResultSchema.parse(
        decode(await listVfxCandidates(JSON.stringify(input)))
      );
    },
    async openVfxEffect(input: VfxEffectInput) {
      return decodePictured(
        nativeVfxEffectResultSchema,
        await openVfxEffect(JSON.stringify(input))
      );
    },
    async previewVfxEdit(input: VfxEditInput) {
      return decodePictured(
        nativeVfxEditResultSchema,
        await previewVfxEdit(JSON.stringify(input))
      );
    },
    async saveVfxEdit(input: SaveVfxEditInput) {
      return saveVfxEditResultSchema.parse(
        decode(await saveVfxEdit(JSON.stringify(input)))
      );
    },
    async inspectExportPng(
      input: ProjectAssetsInput,
      file: string
    ): Promise<InspectPngResult> {
      const result = decodeInspectedPng(
        await inspectExportPng(JSON.stringify(input), file)
      );
      if ("Err" in result) {
        return result;
      }
      const { matchesWrittenPng: _matches, ...inspection } = result.Ok;
      return { Ok: inspection };
    },
    async openWrittenPng(input: ExportReceiptInput) {
      return decodeInspectedPng(await openWrittenPng(JSON.stringify(input)));
    },
    async listExports(input: ListExportsInput) {
      return exportHistoryResultSchema.parse(
        decode(await listExports(JSON.stringify(input)))
      );
    },
    async getExportReceipt(
      input: ExportReceiptInput,
      verifyReplacement: boolean
    ) {
      const result = exportReceiptResultSchema.parse(
        decode(await getExportReceipt(JSON.stringify(input), verifyReplacement))
      );
      return "Ok" in result ? result.Ok : null;
    },
    async getExportSaveFolder(projectId: string, fallbackFolders: string[]) {
      return exportSaveFolderResultSchema.parse(
        decode(
          await getExportSaveFolder(
            JSON.stringify({ projectId }),
            fallbackFolders
          )
        )
      );
    },
    async checkExportDestination(projectId: string, file: string) {
      return exportDestinationCheckSchema.parse(
        decode(
          await checkExportDestination(JSON.stringify({ projectId }), file)
        )
      );
    },
    async godotTarget({ projectId }: ProjectAssetsInput) {
      return godotTargetResultSchema.parse(
        decode(await getGodotTarget(JSON.stringify({ projectId })))
      );
    },
    async inspectGodotTarget(input: InspectGodotTargetInput, picked?: string) {
      return godotTargetInspectionResultSchema.parse(
        decode(await inspectGodotTarget(JSON.stringify(input), picked))
      );
    },
    async saveGodotTarget(input: SaveGodotTargetInput, picked: string) {
      return godotTargetResultSchema.parse(
        decode(await saveGodotTarget(JSON.stringify(input), picked))
      );
    },
    async godotClip(input: GodotClipInput) {
      return godotClipResultSchema.parse(
        decode(await godotClip(JSON.stringify(input)))
      );
    },
    async startGodotClip(input: StartGodotClipInput) {
      return godotClipDeliveryResultSchema.parse(
        decode(await startGodotClip(JSON.stringify(input)))
      );
    },
    async advanceGodotClip(input: GodotDeliveryInput) {
      return godotClipDeliveryResultSchema.parse(
        decode(await advanceGodotClip(JSON.stringify(input)))
      );
    },
    async returnGodotClip(input: GodotDeliveryInput) {
      return godotClipDeliveryResultSchema.parse(
        decode(await returnGodotClip(JSON.stringify(input)))
      );
    },
    async recordGodotCheck(input: RecordGodotCheckInput) {
      return godotClipDeliveryResultSchema.parse(
        decode(await recordGodotCheck(JSON.stringify(input)))
      );
    },
    async godotClipSet(input: GodotClipSetInput) {
      return godotClipSetResultSchema.parse(
        decode(await godotClipSet(JSON.stringify(input)))
      );
    },
    async startGodotClipSet(input: StartGodotClipSetInput) {
      return godotClipSetDeliveryResultSchema.parse(
        decode(await startGodotClipSet(JSON.stringify(input)))
      );
    },
    async advanceGodotClipSet(input: GodotDeliveryInput) {
      return godotClipSetDeliveryResultSchema.parse(
        decode(await advanceGodotClipSet(JSON.stringify(input)))
      );
    },
    async returnGodotClipSet(input: GodotDeliveryInput) {
      return godotClipSetDeliveryResultSchema.parse(
        decode(await returnGodotClipSet(JSON.stringify(input)))
      );
    },
    async recordGodotClipSetCheck(input: RecordGodotCheckInput) {
      return godotClipSetDeliveryResultSchema.parse(
        decode(await recordGodotClipSetCheck(JSON.stringify(input)))
      );
    },
    async godotTileset(input: GodotTilesetInput) {
      return godotTilesetResultSchema.parse(
        decode(await godotTileset(JSON.stringify(input)))
      );
    },
    async godotTilesetPicture(input: GodotTilesetInput) {
      return decodeGodotTilesetPicture(
        await godotTilesetPicture(JSON.stringify(input))
      );
    },
    async startGodotTileset(input: StartGodotTilesetInput) {
      return godotTilesetDeliveryResultSchema.parse(
        decode(await startGodotTileset(JSON.stringify(input)))
      );
    },
    async advanceGodotTileset(input: GodotDeliveryInput) {
      return godotTilesetDeliveryResultSchema.parse(
        decode(await advanceGodotTileset(JSON.stringify(input)))
      );
    },
    async returnGodotTileset(input: GodotDeliveryInput) {
      return godotTilesetDeliveryResultSchema.parse(
        decode(await returnGodotTileset(JSON.stringify(input)))
      );
    },
    async recordGodotTilesetCheck(input: RecordGodotTilesetCheckInput) {
      return godotTilesetDeliveryResultSchema.parse(
        decode(await recordGodotTilesetCheck(JSON.stringify(input)))
      );
    },
    async sentTilesets(input: ProjectAssetsInput) {
      return sentTilesetsResultSchema.parse(
        decode(await sentTilesets(JSON.stringify(input)))
      );
    },
    async godotUiKit(input: GodotUiKitInput) {
      return godotUiKitResultSchema.parse(
        decode(await godotUiKit(JSON.stringify(input)))
      );
    },
    async startGodotUiKit(input: StartGodotUiKitInput) {
      return godotUiKitDeliveryResultSchema.parse(
        decode(await startGodotUiKit(JSON.stringify(input)))
      );
    },
    async advanceGodotUiKit(input: GodotDeliveryInput) {
      return godotUiKitDeliveryResultSchema.parse(
        decode(await advanceGodotUiKit(JSON.stringify(input)))
      );
    },
    async returnGodotUiKit(input: GodotDeliveryInput) {
      return godotUiKitDeliveryResultSchema.parse(
        decode(await returnGodotUiKit(JSON.stringify(input)))
      );
    },
    async godotUiKitPicturePath(input: GodotUiKitFileInput) {
      const result = godotUiKitPicturePathResultSchema.parse(
        decode(await godotUiKitPicturePath(JSON.stringify(input)))
      );
      return "Ok" in result ? result.Ok : null;
    },
    async godotDeliveryPath(input: GodotDeliveryInput) {
      const result = godotDeliveryPathResultSchema.parse(
        decode(await godotDeliveryPath(JSON.stringify(input)))
      );
      return "Ok" in result ? result.Ok : null;
    },
    async planGodotDelivery(input: WritePngInput) {
      return godotDeliveryPlanResultSchema.parse(
        decode(await planGodotDelivery(JSON.stringify(input)))
      );
    },
    async deliverToGodot(input: DeliverToGodotInput) {
      return godotDeliveryResultSchema.parse(
        decode(await deliverToGodot(JSON.stringify(input)))
      );
    },
    async writeExportPng(
      input: WritePngInput,
      file: string,
      confirmedVersion: string | null
    ) {
      const output = await writeExportPng(
        JSON.stringify(input),
        file,
        confirmedVersion
      );
      return writePngResultSchema.parse(decode(output));
    },
    async prepareExportPng(input: WritePngInput) {
      return preparePngResultSchema.parse(
        decode(await prepareExportPng(JSON.stringify(input)))
      );
    },
    async approveCandidate(input: ApprovalInput) {
      return approvalResultSchema.parse(
        decode(await approveCandidate(JSON.stringify(input)))
      );
    },
    async inspectImport(
      input: ProjectAssetsInput,
      file: string,
      selectionId: string
    ): Promise<ImportInspectionResult> {
      const output = await inspectImportPng(JSON.stringify(input), file);
      if (
        typeof output !== "object" ||
        output === null ||
        !("result" in output)
      ) {
        throw new TypeError("Invalid import inspection result");
      }
      const result = importMetadataResultSchema.parse(decode(output.result));
      if ("Err" in result) {
        return result;
      }
      const preview = pngDataUrl("png" in output ? output.png : null);
      if (preview === null) {
        throw new TypeError("Missing import preview");
      }
      return { Ok: { ...result.Ok, preview, file, selectionId } };
    },
    async inspectFolder(folder: string) {
      return folderInspectionResultSchema.parse(
        decode(await inspectProjectFolder(folder))
      );
    },
    async importPng(
      input: Omit<ConfirmImportInput, "selectionId" | "actionId">,
      file: string,
      expectedHash: string,
      actionId: string | undefined
    ) {
      return importResultSchema.parse(
        decode(
          await importPng(JSON.stringify(input), file, expectedHash, actionId)
        )
      );
    },
    async discardCandidates(input: DiscardCandidatesInput) {
      return discardResultSchema.parse(
        decode(await discardCandidates(JSON.stringify(input)))
      );
    },
    async restoreDiscarded(input: RestoreDiscardedInput) {
      return restoreResultSchema.parse(
        decode(await restoreDiscarded(JSON.stringify(input)))
      );
    },
    async listImports(input: ProjectAssetsInput) {
      return importedCandidatesResultSchema.parse(
        decode(await listImports(JSON.stringify(input)))
      );
    },
    async importedSourcePreview(input: ImportedSourceInput) {
      return pngDataUrl(await importedSourcePreview(JSON.stringify(input)));
    },
    async cancelJob(input: CancelJobInput) {
      return jobResultSchema.parse(
        decode(await cancelGenerationJob(input.projectId, input.jobId))
      );
    },
    async usageLimit() {
      return usageLimitResultSchema.parse(decode(await generationUsageLimit()));
    },
    async recheckUsageLimit() {
      return usageLimitResultSchema.parse(
        decode(await recheckGenerationUsageLimit())
      );
    },
    async continueAfterLimit(projectId: string) {
      return usageLimitResultSchema.parse(
        decode(await continueGenerationAfterLimit(projectId))
      );
    },
    async previewCandidate(input: CandidatePreviewInput) {
      const bytes = await candidatePreview(
        input.projectId,
        input.jobId,
        input.resultId,
        input.original
      );
      return jobPreview(bytes);
    },
    async previewClip(input: ClipPreviewInput) {
      return decodeClipPreview(await clipPreview(JSON.stringify(input)));
    },
    async editClipReview(input: ClipReviewEditInput) {
      return decodeClipPreview(await editClipReview(JSON.stringify(input)));
    },
    async listClips(input: ProjectAssetsInput) {
      return clipListResultSchema.parse(
        decode(await listClips(JSON.stringify(input)))
      );
    },
    async openClip(input: OpenClipInput) {
      return decodeOpenedClip(await openClip(JSON.stringify(input)));
    },
    async spriteSheet(input: SpriteSheetInput) {
      return decodeSpriteSheet(await spriteSheet(JSON.stringify(input)));
    },
    async editClip(input: EditClipInput) {
      return clipDocumentResultSchema.parse(
        decode(await editClip(JSON.stringify(input)))
      );
    },
    async approveClip(input: ApproveClipInput) {
      return clipDocumentResultSchema.parse(
        decode(await approveClip(JSON.stringify(input)))
      );
    },
    async characterViews(input: CharacterViewsInput) {
      return characterViewsResultSchema.parse(
        decode(await listCharacterViews(JSON.stringify(input)))
      );
    },
    async viewPreview(input: ViewPreviewInput) {
      const result = await previewView(JSON.stringify(input));
      if (typeof result !== "object" || result === null) {
        throw new TypeError("Invalid view preview result");
      }
      const metadata = viewPreviewMetadataResultSchema.parse(
        decode(Reflect.get(result, "result"))
      );
      if ("Err" in metadata) {
        return metadata;
      }
      const png = pngDataUrl(Reflect.get(result, "png"));
      if (png === null) {
        throw new TypeError("Missing view preview");
      }
      return { Ok: { ...metadata.Ok, png } };
    },
    async approveView({ actionId, ...input }: ApproveViewInput) {
      return viewApprovalResultSchema.parse(
        decode(await approveView(JSON.stringify(input), actionId))
      );
    },
    async rejectView(input: RejectViewInput) {
      return viewRejectionResultSchema.parse(
        decode(await rejectView(JSON.stringify(input)))
      );
    },
    async characterClips(input: CharacterViewsInput) {
      return characterClipsResultSchema.parse(
        decode(await listCharacterClips(JSON.stringify(input)))
      );
    },
    async approveDirectionClip(input: ApproveDirectionClipInput) {
      return directionClipApprovalResultSchema.parse(
        decode(await approveDirectionClip(JSON.stringify(input)))
      );
    },
    async previewClipMatch(input: ClipMatchInput) {
      return decodeClipMatch(await previewClipMatch(JSON.stringify(input)));
    },
    async saveClipMatch(input: SaveClipMatchInput) {
      return savedClipMatchResultSchema.parse(
        decode(await saveClipMatch(JSON.stringify(input)))
      );
    },
    async rejectDirectionClip(input: RejectDirectionClipInput) {
      return directionClipRejectionResultSchema.parse(
        decode(await rejectDirectionClip(JSON.stringify(input)))
      );
    },
    async listTilesets(input: ProjectAssetsInput) {
      return tilesetListResultSchema.parse(
        decode(await listTilesets(JSON.stringify(input)))
      );
    },
    async coverTileset(input: ImportedSourceInput) {
      const result = await coverTileset(JSON.stringify(input), appData);
      if (typeof result !== "object" || result === null) {
        throw new TypeError("Invalid tileset cover result");
      }
      const metadata = nativeTilesetCoverResultSchema.parse(
        decode(Reflect.get(result, "result"))
      );
      if ("Err" in metadata) {
        return metadata;
      }
      const image = pngDataUrl(Reflect.get(result, "png"));
      if (image === null) {
        throw new TypeError("Missing tileset cover");
      }
      return { Ok: { ...metadata.Ok, image } };
    },
    async inspectTileset(input: ImportedSourceInput) {
      return decodeTilesetInspection(
        await inspectTileset(JSON.stringify(input))
      );
    },
    async deriveTileset({ actionId, input }: DeriveTilesetInput) {
      return tilesetStepResultSchema.parse(
        decode(await deriveTileset(JSON.stringify(input), actionId))
      );
    },
    async approveTileset({ actionId, input }: ApproveTilesetInput) {
      return tilesetApprovalResultSchema.parse(
        decode(await approveTileset(JSON.stringify(input), actionId))
      );
    },
    async drawTerrain(input: DrawTerrainInput, actionId: string) {
      return decodeTerrainPicture(
        await drawTerrain(JSON.stringify(input), actionId)
      );
    },
    async buildTerrain({ actionId, input }: BuildTerrainInput) {
      return tilesetStepResultSchema.parse(
        decode(await buildTerrain(JSON.stringify(input), actionId))
      );
    },
    async terrainSource(input: TerrainSourceInput) {
      return decodeTerrainPicture(await terrainSource(JSON.stringify(input)));
    },
    async previewReference(input: ReferencePreviewInput) {
      const bytes = await referencePreview(input.projectId, input.revisionId);
      return jobPreview(bytes);
    },
    async previewApprovedRevision(input: ApprovedRevisionPreviewInput) {
      const bytes = await approvedRevisionPreview(
        input.projectId,
        input.revisionId
      );
      return jobPreview(bytes).Ok ?? null;
    },
    async startJob(input: StartJob) {
      return jobResultSchema.parse(
        decode(await startGenerationJob(JSON.stringify(input)))
      );
    },
    async retrySlot(input: RetrySlot) {
      return jobResultSchema.parse(
        decode(await retryGenerationSlot(JSON.stringify(input)))
      );
    },
    async listJobs(projectId: string) {
      return jobListResultSchema.parse(
        decode(await listGenerationJobs(projectId))
      );
    },
    async journalStatus(projectId: string) {
      return journalStatusResultSchema.parse(
        decode(await generationJournalStatus(projectId))
      );
    },
    async setJournalAside(projectId: string) {
      return journalSetAsideResultSchema.parse(
        decode(await setGenerationJournalAside(projectId))
      );
    },
    async quitImpact() {
      return quitImpactSchema.parse(decode(await inspectQuitImpact()));
    },
    codexEnabled() {
      const enabled = codexEnabled();
      if (typeof enabled !== "boolean") {
        throw new TypeError("Invalid Codex enable state");
      }
      return enabled;
    },
    async setCodexEnabled(value: boolean) {
      const enabled = await setCodexEnabled(value);
      if (typeof enabled !== "boolean") {
        throw new TypeError("Invalid Codex enable state");
      }
      return enabled;
    },
    currentDiagnosis() {
      return codexDiagnosisSchema
        .nullable()
        .parse(decode(currentCodexDiagnosis()));
    },
    clearDiagnosis() {
      clearCodexDiagnosis();
    },
    async createProject(folder: string, name: string) {
      return projectResultSchema.parse(
        decode(await createProject(folder, name))
      );
    },
    async openProject(folder: string) {
      return projectResultSchema.parse(decode(await openProject(folder)));
    },
    async closeProject() {
      return projectCloseResultSchema.parse(decode(await closeProject()));
    },
    async waitForClosedProjects() {
      const drained: unknown = await waitForClosedProjects();
      if (typeof drained !== "boolean") {
        throw new TypeError("Invalid project drain result");
      }
      return drained;
    },
    async currentProjectIdentity() {
      return projectIdentitySchema
        .nullable()
        .parse(decode(await currentProjectIdentity()));
    },
    async currentProject() {
      return currentProjectResultSchema.parse(decode(await currentProject()));
    },
    coreVersion: version,
    async diagnoseCodex(executable: string | undefined) {
      const result: unknown = await diagnoseCodex(executable);
      if (typeof result !== "string") {
        throw new TypeError("Invalid Codex diagnostic result");
      }
      return codexDiagnosisSchema.parse(JSON.parse(result));
    },
  };
};
