import type {
  CharacterCardResult,
  CharacterCardsResult,
  LinkCharacterAssetInput,
  UnlinkCharacterAssetInput,
  ApproveViewInput,
  ApproveDirectionClipInput,
  CharacterClipsResult,
  DirectionClipApprovalResult,
  DirectionClipRejectionResult,
  RejectDirectionClipInput,
  CharacterViewsInput,
  CharacterViewsResult,
  RejectViewInput,
  ViewApprovalResult,
  ViewPreviewInput,
  ViewPreviewResult,
  ViewRejectionResult,
  CleanupInput,
  ListReferenceSetsResult,
  SaveReferenceSetInput,
  SaveReferenceSetResult,
  DeleteReferenceSetInput,
  DeleteReferenceSetResult,
  SaveCleanupInput,
  CleanupPreviewResult,
  CleanupResult,
  CleanupListResult,
  ColorVariantInput,
  SaveColorVariantInput,
  ColorVariantPreviewResult,
  ColorVariantResult,
  ColorVariantListResult,
  ApplyBackgroundInput,
  ApplyBackgroundWriteInput,
  AlphaThresholdInput,
  AlphaThresholdWriteInput,
  BackgroundCutoutPreviewResult,
  BackgroundImagePreviewResult,
  BackgroundInspectionResult,
  ApplyBackgroundResult,
  BackgroundListResult,
  CodexDiagnosis,
  ApprovalInput,
  ApprovedRevisionPreviewInput,
  ApprovalResult,
  ApplyPaletteLockInput,
  PaletteRemapInput,
  ApplyPaletteRemapInput,
  ApplyPaletteRemapResult,
  PaletteRemapListResult,
  PaletteRemapPreviewResult,
  ApplyPixelGridInput,
  SavePixelGridInput,
  ApplyHdResizeInput,
  ApplyHdResizeResult,
  ApplyIntegerScaleInput,
  ApplyIntegerScaleResult,
  IntegerScaleListResult,
  RemoveIntegerScaleInput,
  ScaleRemovalPreviewResult,
  ScaleRemovalResult,
  ApplyPixelGridResult,
  GridPreviewResult,
  PixelGridInspectionResult,
  PixelGridListResult,
  ApplyPaletteLockResult,
  PaletteLockListResult,
  SavePaletteInput,
  SaveStyleProfileInput,
  SaveStyleProfileResult,
  GetStyleProfileInput,
  GetStyleProfileResult,
  SavePaletteResult,
  ListPalettesInput,
  ListPalettesResult,
  AnswerReferenceCheckInput,
  ListReferenceChecksInput,
  ReferenceChecksResult,
  DrawNineSliceInput,
  NineSliceDrawingResult,
  NineSliceMarginsInput,
  NineSliceMarginsResult,
  SaveNineSliceInput,
  SaveVfxEditInput,
  VfxCandidate,
  VfxCandidatesInput,
  VfxEdit,
  VfxEditInput,
  VfxEffect,
  VfxEffectInput,
  VfxResult,
  VfxSendPreview,
  VfxSendPreviewInput,
  CurrentProjectResult,
  ProjectResult,
  FolderInspectionResult,
  ProjectCloseResult,
  StartJob,
  RetrySlot,
  JobResult,
  JobListResult,
  CandidatePreviewInput,
  ClipPreviewInput,
  ClipReviewEditInput,
  ClipPreview,
  ReferencePreviewInput,
  UsageLimitResult,
  JournalStatusResult,
  JournalSetAsideResult,
  CancelJobInput,
  ProjectAssetsInput,
  ImportedSourceInput,
  BackgroundInspectionInput,
  ImportResult,
  ConfirmImportInput,
  DiscardCandidatesInput,
  DiscardResult,
  RestoreDiscardedInput,
  RestoreResult,
  ImportInspectionResult,
  InspectPngResult,
  DeliverToGodotInput,
  GodotTargetResult,
  GodotTargetInspectionResult,
  GodotClipDeliveryResult,
  GodotClipInput,
  GodotClipResult,
  GodotClipSetDeliveryResult,
  GodotClipSetInput,
  GodotClipSetResult,
  GodotDeliveryInput,
  GodotTilesetDeliveryResult,
  GodotTilesetInput,
  GodotTilesetPictureResult,
  GodotTilesetResult,
  GodotUiKitDeliveryResult,
  GodotUiKitInput,
  GodotUiKitResult,
  InspectGodotTargetInput,
  RecordGodotCheckInput,
  RecordGodotTilesetCheckInput,
  SentTilesetsResult,
  SaveGodotTargetInput,
  StartGodotClipInput,
  StartGodotClipSetInput,
  StartGodotTilesetInput,
  StartGodotUiKitInput,
  GodotDeliveryPlanResult,
  GodotDeliveryResult,
  WritePngRequest,
  ListExportsInput,
  ExportHistoryResult,
  ExportReceiptInput,
  WritePngResult,
  ReopenWrittenPngResult,
  PreparePngResult,
  WritePngInput,
  ImportedCandidatesResult,
  CatalogNeedsRebuildResult,
  GalleryListInput,
  GalleryListResult,
  SaveAssetTagsInput,
  SaveAssetTagsResult,
  RenameAssetInput,
  RenameAssetResult,
  SaveSetAsideInput,
  SetAsideResult,
  GalleryPreviewInput,
  LibraryRecordInput,
  GalleryPreviewResult,
  LibraryRecordResult,
  ApproveClipInput,
  ClipMatchInput,
  ClipMatchResult,
  SaveClipMatchInput,
  SavedClipMatchResult,
  ClipDocument,
  ClipError,
  ClipList,
  EditClipInput,
  OpenClipInput,
  OpenedClip,
  SpriteSheet,
  SpriteSheetInput,
  ApproveTilesetInput,
  BuildTerrainInput,
  DeriveTilesetInput,
  DrawTerrainInput,
  TerrainPictureResult,
  TerrainSourceInput,
  TilesetApprovalResult,
  TilesetInspectionResult,
  TilesetListResult,
  TilesetCoverResult,
  TilesetStepResult,
} from "@gameartcraft/contracts";
import { contract } from "@gameartcraft/contracts";
import { implement } from "@orpc/server";

type ClipResult<T> = { Ok: T } | { Err: ClipError };

type JobPreviewResult = { Ok: string } | Extract<JobResult, { Err: string }>;

// Jobs can report a persistence or drain error after releasing the session.
export function projectWasClosed(result: ProjectCloseResult) {
  return (
    "Ok" in result ||
    result.Err === "JOB_CLOSE_FAILED" ||
    result.Err === "JOB_DRAIN_TIMEOUT"
  );
}

export function createRouter(
  appVersion: string,
  coreVersion: () => string,
  connection: {
    enabled: () => boolean;
    setEnabled: (enabled: boolean) => boolean | Promise<boolean>;
    diagnose: () => Promise<CodexDiagnosis>;
    current: () => CodexDiagnosis | null;
  },
  projects: {
    inspectFolder: () => Promise<FolderInspectionResult>;
    create: (name: string) => Promise<ProjectResult>;
    current: () => Promise<CurrentProjectResult>;
    open: () => Promise<ProjectResult>;
    close: () => Promise<ProjectCloseResult>;
  },
  jobs: {
    cancel: (input: CancelJobInput) => Promise<JobResult>;
    usageLimit: () => Promise<UsageLimitResult>;
    recheckUsageLimit: () => Promise<UsageLimitResult>;
    continueAfterLimit: (projectId: string) => Promise<UsageLimitResult>;
    preview: (input: CandidatePreviewInput) => Promise<JobPreviewResult>;
    clipPreview: (
      input: ClipPreviewInput
    ) => Promise<{ Ok: ClipPreview } | Extract<JobResult, { Err: string }>>;
    editClipReview: (
      input: ClipReviewEditInput
    ) => Promise<{ Ok: ClipPreview } | Extract<JobResult, { Err: string }>>;
    referencePreview: (
      input: ReferencePreviewInput
    ) => Promise<JobPreviewResult>;
    start: (input: StartJob) => Promise<JobResult>;
    retry: (input: RetrySlot) => Promise<JobResult>;
    list: (projectId: string) => Promise<JobListResult>;
    journal: (projectId: string) => Promise<JournalStatusResult>;
    setJournalAside: (projectId: string) => Promise<JournalSetAsideResult>;
  },
  assets: {
    approvedRevisionPreview: (
      input: ApprovedRevisionPreviewInput
    ) => Promise<string | null>;
    approve: (input: ApprovalInput) => Promise<ApprovalResult>;
    inspectImport: (
      input: ProjectAssetsInput
    ) => Promise<ImportInspectionResult>;
    discardImport: (input: ProjectAssetsInput) => null;
    importPng: (input: ConfirmImportInput) => Promise<ImportResult>;
    discardCandidates: (
      input: DiscardCandidatesInput
    ) => Promise<DiscardResult>;
    restoreDiscarded: (input: RestoreDiscardedInput) => Promise<RestoreResult>;
    listImports: (
      input: ProjectAssetsInput
    ) => Promise<ImportedCandidatesResult>;
    importedSourcePreview: (
      input: ImportedSourceInput
    ) => Promise<string | null>;
  },
  styles: {
    saveStyleProfile: (
      input: SaveStyleProfileInput
    ) => Promise<SaveStyleProfileResult>;
    getStyleProfile: (
      input: GetStyleProfileInput
    ) => Promise<GetStyleProfileResult>;
    savePalette: (input: SavePaletteInput) => Promise<SavePaletteResult>;
    listPalettes: (input: ListPalettesInput) => Promise<ListPalettesResult>;
  },
  editing: {
    previewCleanup: (input: CleanupInput) => Promise<CleanupPreviewResult>;
    undoCleanup: (input: CleanupInput) => Promise<CleanupPreviewResult>;
    applyCleanup: (input: SaveCleanupInput) => Promise<CleanupResult>;
    listCleanupResults: (
      input: ImportedSourceInput
    ) => Promise<CleanupListResult>;
    previewColorVariant: (
      input: ColorVariantInput
    ) => Promise<ColorVariantPreviewResult>;
    applyColorVariant: (
      input: SaveColorVariantInput
    ) => Promise<ColorVariantResult>;
    listColorVariants: (
      input: ImportedSourceInput
    ) => Promise<ColorVariantListResult>;
    colorVariantPreview: (input: ImportedSourceInput) => Promise<string | null>;
    inspectBackground: (
      input: BackgroundInspectionInput
    ) => Promise<BackgroundInspectionResult>;
    applyBackground: (
      input: ApplyBackgroundWriteInput
    ) => Promise<ApplyBackgroundResult>;
    previewBackgroundCutout: (
      input: ApplyBackgroundInput
    ) => Promise<BackgroundCutoutPreviewResult>;
    previewAlphaThreshold: (
      input: AlphaThresholdInput
    ) => Promise<BackgroundImagePreviewResult>;
    applyAlphaThreshold: (
      input: AlphaThresholdWriteInput
    ) => Promise<ApplyBackgroundResult>;
    listBackgroundResults: (
      input: ProjectAssetsInput
    ) => Promise<BackgroundListResult>;
    backgroundPreview: (input: ImportedSourceInput) => Promise<string | null>;
    inspectPixelGrid: (
      input: ImportedSourceInput
    ) => Promise<PixelGridInspectionResult>;
    gridInputPreview: (input: ImportedSourceInput) => Promise<string | null>;
    previewPixelGrid: (
      input: ApplyPixelGridInput
    ) => Promise<GridPreviewResult>;
    applyPixelGrid: (
      input: SavePixelGridInput
    ) => Promise<ApplyPixelGridResult>;
    listPixelGridResults: (
      input: ProjectAssetsInput
    ) => Promise<PixelGridListResult>;
    applyHdResize: (input: ApplyHdResizeInput) => Promise<ApplyHdResizeResult>;
    hdResizePreview: (input: ImportedSourceInput) => Promise<string | null>;
    applyIntegerScale: (
      input: ApplyIntegerScaleInput
    ) => Promise<ApplyIntegerScaleResult>;
    listIntegerScaleResults: (
      input: ImportedSourceInput
    ) => Promise<IntegerScaleListResult>;
    previewScaleRemoval: (
      input: ImportedSourceInput
    ) => Promise<ScaleRemovalPreviewResult>;
    removeIntegerScale: (
      input: RemoveIntegerScaleInput
    ) => Promise<ScaleRemovalResult>;
    integerScalePreview: (input: ImportedSourceInput) => Promise<string | null>;
    pixelGridPreview: (input: ImportedSourceInput) => Promise<string | null>;
    applyPaletteLock: (
      input: ApplyPaletteLockInput
    ) => Promise<ApplyPaletteLockResult>;
    listPaletteLockResults: (
      input: ProjectAssetsInput
    ) => Promise<PaletteLockListResult>;
    paletteLockPreview: (input: ImportedSourceInput) => Promise<string | null>;
    previewPaletteRemap: (
      input: PaletteRemapInput
    ) => Promise<PaletteRemapPreviewResult>;
    applyPaletteRemap: (
      input: ApplyPaletteRemapInput
    ) => Promise<ApplyPaletteRemapResult>;
    listPaletteRemapResults: (
      input: ProjectAssetsInput
    ) => Promise<PaletteRemapListResult>;
    paletteRemapPreview: (input: ImportedSourceInput) => Promise<string | null>;
  },
  exports: {
    inspectPng: (input: ProjectAssetsInput) => Promise<InspectPngResult>;
    writePng: (input: WritePngRequest) => Promise<WritePngResult>;
    preparePng: (input: WritePngInput) => Promise<PreparePngResult>;
    list: (input: ListExportsInput) => Promise<ExportHistoryResult>;
    openWrittenPng: (
      input: ExportReceiptInput
    ) => Promise<ReopenWrittenPngResult>;
    godotTarget: (input: ProjectAssetsInput) => Promise<GodotTargetResult>;
    inspectGodotTarget: (
      input: InspectGodotTargetInput
    ) => Promise<GodotTargetInspectionResult>;
    saveGodotTarget: (
      input: SaveGodotTargetInput
    ) => Promise<GodotTargetResult>;
    godotClip: (input: GodotClipInput) => Promise<GodotClipResult>;
    startGodotClip: (
      input: StartGodotClipInput
    ) => Promise<GodotClipDeliveryResult>;
    advanceGodotClip: (
      input: GodotDeliveryInput
    ) => Promise<GodotClipDeliveryResult>;
    returnGodotClip: (
      input: GodotDeliveryInput
    ) => Promise<GodotClipDeliveryResult>;
    recordGodotCheck: (
      input: RecordGodotCheckInput
    ) => Promise<GodotClipDeliveryResult>;
    godotClipSet: (input: GodotClipSetInput) => Promise<GodotClipSetResult>;
    startGodotClipSet: (
      input: StartGodotClipSetInput
    ) => Promise<GodotClipSetDeliveryResult>;
    advanceGodotClipSet: (
      input: GodotDeliveryInput
    ) => Promise<GodotClipSetDeliveryResult>;
    returnGodotClipSet: (
      input: GodotDeliveryInput
    ) => Promise<GodotClipSetDeliveryResult>;
    recordGodotClipSetCheck: (
      input: RecordGodotCheckInput
    ) => Promise<GodotClipSetDeliveryResult>;
    godotTileset: (input: GodotTilesetInput) => Promise<GodotTilesetResult>;
    godotTilesetPicture: (
      input: GodotTilesetInput
    ) => Promise<GodotTilesetPictureResult>;
    startGodotTileset: (
      input: StartGodotTilesetInput
    ) => Promise<GodotTilesetDeliveryResult>;
    advanceGodotTileset: (
      input: GodotDeliveryInput
    ) => Promise<GodotTilesetDeliveryResult>;
    returnGodotTileset: (
      input: GodotDeliveryInput
    ) => Promise<GodotTilesetDeliveryResult>;
    recordGodotTilesetCheck: (
      input: RecordGodotTilesetCheckInput
    ) => Promise<GodotTilesetDeliveryResult>;
    sentTilesets: (input: ProjectAssetsInput) => Promise<SentTilesetsResult>;
    godotUiKit: (input: GodotUiKitInput) => Promise<GodotUiKitResult>;
    startGodotUiKit: (
      input: StartGodotUiKitInput
    ) => Promise<GodotUiKitDeliveryResult>;
    advanceGodotUiKit: (
      input: GodotDeliveryInput
    ) => Promise<GodotUiKitDeliveryResult>;
    returnGodotUiKit: (
      input: GodotDeliveryInput
    ) => Promise<GodotUiKitDeliveryResult>;
    planGodotDelivery: (
      input: WritePngInput
    ) => Promise<GodotDeliveryPlanResult>;
    deliverToGodot: (
      input: DeliverToGodotInput
    ) => Promise<GodotDeliveryResult>;
  },
  library: {
    catalogNeedsRebuild: (
      input: Pick<GalleryListInput, "projectId">
    ) => Promise<CatalogNeedsRebuildResult>;
    list: (input: GalleryListInput) => Promise<GalleryListResult>;
    saveAssetTags: (input: SaveAssetTagsInput) => Promise<SaveAssetTagsResult>;
    preview: (input: GalleryPreviewInput) => Promise<GalleryPreviewResult>;
    record: (input: LibraryRecordInput) => Promise<LibraryRecordResult>;
  },
  libraryNotes: {
    renameAsset: (input: RenameAssetInput) => Promise<RenameAssetResult>;
    setAside: (input: ProjectAssetsInput) => Promise<SetAsideResult>;
    saveSetAside: (input: SaveSetAsideInput) => Promise<SetAsideResult>;
  },
  clips: {
    list: (input: ProjectAssetsInput) => Promise<ClipResult<ClipList>>;
    open: (input: OpenClipInput) => Promise<ClipResult<OpenedClip>>;
    edit: (input: EditClipInput) => Promise<ClipResult<ClipDocument>>;
    approve: (input: ApproveClipInput) => Promise<ClipResult<ClipDocument>>;
    spriteSheet: (input: SpriteSheetInput) => Promise<ClipResult<SpriteSheet>>;
  },
  tilesets: {
    list: (input: ProjectAssetsInput) => Promise<TilesetListResult>;
    inspect: (input: ImportedSourceInput) => Promise<TilesetInspectionResult>;
    cover: (input: ImportedSourceInput) => Promise<TilesetCoverResult>;
    derive: (input: DeriveTilesetInput) => Promise<TilesetStepResult>;
    approve: (input: ApproveTilesetInput) => Promise<TilesetApprovalResult>;
    drawTerrain: (input: DrawTerrainInput) => Promise<TerrainPictureResult>;
    buildTerrain: (input: BuildTerrainInput) => Promise<TilesetStepResult>;
    terrainSource: (input: TerrainSourceInput) => Promise<TerrainPictureResult>;
  },
  characters: {
    list: (input: ProjectAssetsInput) => Promise<CharacterCardsResult>;
    link: (input: LinkCharacterAssetInput) => Promise<CharacterCardResult>;
    unlink: (input: UnlinkCharacterAssetInput) => Promise<CharacterCardResult>;
    views: (input: CharacterViewsInput) => Promise<CharacterViewsResult>;
    viewPreview: (input: ViewPreviewInput) => Promise<ViewPreviewResult>;
    approveView: (input: ApproveViewInput) => Promise<ViewApprovalResult>;
    rejectView: (input: RejectViewInput) => Promise<ViewRejectionResult>;
    clips: (input: CharacterViewsInput) => Promise<CharacterClipsResult>;
    approveClip: (
      input: ApproveDirectionClipInput
    ) => Promise<DirectionClipApprovalResult>;
    rejectClip: (
      input: RejectDirectionClipInput
    ) => Promise<DirectionClipRejectionResult>;
    previewMatch: (input: ClipMatchInput) => Promise<ClipMatchResult>;
    saveMatch: (input: SaveClipMatchInput) => Promise<SavedClipMatchResult>;
  },
  references: {
    listSets: (input: ProjectAssetsInput) => Promise<ListReferenceSetsResult>;
    saveSet: (input: SaveReferenceSetInput) => Promise<SaveReferenceSetResult>;
    deleteSet: (
      input: DeleteReferenceSetInput
    ) => Promise<DeleteReferenceSetResult>;
    checks: (input: ListReferenceChecksInput) => Promise<ReferenceChecksResult>;
    answerCheck: (
      input: AnswerReferenceCheckInput
    ) => Promise<ReferenceChecksResult>;
  },
  uiKits: {
    margins: (input: NineSliceMarginsInput) => Promise<NineSliceMarginsResult>;
    saveMargins: (input: SaveNineSliceInput) => Promise<NineSliceMarginsResult>;
    drawNineSlice: (
      input: DrawNineSliceInput
    ) => Promise<NineSliceDrawingResult>;
  },
  vfx: {
    sendPreview: (
      input: VfxSendPreviewInput
    ) => Promise<VfxResult<VfxSendPreview>>;
    candidates: (
      input: VfxCandidatesInput
    ) => Promise<VfxResult<VfxCandidate[]>>;
    open: (input: VfxEffectInput) => Promise<VfxResult<VfxEffect>>;
    previewEdit: (input: VfxEditInput) => Promise<VfxResult<VfxEdit>>;
    saveEdit: (input: SaveVfxEditInput) => Promise<VfxResult<VfxCandidate>>;
  }
) {
  const os = implement(contract);
  return os.router({
    characters: {
      list: os.characters.list.handler(async ({ input, errors }) => {
        const result = await characters.list(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      views: os.characters.views.handler(async ({ input, errors }) => {
        const result = await characters.views(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      clips: os.characters.clips.handler(async ({ input, errors }) => {
        const result = await characters.clips(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      approveClip: os.characters.approveClip.handler(
        async ({ input, errors }) => {
          const result = await characters.approveClip(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      rejectClip: os.characters.rejectClip.handler(
        async ({ input, errors }) => {
          const result = await characters.rejectClip(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      previewMatch: os.characters.previewMatch.handler(
        async ({ input, errors }) => {
          const result = await characters.previewMatch(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      saveMatch: os.characters.saveMatch.handler(async ({ input, errors }) => {
        const result = await characters.saveMatch(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      link: os.characters.link.handler(async ({ input, errors }) => {
        const result = await characters.link(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      unlink: os.characters.unlink.handler(async ({ input, errors }) => {
        const result = await characters.unlink(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      viewPreview: os.characters.viewPreview.handler(
        async ({ input, errors }) => {
          const result = await characters.viewPreview(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      approveView: os.characters.approveView.handler(
        async ({ input, errors }) => {
          const result = await characters.approveView(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      rejectView: os.characters.rejectView.handler(
        async ({ input, errors }) => {
          const result = await characters.rejectView(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
    },
    references: {
      listSets: os.references.listSets.handler(async ({ input, errors }) => {
        const result = await references.listSets(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      saveSet: os.references.saveSet.handler(async ({ input, errors }) => {
        const result = await references.saveSet(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      deleteSet: os.references.deleteSet.handler(async ({ input, errors }) => {
        const result = await references.deleteSet(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      checks: os.references.checks.handler(async ({ input, errors }) => {
        const result = await references.checks(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      answerCheck: os.references.answerCheck.handler(
        async ({ input, errors }) => {
          const result = await references.answerCheck(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
    },
    uiKits: {
      margins: os.uiKits.margins.handler(async ({ input, errors }) => {
        const result = await uiKits.margins(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      saveMargins: os.uiKits.saveMargins.handler(async ({ input, errors }) => {
        const result = await uiKits.saveMargins(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      drawNineSlice: os.uiKits.drawNineSlice.handler(
        async ({ input, errors }) => {
          const result = await uiKits.drawNineSlice(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
    },
    vfx: {
      sendPreview: os.vfx.sendPreview.handler(async ({ input, errors }) => {
        const result = await vfx.sendPreview(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      candidates: os.vfx.candidates.handler(async ({ input, errors }) => {
        const result = await vfx.candidates(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      open: os.vfx.open.handler(async ({ input, errors }) => {
        const result = await vfx.open(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      previewEdit: os.vfx.previewEdit.handler(async ({ input, errors }) => {
        const result = await vfx.previewEdit(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      saveEdit: os.vfx.saveEdit.handler(async ({ input, errors }) => {
        const result = await vfx.saveEdit(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
    },
    tilesets: {
      list: os.tilesets.list.handler(async ({ input, errors }) => {
        const result = await tilesets.list(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      cover: os.tilesets.cover.handler(async ({ input, errors }) => {
        const result = await tilesets.cover(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      inspect: os.tilesets.inspect.handler(async ({ input, errors }) => {
        const result = await tilesets.inspect(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      derive: os.tilesets.derive.handler(async ({ input, errors }) => {
        const result = await tilesets.derive(input);
        if ("StorageFull" in result) {
          throw errors.STORAGE_FULL({ data: result.StorageFull });
        }
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      drawTerrain: os.tilesets.drawTerrain.handler(
        async ({ input, errors }) => {
          const result = await tilesets.drawTerrain(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      buildTerrain: os.tilesets.buildTerrain.handler(
        async ({ input, errors }) => {
          const result = await tilesets.buildTerrain(input);
          if ("StorageFull" in result) {
            throw errors.STORAGE_FULL({ data: result.StorageFull });
          }
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      terrainSource: os.tilesets.terrainSource.handler(
        async ({ input, errors }) => {
          const result = await tilesets.terrainSource(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      approve: os.tilesets.approve.handler(async ({ input, errors }) => {
        const result = await tilesets.approve(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
    },
    clips: {
      list: os.clips.list.handler(async ({ input, errors }) => {
        const result = await clips.list(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      open: os.clips.open.handler(async ({ input, errors }) => {
        const result = await clips.open(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      edit: os.clips.edit.handler(async ({ input, errors }) => {
        const result = await clips.edit(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      approve: os.clips.approve.handler(async ({ input, errors }) => {
        const result = await clips.approve(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      spriteSheet: os.clips.spriteSheet.handler(async ({ input, errors }) => {
        const result = await clips.spriteSheet(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
    },
    exports: {
      inspectPng: os.exports.inspectPng.handler(async ({ input, errors }) => {
        const result = await exports.inspectPng(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      writePng: os.exports.writePng.handler(async ({ input, errors }) => {
        const result = await exports.writePng(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      preparePng: os.exports.preparePng.handler(async ({ input, errors }) => {
        const result = await exports.preparePng(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      list: os.exports.list.handler(async ({ input, errors }) => {
        const result = await exports.list(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      godotTarget: os.exports.godotTarget.handler(async ({ input, errors }) => {
        const result = await exports.godotTarget(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      inspectGodotTarget: os.exports.inspectGodotTarget.handler(
        async ({ input, errors }) => {
          const result = await exports.inspectGodotTarget(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      godotClip: os.exports.godotClip.handler(async ({ input, errors }) => {
        const result = await exports.godotClip(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      startGodotClip: os.exports.startGodotClip.handler(
        async ({ input, errors }) => {
          const result = await exports.startGodotClip(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      advanceGodotClip: os.exports.advanceGodotClip.handler(
        async ({ input, errors }) => {
          const result = await exports.advanceGodotClip(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      returnGodotClip: os.exports.returnGodotClip.handler(
        async ({ input, errors }) => {
          const result = await exports.returnGodotClip(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      recordGodotCheck: os.exports.recordGodotCheck.handler(
        async ({ input, errors }) => {
          const result = await exports.recordGodotCheck(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      godotClipSet: os.exports.godotClipSet.handler(
        async ({ input, errors }) => {
          const result = await exports.godotClipSet(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      startGodotClipSet: os.exports.startGodotClipSet.handler(
        async ({ input, errors }) => {
          const result = await exports.startGodotClipSet(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      advanceGodotClipSet: os.exports.advanceGodotClipSet.handler(
        async ({ input, errors }) => {
          const result = await exports.advanceGodotClipSet(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      returnGodotClipSet: os.exports.returnGodotClipSet.handler(
        async ({ input, errors }) => {
          const result = await exports.returnGodotClipSet(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      recordGodotClipSetCheck: os.exports.recordGodotClipSetCheck.handler(
        async ({ input, errors }) => {
          const result = await exports.recordGodotClipSetCheck(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      godotTileset: os.exports.godotTileset.handler(
        async ({ input, errors }) => {
          const result = await exports.godotTileset(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      godotTilesetPicture: os.exports.godotTilesetPicture.handler(
        async ({ input, errors }) => {
          const result = await exports.godotTilesetPicture(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      startGodotTileset: os.exports.startGodotTileset.handler(
        async ({ input, errors }) => {
          const result = await exports.startGodotTileset(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      advanceGodotTileset: os.exports.advanceGodotTileset.handler(
        async ({ input, errors }) => {
          const result = await exports.advanceGodotTileset(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      returnGodotTileset: os.exports.returnGodotTileset.handler(
        async ({ input, errors }) => {
          const result = await exports.returnGodotTileset(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      recordGodotTilesetCheck: os.exports.recordGodotTilesetCheck.handler(
        async ({ input, errors }) => {
          const result = await exports.recordGodotTilesetCheck(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      sentTilesets: os.exports.sentTilesets.handler(
        async ({ input, errors }) => {
          const result = await exports.sentTilesets(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      godotUiKit: os.exports.godotUiKit.handler(async ({ input, errors }) => {
        const result = await exports.godotUiKit(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      startGodotUiKit: os.exports.startGodotUiKit.handler(
        async ({ input, errors }) => {
          const result = await exports.startGodotUiKit(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      advanceGodotUiKit: os.exports.advanceGodotUiKit.handler(
        async ({ input, errors }) => {
          const result = await exports.advanceGodotUiKit(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      returnGodotUiKit: os.exports.returnGodotUiKit.handler(
        async ({ input, errors }) => {
          const result = await exports.returnGodotUiKit(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      saveGodotTarget: os.exports.saveGodotTarget.handler(
        async ({ input, errors }) => {
          const result = await exports.saveGodotTarget(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      planGodotDelivery: os.exports.planGodotDelivery.handler(
        async ({ input, errors }) => {
          const result = await exports.planGodotDelivery(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      deliverToGodot: os.exports.deliverToGodot.handler(
        async ({ input, errors }) => {
          const result = await exports.deliverToGodot(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      openWrittenPng: os.exports.openWrittenPng.handler(
        async ({ input, errors }) => {
          const result = await exports.openWrittenPng(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
    },
    editing: {
      inspectBackground: os.editing.inspectBackground.handler(
        async ({ input, errors }) => {
          const result = await editing.inspectBackground(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      applyBackground: os.editing.applyBackground.handler(
        async ({ input, errors }) => {
          const result = await editing.applyBackground(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      previewBackgroundCutout: os.editing.previewBackgroundCutout.handler(
        async ({ input, errors }) => {
          const result = await editing.previewBackgroundCutout(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      previewAlphaThreshold: os.editing.previewAlphaThreshold.handler(
        async ({ input, errors }) => {
          const result = await editing.previewAlphaThreshold(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      applyAlphaThreshold: os.editing.applyAlphaThreshold.handler(
        async ({ input, errors }) => {
          const result = await editing.applyAlphaThreshold(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      listBackgroundResults: os.editing.listBackgroundResults.handler(
        async ({ input, errors }) => {
          const result = await editing.listBackgroundResults(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      backgroundPreview: os.editing.backgroundPreview.handler(
        async ({ input, errors }) => {
          const png = await editing.backgroundPreview(input);
          if (png === null) {
            throw errors.ARTIFACT_UNAVAILABLE();
          }
          return png;
        }
      ),
      inspectPixelGrid: os.editing.inspectPixelGrid.handler(
        async ({ input, errors }) => {
          const result = await editing.inspectPixelGrid(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      gridInputPreview: os.editing.gridInputPreview.handler(
        async ({ input, errors }) => {
          const preview = await editing.gridInputPreview(input);
          if (preview === null) {
            throw errors.ARTIFACT_UNAVAILABLE();
          }
          return preview;
        }
      ),
      previewGridTarget: os.editing.previewGridTarget.handler(
        async ({ input, errors }) => {
          const result = await editing.previewPixelGrid(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          const { inputPng: _inputPng, ...target } = result.Ok;
          return target;
        }
      ),
      previewPixelGrid: os.editing.previewPixelGrid.handler(
        async ({ input, errors }) => {
          const result = await editing.previewPixelGrid(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      applyPixelGrid: os.editing.applyPixelGrid.handler(
        async ({ input, errors }) => {
          const result = await editing.applyPixelGrid(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      listPixelGridResults: os.editing.listPixelGridResults.handler(
        async ({ input, errors }) => {
          const result = await editing.listPixelGridResults(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      applyHdResize: os.editing.applyHdResize.handler(
        async ({ input, errors }) => {
          const result = await editing.applyHdResize(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      hdResizePreview: os.editing.hdResizePreview.handler(
        async ({ input, errors }) => {
          const preview = await editing.hdResizePreview(input);
          if (preview === null) {
            throw errors.ARTIFACT_UNAVAILABLE();
          }
          return preview;
        }
      ),
      applyIntegerScale: os.editing.applyIntegerScale.handler(
        async ({ input, errors }) => {
          const result = await editing.applyIntegerScale(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      listIntegerScaleResults: os.editing.listIntegerScaleResults.handler(
        async ({ input, errors }) => {
          const result = await editing.listIntegerScaleResults(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      previewScaleRemoval: os.editing.previewScaleRemoval.handler(
        async ({ input, errors }) => {
          const result = await editing.previewScaleRemoval(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      removeIntegerScale: os.editing.removeIntegerScale.handler(
        async ({ input, errors }) => {
          const result = await editing.removeIntegerScale(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      integerScalePreview: os.editing.integerScalePreview.handler(
        async ({ input, errors }) => {
          const preview = await editing.integerScalePreview(input);
          if (preview === null) {
            throw errors.ARTIFACT_UNAVAILABLE();
          }
          return preview;
        }
      ),
      pixelGridPreview: os.editing.pixelGridPreview.handler(
        async ({ input, errors }) => {
          const preview = await editing.pixelGridPreview(input);
          if (preview === null) {
            throw errors.ARTIFACT_UNAVAILABLE();
          }
          return preview;
        }
      ),
      previewCleanup: os.editing.previewCleanup.handler(
        async ({ input, errors }) => {
          const result = await editing.previewCleanup(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      undoCleanup: os.editing.undoCleanup.handler(async ({ input, errors }) => {
        const result = await editing.undoCleanup(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      applyCleanup: os.editing.applyCleanup.handler(
        async ({ input, errors }) => {
          const result = await editing.applyCleanup(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      listCleanupResults: os.editing.listCleanupResults.handler(
        async ({ input, errors }) => {
          const result = await editing.listCleanupResults(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      previewColorVariant: os.editing.previewColorVariant.handler(
        async ({ input, errors }) => {
          const result = await editing.previewColorVariant(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      applyColorVariant: os.editing.applyColorVariant.handler(
        async ({ input, errors }) => {
          const result = await editing.applyColorVariant(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      listColorVariants: os.editing.listColorVariants.handler(
        async ({ input, errors }) => {
          const result = await editing.listColorVariants(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      colorVariantPreview: os.editing.colorVariantPreview.handler(
        async ({ input, errors }) => {
          const result = await editing.colorVariantPreview(input);
          if (result === null) {
            throw errors.ARTIFACT_UNAVAILABLE();
          }
          return result;
        }
      ),
      previewPaletteRemap: os.editing.previewPaletteRemap.handler(
        async ({ input, errors }) => {
          const result = await editing.previewPaletteRemap(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      applyPaletteRemap: os.editing.applyPaletteRemap.handler(
        async ({ input, errors }) => {
          const result = await editing.applyPaletteRemap(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      listPaletteRemapResults: os.editing.listPaletteRemapResults.handler(
        async ({ input, errors }) => {
          const result = await editing.listPaletteRemapResults(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      paletteRemapPreview: os.editing.paletteRemapPreview.handler(
        async ({ input, errors }) => {
          const preview = await editing.paletteRemapPreview(input);
          if (preview === null) {
            throw errors.ARTIFACT_UNAVAILABLE();
          }
          return preview;
        }
      ),
      applyPaletteLock: os.editing.applyPaletteLock.handler(
        async ({ input, errors }) => {
          const result = await editing.applyPaletteLock(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      listPaletteLockResults: os.editing.listPaletteLockResults.handler(
        async ({ input, errors }) => {
          const result = await editing.listPaletteLockResults(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      paletteLockPreview: os.editing.paletteLockPreview.handler(
        async ({ input, errors }) => {
          const preview = await editing.paletteLockPreview(input);
          if (preview === null) {
            throw errors.ARTIFACT_UNAVAILABLE();
          }
          return preview;
        }
      ),
    },
    styles: {
      saveStyleProfile: os.styles.saveStyleProfile.handler(
        async ({ input, errors }) => {
          const result = await styles.saveStyleProfile(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      getStyleProfile: os.styles.getStyleProfile.handler(
        async ({ input, errors }) => {
          const result = await styles.getStyleProfile(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      savePalette: os.styles.savePalette.handler(async ({ input, errors }) => {
        const result = await styles.savePalette(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      listPalettes: os.styles.listPalettes.handler(
        async ({ input, errors }) => {
          const result = await styles.listPalettes(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
    },
    libraryNotes: {
      renameAsset: os.libraryNotes.renameAsset.handler(
        async ({ input, errors }) => {
          const result = await libraryNotes.renameAsset(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      setAside: os.libraryNotes.setAside.handler(async ({ input, errors }) => {
        const result = await libraryNotes.setAside(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      saveSetAside: os.libraryNotes.saveSetAside.handler(
        async ({ input, errors }) => {
          const result = await libraryNotes.saveSetAside(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
    },
    library: {
      catalogNeedsRebuild: os.library.catalogNeedsRebuild.handler(
        async ({ input, errors }) => {
          const result = await library.catalogNeedsRebuild(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      list: os.library.list.handler(async ({ input, errors }) => {
        const result = await library.list(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      saveAssetTags: os.library.saveAssetTags.handler(
        async ({ input, errors }) => {
          const result = await library.saveAssetTags(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      record: os.library.record.handler(async ({ input, errors }) => {
        const result = await library.record(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      preview: os.library.preview.handler(async ({ input, errors }) => {
        const result = await library.preview(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
    },
    assets: {
      approvedRevisionPreview: os.assets.approvedRevisionPreview.handler(
        async ({ input, errors }) => {
          const preview = await assets.approvedRevisionPreview(input);
          if (preview === null) {
            throw errors.ARTIFACT_UNAVAILABLE();
          }
          return preview;
        }
      ),
      approve: os.assets.approve.handler(async ({ input, errors }) => {
        const result = await assets.approve(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      inspectImport: os.assets.inspectImport.handler(
        async ({ input, errors }) => {
          const result = await assets.inspectImport(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      discardImport: os.assets.discardImport.handler(({ input }) =>
        assets.discardImport(input)
      ),
      importPng: os.assets.importPng.handler(async ({ input, errors }) => {
        const result = await assets.importPng(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      discardCandidates: os.assets.discardCandidates.handler(
        async ({ input, errors }) => {
          const result = await assets.discardCandidates(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      restoreDiscarded: os.assets.restoreDiscarded.handler(
        async ({ input, errors }) => {
          const result = await assets.restoreDiscarded(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      listImports: os.assets.listImports.handler(async ({ input, errors }) => {
        const result = await assets.listImports(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      importedSourcePreview: os.assets.importedSourcePreview.handler(
        async ({ input, errors }) => {
          const preview = await assets.importedSourcePreview(input);
          if (preview === null) {
            throw errors.ARTIFACT_UNAVAILABLE();
          }
          return preview;
        }
      ),
    },
    jobs: {
      cancel: os.jobs.cancel.handler(async ({ input, errors }) => {
        const result = await jobs.cancel(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      usageLimit: os.jobs.usageLimit.handler(async ({ errors }) => {
        const result = await jobs.usageLimit();
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      recheckUsageLimit: os.jobs.recheckUsageLimit.handler(
        async ({ errors }) => {
          const result = await jobs.recheckUsageLimit();
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      continueAfterLimit: os.jobs.continueAfterLimit.handler(
        async ({ input, errors }) => {
          const result = await jobs.continueAfterLimit(input.projectId);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      preview: os.jobs.preview.handler(async ({ input, errors }) => {
        const preview = await jobs.preview(input);
        if ("Err" in preview) {
          throw errors[preview.Err]();
        }
        return preview.Ok;
      }),
      clipPreview: os.jobs.clipPreview.handler(async ({ input, errors }) => {
        const result = await jobs.clipPreview(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      editClipReview: os.jobs.editClipReview.handler(
        async ({ input, errors }) => {
          const result = await jobs.editClipReview(input);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
      referencePreview: os.jobs.referencePreview.handler(
        async ({ input, errors }) => {
          const preview = await jobs.referencePreview(input);
          if ("Err" in preview) {
            throw errors[preview.Err]();
          }
          return preview.Ok;
        }
      ),
      start: os.jobs.start.handler(async ({ input, errors }) => {
        const result = await jobs.start(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      retry: os.jobs.retry.handler(async ({ input, errors }) => {
        const result = await jobs.retry(input);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      list: os.jobs.list.handler(async ({ input, errors }) => {
        const result = await jobs.list(input.projectId);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      journal: os.jobs.journal.handler(async ({ input, errors }) => {
        const result = await jobs.journal(input.projectId);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      setJournalAside: os.jobs.setJournalAside.handler(
        async ({ input, errors }) => {
          const result = await jobs.setJournalAside(input.projectId);
          if ("Err" in result) {
            throw errors[result.Err]();
          }
          return result.Ok;
        }
      ),
    },
    projects: {
      inspectFolder: os.projects.inspectFolder.handler(async ({ errors }) => {
        const result = await projects.inspectFolder();
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      current: os.projects.current.handler(async ({ errors }) => {
        const result = await projects.current();
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      open: os.projects.open.handler(async ({ errors }) => {
        const result = await projects.open();
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      close: os.projects.close.handler(async ({ errors }) => {
        const result = await projects.close();
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
      create: os.projects.create.handler(async ({ input, errors }) => {
        const result = await projects.create(input.name);
        if ("Err" in result) {
          throw errors[result.Err]();
        }
        return result.Ok;
      }),
    },
    codex: {
      enabled: os.codex.enabled.handler(connection.enabled),
      setEnabled: os.codex.setEnabled.handler(
        async ({ input }) => await connection.setEnabled(input.enabled)
      ),
      diagnose: os.codex.diagnose.handler(connection.diagnose),
      currentDiagnosis: os.codex.currentDiagnosis.handler(connection.current),
    },
    version: os.version.handler(() => ({
      appVersion,
      coreVersion: coreVersion(),
    })),
  });
}
