import { oc } from "@orpc/contract";
import { z } from "zod";

import { codexDiagnosisSchema } from "./ai-connection/codex";
import { clipsContract } from "./animations/clip-editor";
import { approvalContract } from "./assets/approval";
import { discardContract } from "./assets/discard";
import { assetsContract } from "./assets/import-png";
import { charactersContract } from "./characters/character";
import { directionClipsContract } from "./characters/clips";
import { viewsContract } from "./characters/views";
import { backgroundContract } from "./editing/background";
import { colorVariantContract } from "./editing/color-variant";
import { hdResizeContract } from "./editing/hd-resize";
import { integerScaleContract } from "./editing/integer-scale";
import { cleanupContract } from "./editing/manual-cleanup";
import { editingContract } from "./editing/palette-lock";
import { paletteRemapContract } from "./editing/palette-remap";
import { pixelGridContract } from "./editing/pixel-grid";
import { godotContract } from "./exports/godot";
import { godotClipContract } from "./exports/godot-clip";
import { godotClipSetContract } from "./exports/godot-clip-set";
import { godotTilesetContract } from "./exports/godot-tileset";
import { godotUiKitContract } from "./exports/godot-ui-kit";
import { exportsContract } from "./exports/inspect-png";
import { writePngContract } from "./exports/write-png";
import { jobsContract } from "./jobs/job";
import { libraryContract } from "./library/gallery";
import { libraryNotesContract } from "./library/notes";
import { libraryRecordContract } from "./library/record";
import { assetTagsContract } from "./library/tags";
import { projectsContract } from "./projects/project";
import { referencesContract } from "./references/reference-set";
import { stylesContract } from "./styles/palette";
import { styleProfileContract } from "./styles/style-profile";
import { tilesetsContract } from "./tilesets/tileset";
import { uiKitsContract } from "./ui-kits/nine-slice";
import { vfxContract } from "./vfx/effect";

export {
  clipPreviewInputSchema,
  clipPreviewSchema,
  clipReviewEditInputSchema,
  motionClipOptions,
  motionReplacement,
  isMotionSize,
  motionSettings,
  nativeClipPreviewSchema,
} from "./animations/clip";
export type {
  ClipPreview,
  ClipOptions,
  ClipPreviewInput,
  ClipReviewEditInput,
  ReplacementChoice,
} from "./animations/clip";

export {
  approveClipInputSchema,
  clipDocumentResultSchema,
  clipErrors,
  clipFrameLongestMs,
  clipListResultSchema,
  clipPixelLimit,
  editClipInputSchema,
  nativeOpenedClipResultSchema,
  nativeSpriteSheetResultSchema,
  openClipInputSchema,
  spriteSheetInputSchema,
} from "./animations/clip-editor";
export type {
  ApproveClipInput,
  ClipAction,
  ClipAsset,
  ClipChange,
  ClipDirection,
  ClipDocument,
  ClipError,
  ClipFrame,
  ClipList,
  ClipLoopMeasure,
  ClipLoopNote,
  ClipTarget,
  ClipTrack,
  EditClipInput,
  OpenClipInput,
  OpenedClip,
  SpriteSheet,
  SpriteSheetInput,
} from "./animations/clip-editor";

export {
  TILE_SIZE_MAX,
  TILE_SIZE_MIN,
  TILESET_TEXT_MAX_LENGTH,
  tilesetIntentSchema,
  tilesetPrompt,
} from "./tilesets/intent";
export type { TilesetContent, TilesetIntent } from "./tilesets/intent";
export {
  TERRAIN_TILES,
  approveTilesetInputSchema,
  buildTerrainInputSchema,
  deriveTilesetInputSchema,
  drawTerrainInputSchema,
  nativeTerrainPictureResultSchema,
  nativeTilesetInspectionResultSchema,
  nativeTilesetCoverResultSchema,
  terrainSourceInputSchema,
  tilesetApprovalResultSchema,
  tilesetErrors,
  tilesetErrorSchema,
  tilesetListResultSchema,
  tilesetStepResultSchema,
} from "./tilesets/tileset";
export type {
  ApproveTilesetInput,
  BuildTerrainInput,
  DeriveTilesetInput,
  DrawTerrainInput,
  TerrainOrigin,
  TerrainPicture,
  TerrainPictureResult,
  TerrainSource,
  TerrainSourceInput,
  TerrainSourceRef,
  TerrainSources,
  Tileset,
  TilesetApprovalResult,
  TilesetCandidate,
  TilesetCover,
  TilesetCoverResult,
  TilesetErrorCode,
  TilesetInspection,
  TilesetInspectionResult,
  TilesetListResult,
  TilesetRevision,
  TilesetStep,
  TilesetStepResult,
  TilesetStorageFull,
} from "./tilesets/tileset";

export {
  CHARACTER_NOTE_MAX_LENGTH,
  MAX_CHARACTER_LINKS,
  characterCardResultSchema,
  characterCardsResultSchema,
  characterErrors,
  linkCharacterAssetInputSchema,
  unlinkCharacterAssetInputSchema,
} from "./characters/character";
export type {
  CharacterCard,
  CharacterCardResult,
  CharacterCards,
  CharacterCardsResult,
  CharacterLink,
  CharacterLinkKind,
  LinkCharacterAssetInput,
  UnlinkCharacterAssetInput,
} from "./characters/character";

export {
  cameraAngleSchema,
  facingSchema,
  VIEW_SIZE_MAX,
  VIEW_SIZE_MIN,
  viewIntentSchema,
} from "./characters/view-intent";
export type {
  CameraAngle,
  CarriedItem,
  Facing,
  ViewIntent,
  ViewPlan,
} from "./characters/view-intent";
export {
  approveViewInputSchema,
  characterViewsInputSchema,
  characterViewsResultSchema,
  rejectViewInputSchema,
  VIEW_NOTE_MAX_LENGTH,
  viewApprovalResultSchema,
  viewErrors,
  viewErrorSchema,
  viewPreviewInputSchema,
  viewPreviewMetadataResultSchema,
  viewPreviewResultSchema,
  viewRejectionResultSchema,
} from "./characters/views";
export type {
  ApproveViewInput,
  CharacterView,
  CharacterViews,
  CharacterViewsInput,
  CharacterViewsResult,
  RejectViewInput,
  ViewApprovalResult,
  ViewChecks,
  ViewPreview,
  ViewPreviewInput,
  ViewPreviewResult,
  ViewRejection,
  ViewRejectionResult,
} from "./characters/views";

export {
  approveDirectionClipInputSchema,
  characterClipsResultSchema,
  clipDirectionErrors,
  clipDirectionErrorSchema,
  directionClipApprovalResultSchema,
  directionClipRejectionResultSchema,
  nativeClipMatchResultSchema,
  rejectDirectionClipInputSchema,
  savedClipMatchResultSchema,
} from "./characters/clips";
export type {
  ActionClips,
  ApproveDirectionClipInput,
  CharacterClips,
  CharacterClipsResult,
  DirectionClip,
  DirectionClipApprovalResult,
  DirectionClipRejectionResult,
  ClipMatchResult,
  RejectDirectionClipInput,
  SavedClipMatchResult,
} from "./characters/clips";
export {
  clipMatchInputSchema,
  clipMatchSchema,
  clipMaterialNameLength,
  saveClipMatchInputSchema,
} from "./characters/clip-match";
export type {
  ClipMatch,
  ClipMatchGroup,
  ClipMatchInput,
  ColorFamily,
  SaveClipMatchInput,
} from "./characters/clip-match";

export { workspaceShortcuts } from "./system/shortcuts";
export { projectChangeSchema } from "./projects/project";
export type { ProjectChange } from "./projects/project";
export { codexDiagnosisSchema } from "./ai-connection/codex";
export type { CodexDiagnosis } from "./ai-connection/codex";

export {
  createProjectInputSchema,
  projectSchema,
  projectErrorSchema,
  projectErrors,
  projectResultSchema,
  currentProjectResultSchema,
  projectIdentitySchema,
  projectCloseResultSchema,
  workerShutdownResultSchema,
  folderInspectionResultSchema,
  openedProjectSchema,
  recentProjectSchema,
  appCommandSchema,
} from "./projects/project";
export type {
  AppCommand,
  OpenedProject,
  RecentProject,
  DamagedRecord,
  Project,
  ProjectResult,
  CurrentProjectResult,
  ProjectCloseResult,
  WorkerShutdownResult,
  FolderInspection,
  FolderInspectionResult,
} from "./projects/project";

export {
  jobErrors,
  jobErrorSchema,
  jobSchema,
  jobResultSchema,
  jobListResultSchema,
  startJobDraftSchema,
  PROMPT_MAX_UTF16_UNITS,
  startJobInputSchema,
  generationSettingsSchema,
  cancelJobInputSchema,
  usageLimitResultSchema,
  journalStatusResultSchema,
  journalSetAsideResultSchema,
  retrySlotInputSchema,
} from "./jobs/job";
export type {
  GenerationJob,
  StartJob,
  GenerationSettings,
  RetrySlot,
  JobResult,
  JobListResult,
  CandidatePreviewInput,
  ReferencePreviewInput,
  CancelJobInput,
  UsageLimitResult,
  JournalStatusResult,
  JournalSetAsideResult,
} from "./jobs/job";

export { uiKitIntentSchema, uiKitPieceSchema } from "./ui-kits/intent";
export {
  drawNineSliceInputSchema,
  nativeNineSliceDrawingResultSchema,
  NINE_SLICE_MAX_SIZE,
  nineSliceMarginsInputSchema,
  nineSliceMarginsResultSchema,
  saveNineSliceInputSchema,
} from "./ui-kits/nine-slice";
export type {
  DrawNineSliceInput,
  NineSliceDrawing,
  NineSliceDrawingResult,
  NineSliceFill,
  NineSliceMargins,
  NineSliceMarginsInput,
  NineSliceMarginsResult,
  NineSliceSettings,
  SaveNineSliceInput,
} from "./ui-kits/nine-slice";
export type { UiKitIntent, UiKitPiece } from "./ui-kits/intent";
export {
  VFX_PART_LIMIT,
  vfxIntentSchema,
  vfxPartRoleSchema,
  vfxTargetSizes,
} from "./vfx/intent";
export type { VfxIntent, VfxPartRole } from "./vfx/intent";
export {
  nativeVfxEditResultSchema,
  nativeVfxEffectResultSchema,
  nativeVfxSendPreviewResultSchema,
  vfxRecipeSchema,
  saveVfxEditInputSchema,
  saveVfxEditResultSchema,
  vfxCandidatesInputSchema,
  vfxCandidatesResultSchema,
  vfxEditInputSchema,
  vfxEditSchema,
  vfxEffectInputSchema,
  vfxEffectSchema,
  vfxErrors,
  vfxSendPreviewInputSchema,
  vfxSendPreviewSchema,
} from "./vfx/effect";
export type {
  SaveVfxEditInput,
  VfxCandidate,
  VfxCandidatesInput,
  VfxEdit,
  VfxEditInput,
  VfxEffect,
  VfxEffectInput,
  VfxMeasure,
  VfxRecipe,
  VfxResult,
  VfxSendPreview,
  VfxSendPreviewInput,
} from "./vfx/effect";

export { jobNoticeSchema } from "./jobs/notice";
export type { JobNotice } from "./jobs/notice";

export { usageLimitSchema } from "./jobs/usage-limit";
export type { UsageLimit } from "./jobs/usage-limit";

export { journalSetAsideSchema, journalStatusSchema } from "./jobs/journal";
export type { JournalSetAside, JournalStatus } from "./jobs/journal";

export {
  importErrorSchema,
  importErrors,
  projectAssetsInputSchema,
  importedSourceInputSchema,
  importResultSchema,
  importedCandidatesResultSchema,
  importMetadataResultSchema,
  importInspectionSchema,
  confirmImportInputSchema,
} from "./assets/import-png";
export {
  discardCandidatesInputSchema,
  discardErrorSchema,
  discardErrors,
  discardResultSchema,
  restoreDiscardedInputSchema,
  restoreResultSchema,
} from "./assets/discard";
export type {
  DiscardCandidatesInput,
  DiscardResult,
  RestoreDiscardedInput,
  RestoreResult,
} from "./assets/discard";
export type { Candidate, ResultMetadata } from "./assets/candidate";
export type {
  ProjectAssetsInput,
  ImportedSourceInput,
  ImportResult,
  ImportedCandidatesResult,
  ConfirmImportInput,
  ImportInspection,
  ImportInspectionResult,
} from "./assets/import-png";

export {
  REFERENCE_LIMIT,
  jobReferencesSchema,
  referencePurposeSchema,
} from "./references/picked";
export type {
  JobReferences,
  PickedReference,
  ReferencePurpose,
} from "./references/picked";
export {
  REFERENCE_SET_NAME_MAX_LENGTH,
  answerReferenceCheckInputSchema,
  deleteReferenceSetInputSchema,
  deleteReferenceSetResultSchema,
  listReferenceChecksInputSchema,
  listReferenceSetsResultSchema,
  referenceChecksResultSchema,
  referenceErrorSchema,
  referenceErrors,
  saveReferenceSetInputSchema,
  saveReferenceSetResultSchema,
} from "./references/reference-set";
export type {
  AnswerReferenceCheckInput,
  DeleteReferenceSetInput,
  DeleteReferenceSetResult,
  ListReferenceChecksInput,
  ListReferenceSetsResult,
  ReferenceCheck,
  ReferenceChecksResult,
  ReferenceSet,
  ReferenceSetItem,
  ReferenceSetList,
  SaveReferenceSetInput,
  SaveReferenceSetResult,
} from "./references/reference-set";

export {
  listPalettesInputSchema,
  savePaletteInputSchema,
  savePaletteResultSchema,
  listPalettesResultSchema,
  paletteErrorSchema,
  paletteErrors,
} from "./styles/palette";
export type {
  Palette,
  DamagedPalette,
  PaletteList,
  ListPalettesInput,
  SavePaletteInput,
  SavePaletteResult,
  ListPalettesResult,
} from "./styles/palette";

export {
  getStyleProfileInputSchema,
  getStyleProfileResultSchema,
  saveStyleProfileInputSchema,
  saveStyleProfileResultSchema,
  styleProfileErrorSchema,
  styleProfileRulesLimit,
  referenceNameLimit,
  styleProfileErrors,
} from "./styles/style-profile";
export type {
  StyleProfile,
  GetStyleProfileInput,
  GetStyleProfileResult,
  SaveStyleProfileInput,
  SaveStyleProfileResult,
} from "./styles/style-profile";

export {
  applyPaletteLockInputSchema,
  paletteLockErrorSchema,
  paletteLockErrors,
  paletteLockResultSchema,
  paletteLockListResultSchema,
} from "./editing/palette-lock";
export type {
  ApplyPaletteLockInput,
  ApplyPaletteLockResult,
  PaletteLockListResult,
  PaletteLockResult,
} from "./editing/palette-lock";

export {
  applyPixelGridInputSchema,
  savePixelGridInputSchema,
  gridPreviewMetadataResultSchema,
  gridPreviewResultSchema,
  pixelGridErrorSchema,
  pixelGridErrors,
  pixelGridInspectionResultSchema,
  pixelGridResultSchema,
  pixelGridSchema,
  targetSizeSchema,
  maxPixelGridTargetEdge,
  pixelGridListResultSchema,
} from "./editing/pixel-grid";
export type {
  ApplyPixelGridInput,
  SavePixelGridInput,
  GridColors,
  GridPreview,
  GridPreviewResult,
  PixelGrid,
  PixelGridInspection,
  PixelGridResult,
  PixelGridInspectionResult,
  ApplyPixelGridResult,
  PixelGridListResult,
} from "./editing/pixel-grid";

export {
  applyHdResizeInputSchema,
  hdFitSchema,
  hdResizeErrors,
  hdResizeErrorSchema,
  hdResizeFits,
  hdResizeRecipeSchema,
  hdResizeResultSchema,
  hdTargetSizeSchema,
} from "./editing/hd-resize";
export type {
  ApplyHdResizeInput,
  ApplyHdResizeResult,
  HdFit,
  HdResizeRecipe,
} from "./editing/hd-resize";

export {
  applyIntegerScaleInputSchema,
  integerScaleErrorSchema,
  integerScaleErrors,
  integerScaleResultSchema,
  integerScaleListResultSchema,
  scaleRemovalPreviewMetadataResultSchema,
  scaleRemovalPreviewResultSchema,
  scaleRemovalResultSchema,
} from "./editing/integer-scale";
export type {
  ApplyIntegerScaleInput,
  ApplyIntegerScaleResult,
  IntegerScaleResult,
  IntegerScaleListResult,
  RemoveIntegerScaleInput,
  ScaleRemovalPreviewResult,
  ScaleRemovalResult,
} from "./editing/integer-scale";

export {
  catalogNeedsRebuildResultSchema,
  gallerySchema,
  galleryErrors,
  galleryPreviewInputSchema,
  galleryListResultSchema,
  galleryPreviewMetadataResultSchema,
  galleryPreviewResultSchema,
} from "./library/gallery";
export type {
  CatalogNeedsRebuildResult,
  Gallery,
  GalleryCandidate,
  GalleryListResult,
  GalleryPreviewInput,
  GalleryPreviewResult,
} from "./library/gallery";

export {
  galleryListInputSchema,
  MAX_ASSET_TAG_LENGTH,
  MAX_ASSET_TAGS,
  MAX_LIBRARY_SEARCH_LENGTH,
  saveAssetTagsErrors,
  saveAssetTagsInputSchema,
  saveAssetTagsResultSchema,
} from "./library/tags";
export type {
  GalleryListInput,
  SaveAssetTagsInput,
  SaveAssetTagsResult,
} from "./library/tags";
export {
  libraryNoteErrors,
  renameAssetInputSchema,
  renameAssetResultSchema,
  saveSetAsideInputSchema,
  setAsideResultSchema,
} from "./library/notes";
export type {
  RenameAssetInput,
  RenameAssetResult,
  SaveSetAsideInput,
  SetAsideResult,
} from "./library/notes";
export { libraryRecordResultSchema } from "./library/record";
export type {
  LibraryRecord,
  LibraryRecordInput,
  LibraryRecordResult,
} from "./library/record";

export const versionSchema = z.object({
  appVersion: z.string().min(1),
  coreVersion: z.string().min(1),
});

export type Version = z.infer<typeof versionSchema>;

export const contract = {
  version: oc.output(versionSchema),
  projects: projectsContract,
  assets: { ...assetsContract, ...approvalContract, ...discardContract },
  exports: {
    ...exportsContract,
    ...writePngContract,
    ...godotContract,
    ...godotClipContract,
    ...godotClipSetContract,
    ...godotTilesetContract,
    ...godotUiKitContract,
  },
  library: {
    ...libraryContract,
    ...assetTagsContract,
    record: libraryRecordContract,
  },
  libraryNotes: libraryNotesContract,
  styles: { ...stylesContract, ...styleProfileContract },
  editing: {
    ...editingContract,
    ...paletteRemapContract,
    ...pixelGridContract,
    ...integerScaleContract,
    ...hdResizeContract,
    ...backgroundContract,
    ...colorVariantContract,
    ...cleanupContract,
  },
  jobs: jobsContract,
  clips: clipsContract,
  references: referencesContract,
  characters: {
    ...charactersContract,
    ...viewsContract,
    ...directionClipsContract,
  },
  tilesets: tilesetsContract,
  uiKits: uiKitsContract,
  vfx: vfxContract,
  codex: {
    enabled: oc.output(z.boolean()),
    setEnabled: oc
      .input(z.strictObject({ enabled: z.boolean() }))
      .output(z.boolean()),
    diagnose: oc.output(codexDiagnosisSchema),
    currentDiagnosis: oc.output(codexDiagnosisSchema.nullable()),
  },
};

export {
  exportDimensionsResultSchema,
  exportInspectionErrors,
  exportInspectionErrorSchema,
} from "./exports/inspect-png";
export type { InspectPngResult, InspectedPng } from "./exports/inspect-png";
export {
  deliverToGodotInputSchema,
  godotDeliveryErrors,
  godotDeliveryErrorSchema,
  godotDeliveryPlanResultSchema,
  godotDeliveryPlanSchema,
  godotDeliveryResultSchema,
  godotTargetErrors,
  godotTargetErrorSchema,
  godotTargetInspectionResultSchema,
  godotTargetInspectionSchema,
  godotTargetResultSchema,
  godotTargetSchema,
  inspectGodotTargetInputSchema,
  saveGodotTargetInputSchema,
} from "./exports/godot";
export {
  godotClipCheckPoints,
  godotClipDeliveryResultSchema,
  godotClipDeliverySchema,
  godotClipErrors,
  godotClipInputSchema,
  godotClipResultSchema,
  godotClipViewSchema,
  godotDeliveryInputSchema,
  godotDeliveryPathRequestSchema,
  godotDeliveryPathResultSchema,
  recordGodotCheckInputSchema,
  startGodotClipInputSchema,
} from "./exports/godot-clip";
export type {
  GodotClipCheckPoint,
  GodotClipCheckResult,
  GodotClipCheckResults,
  GodotClipContent,
  GodotClipDelivery,
  GodotClipDeliveryFile,
  GodotClipDeliveryResult,
  GodotClipError,
  GodotClipFileOnDisk,
  GodotClipFrame,
  GodotClipInput,
  GodotClipOpenFile,
  GodotClipResult,
  GodotClipView,
  GodotDeliveryInput,
  RecordGodotCheckInput,
  StartGodotClipInput,
} from "./exports/godot-clip";
export {
  godotClipSetDeliveryResultSchema,
  godotClipSetDeliverySchema,
  godotClipSetInputSchema,
  godotClipSetResultSchema,
  godotClipSetViewSchema,
  startGodotClipSetInputSchema,
} from "./exports/godot-clip-set";
export type {
  GodotClipSetDelivery,
  GodotClipSetDeliveryFile,
  GodotClipSetDeliveryResult,
  GodotClipSetFile,
  GodotClipSetFrame,
  GodotClipSetInput,
  GodotClipSetResult,
  GodotClipSetView,
  GodotDirectionClip,
  GodotDirectionPlan,
  StartGodotClipSetInput,
} from "./exports/godot-clip-set";
export {
  godotTilesetCheckPoints,
  godotTilesetDeliveryResultSchema,
  godotTilesetDeliverySchema,
  godotTilesetErrors,
  godotTilesetInputSchema,
  godotTilesetResultSchema,
  godotTilesetViewSchema,
  nativeGodotTilesetPictureResultSchema,
  recordGodotTilesetCheckInputSchema,
  sentTilesetsInputSchema,
  sentTilesetsResultSchema,
  startGodotTilesetInputSchema,
} from "./exports/godot-tileset";
export type {
  GodotAtlasPlace,
  GodotTilesetCheckPoint,
  GodotTilesetCheckResults,
  GodotTilesetContent,
  GodotTilesetDelivery,
  GodotTilesetDeliveryResult,
  GodotTilesetError,
  GodotTilesetInput,
  GodotTilesetPicture,
  GodotTilesetPictureResult,
  GodotTilesetProblem,
  GodotTilesetResult,
  GodotTilesetView,
  RecordGodotTilesetCheckInput,
  SentTileset,
  SentTilesetsResult,
  StartGodotTilesetInput,
} from "./exports/godot-tileset";
export {
  godotUiKitDeliveryResultSchema,
  godotUiKitDeliverySchema,
  godotUiKitErrors,
  godotUiKitFileInputSchema,
  godotUiKitInputSchema,
  godotUiKitPicturePathResultSchema,
  godotUiKitPictureRequestSchema,
  godotUiKitResultSchema,
  godotUiKitViewSchema,
  startGodotUiKitInputSchema,
  UI_MANIFEST_FORMAT,
  uiManifestSchema,
} from "./exports/godot-ui-kit";
export type {
  GodotUiKitDelivery,
  GodotUiKitDeliveryResult,
  GodotUiKitError,
  GodotUiKitFileInput,
  GodotUiKitInput,
  GodotUiKitListedPicture,
  GodotUiKitPicture,
  GodotUiKitPieceView,
  GodotUiKitResult,
  GodotUiKitView,
  StartGodotUiKitInput,
  UiManifest,
} from "./exports/godot-ui-kit";
export type {
  DeliverToGodotInput,
  GodotDeliveryPlan,
  GodotDeliveryPlanResult,
  GodotDeliveryResult,
  GodotFolder,
  GodotTarget,
  GodotTargetInspection,
  GodotTargetInspectionResult,
  GodotTargetResult,
  InspectGodotTargetInput,
  SaveGodotTargetInput,
} from "./exports/godot";
export {
  exportDestinationInputSchema,
  exportDestinationCheckSchema,
  exportDialogRequestSchema,
  exportSaveFolderResultSchema,
  exportHistoryErrors,
  exportHistoryResultSchema,
  exportReceiptInputSchema,
  exportReceiptResultSchema,
  exportReceiptDestinationSchema,
  exportRetryDestinationSchema,
  writtenPngSchema,
  writePngInputSchema,
  writePngRequestSchema,
  writePngResultSchema,
  pngExportErrors,
  exportDestinationSchema,
  preparePngResultSchema,
  pngExportErrorSchema,
} from "./exports/write-png";
export type {
  ExportDestinationInput,
  ExportDestinationCheck,
  ExportSaveFolder,
  PngExportError,
  ExportHistoryEntry,
  ExportHistoryIssue,
  ExportHistoryResult,
  ExportReceiptInput,
  ExportReceiptDestination,
  ListExportsInput,
  WritePngInput,
  WritePngRequest,
  WrittenPng,
  WritePngResult,
  ReopenWrittenPngResult,
  ExportDestination,
  PreparedPng,
  PreparePngResult,
} from "./exports/write-png";

export {
  approvalInputSchema,
  approvalResultSchema,
  approvalErrorSchema,
  approvalErrors,
  assetNameSchema,
  ASSET_NAME_MAX_LENGTH,
} from "./assets/approval";
export type {
  ApprovalInput,
  ApprovedRevisionPreviewInput,
  ApprovalResult,
  Approval,
} from "./assets/approval";

export {
  applyBackgroundInputSchema,
  alphaThresholdInputSchema,
  backgroundCutoutPreviewMetadataResultSchema,
  backgroundCutoutPreviewResultSchema,
  backgroundImagePreviewMetadataResultSchema,
  backgroundImagePreviewResultSchema,
  backgroundErrors,
  backgroundErrorSchema,
  backgroundInspectionResultSchema,
  backgroundResultSchema,
  backgroundListResultSchema,
} from "./editing/background";
export type {
  ApplyBackgroundInput,
  ApplyBackgroundWriteInput,
  AlphaThresholdInput,
  AlphaThresholdWriteInput,
  BackgroundCutoutPreviewResult,
  BackgroundImagePreviewResult,
  BackgroundInspection,
  BackgroundInspectionInput,
  BackgroundInspectionResult,
  ApplyBackgroundResult,
  BackgroundListResult,
  BackgroundResult,
} from "./editing/background";

export {
  colorVariantInputSchema,
  saveColorVariantInputSchema,
  colorVariantErrors,
  colorVariantErrorSchema,
  colorVariantPreviewMetadataResultSchema,
  colorVariantPreviewResultSchema,
  colorVariantResultSchema,
  colorVariantListResultSchema,
} from "./editing/color-variant";
export type {
  ColorVariantInput,
  SaveColorVariantInput,
  ColorVariantPreviewResult,
  ColorVariantResult,
  ColorVariantListResult,
} from "./editing/color-variant";

export {
  applyPaletteRemapInputSchema,
  paletteRemapInputSchema,
  paletteRemapErrorSchema,
  paletteRemapErrors,
  paletteRemapPreviewMetadataResultSchema,
  paletteRemapPreviewResultSchema,
  paletteRemapResultSchema,
  paletteRemapListResultSchema,
} from "./editing/palette-remap";
export type {
  PaletteRemapInput,
  ApplyPaletteRemapInput,
  ApplyPaletteRemapResult,
  PaletteRemapResult,
  PaletteRemapListResult,
  PaletteRemapPreviewResult,
} from "./editing/palette-remap";

export {
  cleanupInputSchema,
  cleanupBrushSizeSchema,
  cleanupDraftWithinLimits,
  saveCleanupInputSchema,
  cleanupErrors,
  cleanupErrorSchema,
  cleanupPreviewMetadataResultSchema,
  cleanupPreviewResultSchema,
  cleanupResultSchema,
  cleanupListResultSchema,
} from "./editing/manual-cleanup";
export type {
  CleanupPoint,
  CleanupStroke,
  CleanupBrushStroke,
  CleanupClip,
  CleanupInput,
  SaveCleanupInput,
  CleanupPreview,
  CleanupPreviewResult,
  CleanupResult,
  CleanupListResult,
} from "./editing/manual-cleanup";

export { quitImpactSchema } from "./system/quit";
export type { QuitImpact } from "./system/quit";
export { trimUnicodeWhitespace } from "./text";
