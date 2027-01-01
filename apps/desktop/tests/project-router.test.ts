import {
  answerReferenceCheckInputSchema,
  listReferenceChecksInputSchema,
  referenceChecksResultSchema,
  approveClipInputSchema,
  clipDocumentResultSchema,
  clipListResultSchema,
  editClipInputSchema,
  nativeSpriteSheetResultSchema,
  openClipInputSchema,
  spriteSheetInputSchema,
  cleanupInputSchema,
  saveCleanupInputSchema,
  cleanupErrorSchema,
  colorVariantInputSchema,
  saveColorVariantInputSchema,
  colorVariantErrorSchema,
  projectErrorSchema,
  backgroundErrorSchema,
  backgroundResultSchema,
  applyBackgroundInputSchema,
  alphaThresholdInputSchema,
  approvalErrorSchema,
  approvalResultSchema,
  approvalInputSchema,
  applyPixelGridInputSchema,
  gridPreviewResultSchema,
  pixelGridResultSchema,
  pixelGridErrorSchema,
  savePixelGridInputSchema,
  integerScaleResultSchema,
  integerScaleErrorSchema,
  godotClipDeliveryResultSchema,
  godotClipInputSchema,
  godotClipResultSchema,
  godotClipSetDeliveryResultSchema,
  godotClipSetInputSchema,
  godotClipSetResultSchema,
  godotUiKitDeliveryResultSchema,
  godotUiKitInputSchema,
  godotUiKitResultSchema,
  godotTilesetDeliveryResultSchema,
  godotTilesetInputSchema,
  godotTilesetResultSchema,
  godotDeliveryInputSchema,
  godotTargetInspectionResultSchema,
  inspectGodotTargetInputSchema,
  nativeGodotTilesetPictureResultSchema,
  recordGodotCheckInputSchema,
  recordGodotTilesetCheckInputSchema,
  sentTilesetsResultSchema,
  startGodotClipInputSchema,
  startGodotClipSetInputSchema,
  startGodotUiKitInputSchema,
  startGodotTilesetInputSchema,
  approveTilesetInputSchema,
  approveDirectionClipInputSchema,
  approveViewInputSchema,
  characterClipsResultSchema,
  clipMatchInputSchema,
  clipMatchSchema,
  saveClipMatchInputSchema,
  savedClipMatchResultSchema,
  clipDirectionErrorSchema,
  directionClipApprovalResultSchema,
  rejectDirectionClipInputSchema,
  characterViewsInputSchema,
  characterViewsResultSchema,
  rejectViewInputSchema,
  viewApprovalResultSchema,
  viewErrorSchema,
  viewPreviewInputSchema,
  viewPreviewResultSchema,
  buildTerrainInputSchema,
  deriveTilesetInputSchema,
  drawTerrainInputSchema,
  nativeTerrainPictureResultSchema,
  nativeTilesetInspectionResultSchema,
  terrainSourceInputSchema,
  tilesetApprovalResultSchema,
  tilesetErrorSchema,
  tilesetListResultSchema,
  tilesetStepResultSchema,
} from "@gameartcraft/contracts";
import { call } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import backgroundExamples from "../../../packages/contracts/tests/fixtures/background.json";
import approvalExamples from "../../../packages/contracts/tests/fixtures/candidate-approval.json";
import directionExamples from "../../../packages/contracts/tests/fixtures/character-clips.json";
import viewExamples from "../../../packages/contracts/tests/fixtures/character-views.json";
import clipExamples from "../../../packages/contracts/tests/fixtures/clip-editing.json";
import colorVariantExamples from "../../../packages/contracts/tests/fixtures/color-variant.json";
import godotClipSetExamples from "../../../packages/contracts/tests/fixtures/godot-clip-set.json";
import godotClipExamples from "../../../packages/contracts/tests/fixtures/godot-clip.json";
import godotTilesetExamples from "../../../packages/contracts/tests/fixtures/godot-tileset.json";
import godotUiKitExamples from "../../../packages/contracts/tests/fixtures/godot-ui-kit.json";
import scaleExamples from "../../../packages/contracts/tests/fixtures/integer-scale.json";
import cleanupExamples from "../../../packages/contracts/tests/fixtures/manual-cleanup.json";
import gridExamples from "../../../packages/contracts/tests/fixtures/pixel-grid.json";
import importExamples from "../../../packages/contracts/tests/fixtures/png-import.json";
import examples from "../../../packages/contracts/tests/fixtures/projects.json";
import checkExamples from "../../../packages/contracts/tests/fixtures/reference-checks.json";
import tilesetExamples from "../../../packages/contracts/tests/fixtures/tilesets.json";
import { createRouter, projectWasClosed } from "../src/worker/ipc/router";

function routerWith(
  result: Awaited<ReturnType<Parameters<typeof createRouter>[3]["create"]>>,
  closeResult?: Awaited<
    ReturnType<Parameters<typeof createRouter>[3]["close"]>
  >,
  preview: string | null = null,
  grid?: Partial<Parameters<typeof createRouter>[7]>,
  approval?: Parameters<typeof createRouter>[5]["approve"],
  jobPreviews?: Pick<
    Parameters<typeof createRouter>[4],
    "preview" | "referencePreview"
  >,
  libraryNotes?: Partial<Parameters<typeof createRouter>[10]>,
  clips?: Partial<Parameters<typeof createRouter>[11]>,
  exports?: Partial<Parameters<typeof createRouter>[8]>,
  tilesets?: Partial<Parameters<typeof createRouter>[12]>,
  characters?: Partial<Parameters<typeof createRouter>[13]>,
  references?: Partial<Parameters<typeof createRouter>[14]>
) {
  return createRouter(
    "0.0.0",
    () => "0.0.0",
    {
      diagnose: vi.fn<Parameters<typeof createRouter>[2]["diagnose"]>(),
      enabled: () => true,
      setEnabled: (value) => value,
      current: () => null,
    },
    {
      inspectFolder:
        vi.fn<Parameters<typeof createRouter>[3]["inspectFolder"]>(),
      create: async () => await Promise.resolve(result),
      current: async () => await Promise.resolve(result),
      open: async () => await Promise.resolve(result),
      close: async () => await Promise.resolve(closeResult ?? { Ok: null }),
    },
    {
      usageLimit: vi.fn<Parameters<typeof createRouter>[4]["usageLimit"]>(),
      recheckUsageLimit:
        vi.fn<Parameters<typeof createRouter>[4]["recheckUsageLimit"]>(),
      continueAfterLimit:
        vi.fn<Parameters<typeof createRouter>[4]["continueAfterLimit"]>(),
      start: vi.fn<Parameters<typeof createRouter>[4]["start"]>(),
      cancel: vi.fn<Parameters<typeof createRouter>[4]["cancel"]>(),
      retry: vi.fn<Parameters<typeof createRouter>[4]["retry"]>(),
      preview: vi.fn<Parameters<typeof createRouter>[4]["preview"]>(),
      referencePreview:
        vi.fn<Parameters<typeof createRouter>[4]["referencePreview"]>(),
      clipPreview: vi.fn<Parameters<typeof createRouter>[4]["clipPreview"]>(),
      editClipReview:
        vi.fn<Parameters<typeof createRouter>[4]["editClipReview"]>(),
      list: vi.fn<Parameters<typeof createRouter>[4]["list"]>(),
      journal: vi.fn<Parameters<typeof createRouter>[4]["journal"]>(),
      setJournalAside:
        vi.fn<Parameters<typeof createRouter>[4]["setJournalAside"]>(),
      ...jobPreviews,
    },
    {
      approvedRevisionPreview:
        vi.fn<Parameters<typeof createRouter>[5]["approvedRevisionPreview"]>(),
      approve:
        approval ?? vi.fn<Parameters<typeof createRouter>[5]["approve"]>(),
      inspectImport:
        vi.fn<Parameters<typeof createRouter>[5]["inspectImport"]>(),
      discardImport: () => null,
      importPng: vi.fn<Parameters<typeof createRouter>[5]["importPng"]>(),
      discardCandidates:
        vi.fn<Parameters<typeof createRouter>[5]["discardCandidates"]>(),
      restoreDiscarded:
        vi.fn<Parameters<typeof createRouter>[5]["restoreDiscarded"]>(),
      listImports: vi.fn<Parameters<typeof createRouter>[5]["listImports"]>(),
      importedSourcePreview: async () => await Promise.resolve(preview),
    },
    {
      saveStyleProfile:
        vi.fn<Parameters<typeof createRouter>[6]["saveStyleProfile"]>(),
      getStyleProfile:
        vi.fn<Parameters<typeof createRouter>[6]["getStyleProfile"]>(),
      savePalette: vi.fn<Parameters<typeof createRouter>[6]["savePalette"]>(),
      listPalettes: vi.fn<Parameters<typeof createRouter>[6]["listPalettes"]>(),
    },
    {
      previewCleanup:
        vi.fn<Parameters<typeof createRouter>[7]["previewCleanup"]>(),
      undoCleanup: vi.fn<Parameters<typeof createRouter>[7]["undoCleanup"]>(),
      applyCleanup: vi.fn<Parameters<typeof createRouter>[7]["applyCleanup"]>(),
      listCleanupResults:
        vi.fn<Parameters<typeof createRouter>[7]["listCleanupResults"]>(),
      previewColorVariant:
        vi.fn<Parameters<typeof createRouter>[7]["previewColorVariant"]>(),
      applyColorVariant:
        vi.fn<Parameters<typeof createRouter>[7]["applyColorVariant"]>(),
      listColorVariants:
        vi.fn<Parameters<typeof createRouter>[7]["listColorVariants"]>(),
      colorVariantPreview:
        vi.fn<Parameters<typeof createRouter>[7]["colorVariantPreview"]>(),
      inspectBackground: async () =>
        await Promise.resolve({ Err: "PROJECT_REQUIRED" }),
      applyBackground: async () =>
        await Promise.resolve({ Err: "PROJECT_REQUIRED" }),
      previewBackgroundCutout: async () =>
        await Promise.resolve({ Err: "PROJECT_REQUIRED" }),
      listBackgroundResults: async () => await Promise.resolve({ Ok: [] }),
      backgroundPreview: async () => await Promise.resolve(null),
      previewAlphaThreshold: async () =>
        await Promise.resolve({ Err: "ARTIFACT_UNAVAILABLE" }),
      applyAlphaThreshold: async () =>
        await Promise.resolve({ Err: "ARTIFACT_UNAVAILABLE" }),
      inspectPixelGrid:
        vi.fn<Parameters<typeof createRouter>[7]["inspectPixelGrid"]>(),
      gridInputPreview:
        vi.fn<Parameters<typeof createRouter>[7]["gridInputPreview"]>(),
      previewPixelGrid:
        vi.fn<Parameters<typeof createRouter>[7]["previewPixelGrid"]>(),
      applyPixelGrid:
        vi.fn<Parameters<typeof createRouter>[7]["applyPixelGrid"]>(),
      listPixelGridResults:
        vi.fn<Parameters<typeof createRouter>[7]["listPixelGridResults"]>(),
      applyHdResize:
        vi.fn<Parameters<typeof createRouter>[7]["applyHdResize"]>(),
      hdResizePreview:
        vi.fn<Parameters<typeof createRouter>[7]["hdResizePreview"]>(),
      applyIntegerScale:
        vi.fn<Parameters<typeof createRouter>[7]["applyIntegerScale"]>(),
      listIntegerScaleResults:
        vi.fn<Parameters<typeof createRouter>[7]["listIntegerScaleResults"]>(),
      previewScaleRemoval:
        vi.fn<Parameters<typeof createRouter>[7]["previewScaleRemoval"]>(),
      removeIntegerScale:
        vi.fn<Parameters<typeof createRouter>[7]["removeIntegerScale"]>(),
      integerScalePreview:
        vi.fn<Parameters<typeof createRouter>[7]["integerScalePreview"]>(),
      pixelGridPreview:
        vi.fn<Parameters<typeof createRouter>[7]["pixelGridPreview"]>(),
      previewPaletteRemap:
        vi.fn<Parameters<typeof createRouter>[7]["previewPaletteRemap"]>(),
      applyPaletteRemap:
        vi.fn<Parameters<typeof createRouter>[7]["applyPaletteRemap"]>(),
      listPaletteRemapResults:
        vi.fn<Parameters<typeof createRouter>[7]["listPaletteRemapResults"]>(),
      paletteRemapPreview:
        vi.fn<Parameters<typeof createRouter>[7]["paletteRemapPreview"]>(),
      applyPaletteLock:
        vi.fn<Parameters<typeof createRouter>[7]["applyPaletteLock"]>(),
      listPaletteLockResults:
        vi.fn<Parameters<typeof createRouter>[7]["listPaletteLockResults"]>(),
      paletteLockPreview:
        vi.fn<Parameters<typeof createRouter>[7]["paletteLockPreview"]>(),
      ...grid,
    },
    {
      inspectPng: vi.fn<Parameters<typeof createRouter>[8]["inspectPng"]>(),
      writePng: vi.fn<Parameters<typeof createRouter>[8]["writePng"]>(),
      preparePng: vi.fn<Parameters<typeof createRouter>[8]["preparePng"]>(),
      list: vi.fn<Parameters<typeof createRouter>[8]["list"]>(),
      openWrittenPng:
        vi.fn<Parameters<typeof createRouter>[8]["openWrittenPng"]>(),
      godotTarget: vi.fn<Parameters<typeof createRouter>[8]["godotTarget"]>(),
      saveGodotTarget:
        vi.fn<Parameters<typeof createRouter>[8]["saveGodotTarget"]>(),
      planGodotDelivery:
        vi.fn<Parameters<typeof createRouter>[8]["planGodotDelivery"]>(),
      deliverToGodot:
        vi.fn<Parameters<typeof createRouter>[8]["deliverToGodot"]>(),
      inspectGodotTarget:
        vi.fn<Parameters<typeof createRouter>[8]["inspectGodotTarget"]>(),
      godotClip: vi.fn<Parameters<typeof createRouter>[8]["godotClip"]>(),
      startGodotClip:
        vi.fn<Parameters<typeof createRouter>[8]["startGodotClip"]>(),
      advanceGodotClip:
        vi.fn<Parameters<typeof createRouter>[8]["advanceGodotClip"]>(),
      returnGodotClip:
        vi.fn<Parameters<typeof createRouter>[8]["returnGodotClip"]>(),
      recordGodotCheck:
        vi.fn<Parameters<typeof createRouter>[8]["recordGodotCheck"]>(),
      godotClipSet: vi.fn<Parameters<typeof createRouter>[8]["godotClipSet"]>(),
      startGodotClipSet:
        vi.fn<Parameters<typeof createRouter>[8]["startGodotClipSet"]>(),
      advanceGodotClipSet:
        vi.fn<Parameters<typeof createRouter>[8]["advanceGodotClipSet"]>(),
      returnGodotClipSet:
        vi.fn<Parameters<typeof createRouter>[8]["returnGodotClipSet"]>(),
      recordGodotClipSetCheck:
        vi.fn<Parameters<typeof createRouter>[8]["recordGodotClipSetCheck"]>(),
      godotTileset: vi.fn<Parameters<typeof createRouter>[8]["godotTileset"]>(),
      godotTilesetPicture:
        vi.fn<Parameters<typeof createRouter>[8]["godotTilesetPicture"]>(),
      startGodotTileset:
        vi.fn<Parameters<typeof createRouter>[8]["startGodotTileset"]>(),
      advanceGodotTileset:
        vi.fn<Parameters<typeof createRouter>[8]["advanceGodotTileset"]>(),
      returnGodotTileset:
        vi.fn<Parameters<typeof createRouter>[8]["returnGodotTileset"]>(),
      recordGodotTilesetCheck:
        vi.fn<Parameters<typeof createRouter>[8]["recordGodotTilesetCheck"]>(),
      sentTilesets: vi.fn<Parameters<typeof createRouter>[8]["sentTilesets"]>(),
      godotUiKit: vi.fn<Parameters<typeof createRouter>[8]["godotUiKit"]>(),
      startGodotUiKit:
        vi.fn<Parameters<typeof createRouter>[8]["startGodotUiKit"]>(),
      advanceGodotUiKit:
        vi.fn<Parameters<typeof createRouter>[8]["advanceGodotUiKit"]>(),
      returnGodotUiKit:
        vi.fn<Parameters<typeof createRouter>[8]["returnGodotUiKit"]>(),
      ...exports,
    },
    {
      catalogNeedsRebuild:
        vi.fn<Parameters<typeof createRouter>[9]["catalogNeedsRebuild"]>(),
      list: vi.fn<Parameters<typeof createRouter>[9]["list"]>(),
      saveAssetTags:
        vi.fn<Parameters<typeof createRouter>[9]["saveAssetTags"]>(),
      preview: vi.fn<Parameters<typeof createRouter>[9]["preview"]>(),
      record: vi.fn<Parameters<typeof createRouter>[9]["record"]>(),
    },
    {
      renameAsset: vi.fn<Parameters<typeof createRouter>[10]["renameAsset"]>(),
      setAside: vi.fn<Parameters<typeof createRouter>[10]["setAside"]>(),
      saveSetAside:
        vi.fn<Parameters<typeof createRouter>[10]["saveSetAside"]>(),
      ...libraryNotes,
    },
    {
      list: vi.fn<Parameters<typeof createRouter>[11]["list"]>(),
      open: vi.fn<Parameters<typeof createRouter>[11]["open"]>(),
      edit: vi.fn<Parameters<typeof createRouter>[11]["edit"]>(),
      approve: vi.fn<Parameters<typeof createRouter>[11]["approve"]>(),
      spriteSheet: vi.fn<Parameters<typeof createRouter>[11]["spriteSheet"]>(),
      ...clips,
    },
    {
      list: vi.fn<Parameters<typeof createRouter>[12]["list"]>(),
      inspect: vi.fn<Parameters<typeof createRouter>[12]["inspect"]>(),
      cover: vi.fn<Parameters<typeof createRouter>[12]["cover"]>(),
      derive: vi.fn<Parameters<typeof createRouter>[12]["derive"]>(),
      approve: vi.fn<Parameters<typeof createRouter>[12]["approve"]>(),
      drawTerrain: vi.fn<Parameters<typeof createRouter>[12]["drawTerrain"]>(),
      buildTerrain:
        vi.fn<Parameters<typeof createRouter>[12]["buildTerrain"]>(),
      terrainSource:
        vi.fn<Parameters<typeof createRouter>[12]["terrainSource"]>(),
      ...tilesets,
    },
    {
      list: vi.fn<Parameters<typeof createRouter>[13]["list"]>(),
      link: vi.fn<Parameters<typeof createRouter>[13]["link"]>(),
      unlink: vi.fn<Parameters<typeof createRouter>[13]["unlink"]>(),
      views: vi.fn<Parameters<typeof createRouter>[13]["views"]>(),
      viewPreview: vi.fn<Parameters<typeof createRouter>[13]["viewPreview"]>(),
      approveView: vi.fn<Parameters<typeof createRouter>[13]["approveView"]>(),
      rejectView: vi.fn<Parameters<typeof createRouter>[13]["rejectView"]>(),
      clips: vi.fn<Parameters<typeof createRouter>[13]["clips"]>(),
      approveClip: vi.fn<Parameters<typeof createRouter>[13]["approveClip"]>(),
      rejectClip: vi.fn<Parameters<typeof createRouter>[13]["rejectClip"]>(),
      previewMatch:
        vi.fn<Parameters<typeof createRouter>[13]["previewMatch"]>(),
      saveMatch: vi.fn<Parameters<typeof createRouter>[13]["saveMatch"]>(),
      ...characters,
    },
    {
      listSets: vi.fn<Parameters<typeof createRouter>[14]["listSets"]>(),
      saveSet: vi.fn<Parameters<typeof createRouter>[14]["saveSet"]>(),
      deleteSet: vi.fn<Parameters<typeof createRouter>[14]["deleteSet"]>(),
      checks: vi.fn<Parameters<typeof createRouter>[14]["checks"]>(),
      answerCheck: vi.fn<Parameters<typeof createRouter>[14]["answerCheck"]>(),
      ...references,
    },
    {
      margins: vi.fn<Parameters<typeof createRouter>[15]["margins"]>(),
      saveMargins: vi.fn<Parameters<typeof createRouter>[15]["saveMargins"]>(),
      drawNineSlice:
        vi.fn<Parameters<typeof createRouter>[15]["drawNineSlice"]>(),
    },
    {
      sendPreview: vi.fn<Parameters<typeof createRouter>[16]["sendPreview"]>(),
      candidates: vi.fn<Parameters<typeof createRouter>[16]["candidates"]>(),
      open: vi.fn<Parameters<typeof createRouter>[16]["open"]>(),
      previewEdit: vi.fn<Parameters<typeof createRouter>[16]["previewEdit"]>(),
      saveEdit: vi.fn<Parameters<typeof createRouter>[16]["saveEdit"]>(),
    }
  );
}

describe("Character Card oRPC commands", () => {
  it("serves cards and maps edit errors", async () => {
    type Characters = Parameters<typeof createRouter>[13];
    const list = vi.fn<Characters["list"]>().mockResolvedValue({
      Ok: { cards: [], damaged: [examples.project.id] },
    });
    const link = vi.fn<Characters["link"]>().mockResolvedValue({
      Err: "CARD_UNREADABLE",
    });
    const router = routerWith(
      { Ok: examples.project },
      undefined,
      null,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { list, link }
    );
    const input = { projectId: examples.project.id };
    await expect(call(router.characters.list, input)).resolves.toStrictEqual({
      cards: [],
      damaged: [examples.project.id],
    });
    const edit = {
      ...input,
      assetId: examples.project.id,
      link: { assetId: crypto.randomUUID(), kind: "pose" as const },
    };
    await expect(call(router.characters.link, edit)).rejects.toMatchObject({
      code: "CARD_UNREADABLE",
    });
    expect(link).toHaveBeenCalledWith(edit);
  });
});

const withNotes = (notes: Partial<Parameters<typeof createRouter>[10]>) =>
  routerWith(
    { Ok: examples.project },
    undefined,
    null,
    undefined,
    undefined,
    undefined,
    notes
  );

describe("Library note oRPC commands", () => {
  const projectId = examples.project.id;
  const resultIds = [projectId];

  it("passes a rename and a set aside change to the core", async () => {
    const renameAsset = vi
      .fn<Parameters<typeof createRouter>[10]["renameAsset"]>()
      .mockResolvedValue({ Ok: "Blue Knight" });
    const saveSetAside = vi
      .fn<Parameters<typeof createRouter>[10]["saveSetAside"]>()
      .mockResolvedValue({ Ok: resultIds });
    const router = withNotes({
      renameAsset,
      saveSetAside,
      setAside: vi
        .fn<Parameters<typeof createRouter>[10]["setAside"]>()
        .mockResolvedValue({ Ok: resultIds }),
    });
    const rename = { projectId, assetId: projectId, name: "Blue Knight" };
    await expect(call(router.libraryNotes.renameAsset, rename)).resolves.toBe(
      "Blue Knight"
    );
    expect(renameAsset).toHaveBeenCalledWith(rename);
    const change = { projectId, resultIds, setAside: true };
    await expect(
      call(router.libraryNotes.saveSetAside, change)
    ).resolves.toStrictEqual(resultIds);
    expect(saveSetAside).toHaveBeenCalledWith(change);
    await expect(
      call(router.libraryNotes.setAside, { projectId })
    ).resolves.toStrictEqual(resultIds);
  });

  it("keeps note failures distinct", async () => {
    const router = withNotes({
      renameAsset: vi
        .fn<Parameters<typeof createRouter>[10]["renameAsset"]>()
        .mockResolvedValue({ Err: "NAME_INVALID" }),
      saveSetAside: vi
        .fn<Parameters<typeof createRouter>[10]["saveSetAside"]>()
        .mockResolvedValue({ Err: "NOTE_WRITE_FAILED" }),
    });
    await expect(
      call(router.libraryNotes.renameAsset, {
        projectId,
        assetId: projectId,
        name: " ",
      })
    ).rejects.toMatchObject({ code: "NAME_INVALID", defined: true });
    await expect(
      call(router.libraryNotes.saveSetAside, {
        projectId,
        resultIds,
        setAside: false,
      })
    ).rejects.toMatchObject({ code: "NOTE_WRITE_FAILED", defined: true });
  });
});

const withReferences = (
  references: Partial<Parameters<typeof createRouter>[14]>
) =>
  routerWith(
    { Ok: examples.project },
    undefined,
    null,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    references
  );

describe("Reference check oRPC commands", () => {
  const listInput = listReferenceChecksInputSchema.parse(
    checkExamples.listInput
  );
  const answerInput = answerReferenceCheckInputSchema.parse(
    checkExamples.answerInput
  );
  const result = referenceChecksResultSchema.parse(checkExamples.result);

  it("passes both commands to the core and returns the answers", async () => {
    const checks = vi
      .fn<Parameters<typeof createRouter>[14]["checks"]>()
      .mockResolvedValue(result);
    const answerCheck = vi
      .fn<Parameters<typeof createRouter>[14]["answerCheck"]>()
      .mockResolvedValue(result);
    const { references } = withReferences({ checks, answerCheck });
    await expect(call(references.checks, listInput)).resolves.toStrictEqual(
      checkExamples.result.Ok
    );
    await expect(
      call(references.answerCheck, answerInput)
    ).resolves.toStrictEqual(checkExamples.result.Ok);
    expect(checks).toHaveBeenCalledWith(listInput);
    expect(answerCheck).toHaveBeenCalledWith(answerInput);
  });

  it("keeps check failures distinct", async () => {
    const { references } = withReferences({
      checks: vi
        .fn<Parameters<typeof createRouter>[14]["checks"]>()
        .mockResolvedValue({ Err: "READ_FAILED" }),
      answerCheck: vi
        .fn<Parameters<typeof createRouter>[14]["answerCheck"]>()
        .mockResolvedValue({ Err: "WRITE_FAILED" }),
    });
    await expect(call(references.checks, listInput)).rejects.toMatchObject({
      code: "READ_FAILED",
      defined: true,
    });
    await expect(
      call(references.answerCheck, answerInput)
    ).rejects.toMatchObject({
      code: "WRITE_FAILED",
      defined: true,
    });
  });
});

const withClips = (clips: Partial<Parameters<typeof createRouter>[11]>) =>
  routerWith(
    { Ok: examples.project },
    undefined,
    null,
    undefined,
    undefined,
    undefined,
    undefined,
    clips
  );

describe("Clip oRPC commands", () => {
  const { projectId } = clipExamples.openInput;
  const openInput = openClipInputSchema.parse(clipExamples.openInput);
  const editInput = editClipInputSchema.parse({
    ...clipExamples.openInput,
    action: clipExamples.actions[0],
  });
  const approveInput = approveClipInputSchema.parse(
    clipExamples.approveInputs[0]
  );

  it("passes clip requests to the core and returns its documents", async () => {
    const saved = clipDocumentResultSchema.parse({ Ok: clipExamples.document });
    const unsaved = clipDocumentResultSchema.parse({
      Ok: clipExamples.unsavedDocument,
    });
    const edit = vi
      .fn<Parameters<typeof createRouter>[11]["edit"]>()
      .mockResolvedValue(unsaved);
    const approve = vi
      .fn<Parameters<typeof createRouter>[11]["approve"]>()
      .mockResolvedValue(saved);
    const router = withClips({
      list: async () =>
        await Promise.resolve(
          clipListResultSchema.parse({ Ok: clipExamples.list })
        ),
      edit,
      approve,
    });
    await expect(call(router.clips.list, { projectId })).resolves.toStrictEqual(
      clipExamples.list
    );
    // A failed write is a document the user can still work with.
    await expect(call(router.clips.edit, editInput)).resolves.toStrictEqual(
      clipExamples.unsavedDocument
    );
    expect(edit).toHaveBeenCalledWith(editInput);
    await expect(
      call(router.clips.approve, approveInput)
    ).resolves.toStrictEqual(clipExamples.document);
    expect(approve).toHaveBeenCalledWith(approveInput);
  });

  it("keeps clip failures distinct", async () => {
    const router = withClips({
      open: async () => await Promise.resolve({ Err: "CLIP_UNFINISHED" }),
      approve: async () => await Promise.resolve({ Err: "EDIT_STALE" }),
    });
    await expect(call(router.clips.open, openInput)).rejects.toMatchObject({
      code: "CLIP_UNFINISHED",
      defined: true,
    });
    await expect(
      call(router.clips.approve, approveInput)
    ).rejects.toMatchObject({
      code: "EDIT_STALE",
      defined: true,
    });
  });

  it("returns a sprite sheet with a preview on write failure and rejects an unknown revision", async () => {
    const input = spriteSheetInputSchema.parse(
      clipExamples.spriteSheetInputs[0]
    );
    const result = nativeSpriteSheetResultSchema.parse({
      Ok: clipExamples.spriteSheets[0],
    });
    if ("Err" in result) {
      throw new Error(result.Err);
    }
    const picture = "data:image/png;base64,iVBORw0KGgo=";
    const preview = { ...result.Ok, picture, failure: "WRITE_FAILED" } as const;
    const spriteSheet = vi
      .fn<Parameters<typeof createRouter>[11]["spriteSheet"]>()
      .mockResolvedValueOnce({ Ok: preview })
      .mockResolvedValueOnce({ Err: "CLIP_UNAVAILABLE" });
    const router = withClips({ spriteSheet });
    await expect(call(router.clips.spriteSheet, input)).resolves.toStrictEqual(
      preview
    );
    expect(spriteSheet).toHaveBeenCalledWith(input);
    await expect(call(router.clips.spriteSheet, input)).rejects.toMatchObject({
      code: "CLIP_UNAVAILABLE",
      defined: true,
    });
  });
});

type CharacterCommands = Parameters<typeof createRouter>[13];
const withCharacters = (characters: Partial<CharacterCommands>) =>
  routerWith(
    { Ok: examples.project },
    undefined,
    null,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    characters
  ).characters;

describe("Direction clip oRPC commands", () => {
  const clips = characterViewsInputSchema.parse(
    directionExamples.clipsInputs[0]
  );
  const approval = approveDirectionClipInputSchema.parse(
    directionExamples.approveInputs[0]
  );
  const rejection = rejectDirectionClipInputSchema.parse(
    directionExamples.rejectInputs[0]
  );

  const match = clipMatchInputSchema.parse(directionExamples.matchInputs[0]);
  const save = saveClipMatchInputSchema.parse(
    directionExamples.saveMatchInputs[0]
  );

  it("passes every command on and returns what the core saved", async () => {
    const png = "data:image/png;base64,AA==";
    const [example] = directionExamples.matches;
    const matched = clipMatchSchema.parse({
      ...example,
      pictures: example?.pictures.map((name) => ({
        name,
        now: png,
        after: png,
      })),
    });
    const core = {
      previewMatch: vi
        .fn<CharacterCommands["previewMatch"]>()
        .mockResolvedValue({ Ok: matched }),
      saveMatch: vi.fn<CharacterCommands["saveMatch"]>().mockResolvedValue(
        savedClipMatchResultSchema.parse({
          Ok: directionExamples.savedMatches[0],
        })
      ),
      clips: vi
        .fn<CharacterCommands["clips"]>()
        .mockResolvedValue(
          characterClipsResultSchema.parse({ Ok: directionExamples.clips[0] })
        ),
      approveClip: vi.fn<CharacterCommands["approveClip"]>().mockResolvedValue(
        directionClipApprovalResultSchema.parse({
          Ok: clipExamples.document,
        })
      ),
      rejectClip: vi
        .fn<CharacterCommands["rejectClip"]>()
        .mockResolvedValue({ Ok: rejection.rejection }),
    };
    const router = withCharacters(core);
    await expect(
      Promise.all([
        call(router.clips, clips),
        call(router.approveClip, approval),
        call(router.rejectClip, rejection),
        call(router.previewMatch, match),
        call(router.saveMatch, save),
      ])
    ).resolves.toStrictEqual([
      directionExamples.clips[0],
      clipExamples.document,
      rejection.rejection,
      matched,
      directionExamples.savedMatches[0],
    ]);
    expect([
      core.previewMatch.mock.calls,
      core.saveMatch.mock.calls,
    ]).toStrictEqual([[[match]], [[save]]]);
    expect(core.clips).toHaveBeenCalledWith(clips);
    expect(core.approveClip).toHaveBeenCalledWith(approval);
    expect(core.rejectClip).toHaveBeenCalledWith(rejection);
  });

  it.each(clipDirectionErrorSchema.options)("exposes %s", async (code) => {
    const fail = async () => await Promise.resolve({ Err: code });
    const router = withCharacters({
      clips: fail,
      approveClip: fail,
      rejectClip: fail,
      previewMatch: fail,
      saveMatch: fail,
    });
    const calls = [
      call(router.clips, clips),
      call(router.approveClip, approval),
      call(router.rejectClip, rejection),
      call(router.previewMatch, match),
      call(router.saveMatch, save),
    ];
    const error = { code, defined: true };
    await expect(
      Promise.all(
        calls.map(async (asked) => {
          await expect(asked).rejects.toMatchObject(error);
        })
      )
    ).resolves.toHaveLength(calls.length);
  });
});

describe("Character view oRPC commands", () => {
  const views = characterViewsInputSchema.parse(viewExamples.viewsInputs[0]);
  const seen = viewPreviewInputSchema.parse(viewExamples.previewInputs[0]);
  const approval = approveViewInputSchema.parse(viewExamples.approveInputs[0]);
  const rejection = rejectViewInputSchema.parse(viewExamples.rejectInputs[2]);

  it("passes every command on and returns what the core saved", async () => {
    const preview = {
      ...viewExamples.previews[0],
      png: "data:image/png;base64,iVBORw0KGgo=",
    };
    const core = {
      views: vi
        .fn<CharacterCommands["views"]>()
        .mockResolvedValue(
          characterViewsResultSchema.parse({ Ok: viewExamples.views[0] })
        ),
      viewPreview: vi
        .fn<CharacterCommands["viewPreview"]>()
        .mockResolvedValue(viewPreviewResultSchema.parse({ Ok: preview })),
      approveView: vi
        .fn<CharacterCommands["approveView"]>()
        .mockResolvedValue(
          viewApprovalResultSchema.parse({ Ok: viewExamples.approvals[0] })
        ),
      rejectView: vi
        .fn<CharacterCommands["rejectView"]>()
        .mockResolvedValue({ Ok: rejection.rejection }),
    };
    const router = withCharacters(core);
    await expect(
      Promise.all([
        call(router.views, views),
        call(router.viewPreview, seen),
        call(router.approveView, approval),
        call(router.rejectView, rejection),
      ])
    ).resolves.toStrictEqual([
      viewExamples.views[0],
      preview,
      viewExamples.approvals[0],
      rejection.rejection,
    ]);
    expect(core.views).toHaveBeenCalledWith(views);
    expect(core.viewPreview).toHaveBeenCalledWith(seen);
    expect(core.approveView).toHaveBeenCalledWith(approval);
    expect(core.rejectView).toHaveBeenCalledWith(rejection);
  });

  it.each(viewErrorSchema.options)("exposes %s", async (code) => {
    const fail = async () => await Promise.resolve({ Err: code });
    const router = withCharacters({
      views: fail,
      viewPreview: fail,
      approveView: fail,
      rejectView: fail,
    });
    const error = { code, defined: true };
    await expect(call(router.views, views)).rejects.toMatchObject(error);
    await expect(call(router.viewPreview, seen)).rejects.toMatchObject(error);
    await expect(call(router.approveView, approval)).rejects.toMatchObject(
      error
    );
    await expect(call(router.rejectView, rejection)).rejects.toMatchObject(
      error
    );
  });
});

describe("Tileset oRPC commands", () => {
  type Tilesets = Parameters<typeof createRouter>[12];
  const withTilesets = (tilesets: Partial<Tilesets>) =>
    routerWith(
      { Ok: examples.project },
      undefined,
      null,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      tilesets
    );
  const [step] = tilesetExamples.deriveInputs.map((input) =>
    deriveTilesetInputSchema.parse(input)
  );
  const [approval] = tilesetExamples.approveInputs.map((input) =>
    approveTilesetInputSchema.parse(input)
  );
  if (step === undefined || approval === undefined) {
    throw new Error("Tileset examples are missing");
  }
  const { projectId, resultId } = step.input;

  it("lists and shows tilesets from the core", async () => {
    const native = nativeTilesetInspectionResultSchema.parse({
      Ok: tilesetExamples.inspections[0],
    });
    if ("Err" in native) {
      throw new Error(native.Err);
    }
    const image = "data:image/png;base64,iVBORw0KGgo=";
    const seen = { ...native.Ok, image, source: null };
    const inspect = vi
      .fn<Tilesets["inspect"]>()
      .mockResolvedValue({ Ok: seen });
    const router = withTilesets({
      list: async () =>
        await Promise.resolve(
          tilesetListResultSchema.parse({ Ok: tilesetExamples.list })
        ),
      inspect,
    });
    await expect(
      call(router.tilesets.list, { projectId })
    ).resolves.toStrictEqual(tilesetExamples.list);
    await expect(
      call(router.tilesets.inspect, { projectId, resultId })
    ).resolves.toStrictEqual(seen);
    expect(inspect).toHaveBeenCalledWith({ projectId, resultId });
  });

  it("passes a step and an approval on with their action ids", async () => {
    const derive = vi
      .fn<Tilesets["derive"]>()
      .mockResolvedValue(
        tilesetStepResultSchema.parse({ Ok: tilesetExamples.derived })
      );
    const approve = vi
      .fn<Tilesets["approve"]>()
      .mockResolvedValue(
        tilesetApprovalResultSchema.parse({ Ok: tilesetExamples.approval })
      );
    const router = withTilesets({ derive, approve });
    await expect(call(router.tilesets.derive, step)).resolves.toStrictEqual(
      tilesetExamples.derived
    );
    expect(derive).toHaveBeenCalledWith(step);
    await expect(
      call(router.tilesets.approve, approval)
    ).resolves.toStrictEqual(tilesetExamples.approval);
    expect(approve).toHaveBeenCalledWith(approval);
  });

  const draw = drawTerrainInputSchema.parse(
    tilesetExamples.drawTerrainInputs[0]
  );
  const build = buildTerrainInputSchema.parse(
    tilesetExamples.buildTerrainInputs[0]
  );
  const source = terrainSourceInputSchema.parse(
    tilesetExamples.terrainSourceInputs[0]
  );

  it("draws a terrain and shows its sources", async () => {
    const native = nativeTerrainPictureResultSchema.parse({
      Ok: tilesetExamples.terrainPicture,
    });
    if ("Err" in native) {
      throw new Error("The terrain picture example is an error");
    }
    const picture = { ...native.Ok, image: "data:image/png;base64,AA==" };
    const drawTerrain = vi
      .fn<Tilesets["drawTerrain"]>()
      .mockResolvedValue({ Ok: picture });
    const terrainSource = vi
      .fn<Tilesets["terrainSource"]>()
      .mockResolvedValue({ Ok: picture });
    const router = withTilesets({ drawTerrain, terrainSource });
    await expect(
      call(router.tilesets.drawTerrain, draw)
    ).resolves.toStrictEqual(picture);
    expect(drawTerrain).toHaveBeenCalledWith(draw);
    await expect(
      call(router.tilesets.terrainSource, source)
    ).resolves.toStrictEqual(picture);
    expect(terrainSource).toHaveBeenCalledWith(source);
  });

  it("passes a terrain build on with its action id", async () => {
    const buildTerrain = vi
      .fn<Tilesets["buildTerrain"]>()
      .mockResolvedValue(
        tilesetStepResultSchema.parse({ Ok: tilesetExamples.derived })
      );
    const router = withTilesets({ buildTerrain });
    await expect(
      call(router.tilesets.buildTerrain, build)
    ).resolves.toStrictEqual(tilesetExamples.derived);
    expect(buildTerrain).toHaveBeenCalledWith(build);
  });

  it.each(tilesetExamples.storageFull)(
    "says how much room a save needs on a full disk",
    async (StorageFull) => {
      const fail = async () => await Promise.resolve({ StorageFull });
      const router = withTilesets({ derive: fail, buildTerrain: fail });
      const expected = {
        code: "STORAGE_FULL",
        defined: true,
        data: StorageFull,
      };
      await expect(call(router.tilesets.derive, step)).rejects.toMatchObject(
        expected
      );
      await expect(
        call(router.tilesets.buildTerrain, build)
      ).rejects.toMatchObject(expected);
    }
  );

  it.each(tilesetErrorSchema.options)("keeps %s distinct", async (Err) => {
    const fail = async () => await Promise.resolve({ Err });
    const router = withTilesets({
      list: fail,
      inspect: fail,
      derive: fail,
      approve: fail,
    });
    const expected = { code: Err, defined: true };
    await expect(
      call(router.tilesets.list, { projectId })
    ).rejects.toMatchObject(expected);
    await expect(
      call(router.tilesets.inspect, { projectId, resultId })
    ).rejects.toMatchObject(expected);
    await expect(call(router.tilesets.derive, step)).rejects.toMatchObject(
      expected
    );
    await expect(call(router.tilesets.approve, approval)).rejects.toMatchObject(
      expected
    );
  });

  it.each(tilesetErrorSchema.options)(
    "keeps %s distinct on a terrain",
    async (Err) => {
      const fail = async () => await Promise.resolve({ Err });
      const router = withTilesets({
        drawTerrain: fail,
        buildTerrain: fail,
        terrainSource: fail,
      });
      const expected = { code: Err, defined: true };
      await expect(
        call(router.tilesets.drawTerrain, draw)
      ).rejects.toMatchObject(expected);
      await expect(
        call(router.tilesets.buildTerrain, build)
      ).rejects.toMatchObject(expected);
      await expect(
        call(router.tilesets.terrainSource, source)
      ).rejects.toMatchObject(expected);
    }
  );
});

describe("Godot clip oRPC commands", () => {
  type Exports = Parameters<typeof createRouter>[8];
  const exportsRouter = (exports: Partial<Exports>) =>
    routerWith(
      { Ok: examples.project },
      undefined,
      null,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      exports
    );
  const input = godotClipInputSchema.parse(godotClipExamples.input);
  const start = startGodotClipInputSchema.parse(
    godotClipExamples.startInputs[0]
  );
  const delivery = godotDeliveryInputSchema.parse(
    godotClipExamples.deliveryInput
  );
  const check = recordGodotCheckInputSchema.parse(godotClipExamples.checkInput);

  it("returns the folder's inspection and the clip's state", async () => {
    const [inspection] = godotClipExamples.inspections;
    const [view] = godotClipExamples.views;
    const inspect = inspectGodotTargetInputSchema.parse(
      godotClipExamples.inspectInputs[0]
    );
    const inspectGodotTarget = vi
      .fn<Exports["inspectGodotTarget"]>()
      .mockResolvedValue(
        godotTargetInspectionResultSchema.parse({ Ok: inspection })
      );
    const godotClip = vi
      .fn<Exports["godotClip"]>()
      .mockResolvedValue(godotClipResultSchema.parse({ Ok: view }));
    const router = exportsRouter({ inspectGodotTarget, godotClip });
    await expect(
      call(router.exports.inspectGodotTarget, inspect)
    ).resolves.toStrictEqual(inspection);
    await expect(call(router.exports.godotClip, input)).resolves.toStrictEqual(
      view
    );
    expect(inspectGodotTarget).toHaveBeenCalledWith(inspect);
    expect(godotClip).toHaveBeenCalledWith(input);
  });

  it("sends each delivery step to its own command", async () => {
    const [answer] = godotClipExamples.deliveries;
    const result = godotClipDeliveryResultSchema.parse({ Ok: answer });
    const startGodotClip = vi
      .fn<Exports["startGodotClip"]>()
      .mockResolvedValue(result);
    const advanceGodotClip = vi
      .fn<Exports["advanceGodotClip"]>()
      .mockResolvedValue(result);
    const returnGodotClip = vi
      .fn<Exports["returnGodotClip"]>()
      .mockResolvedValue(result);
    const recordGodotCheck = vi
      .fn<Exports["recordGodotCheck"]>()
      .mockResolvedValue(result);
    const { exports } = exportsRouter({
      startGodotClip,
      advanceGodotClip,
      returnGodotClip,
      recordGodotCheck,
    });
    const answers = await Promise.all([
      call(exports.startGodotClip, start),
      call(exports.advanceGodotClip, delivery),
      call(exports.returnGodotClip, delivery),
      call(exports.recordGodotCheck, check),
    ]);
    expect(answers).toStrictEqual([answer, answer, answer, answer]);
    expect(startGodotClip.mock.calls).toStrictEqual([[start]]);
    expect(advanceGodotClip.mock.calls).toStrictEqual([[delivery]]);
    expect(returnGodotClip.mock.calls).toStrictEqual([[delivery]]);
    expect(recordGodotCheck.mock.calls).toStrictEqual([[check]]);
  });

  it.each(godotClipExamples.errors)("preserves %s", async (code) => {
    const view = godotClipResultSchema.parse({ Err: code });
    const step = godotClipDeliveryResultSchema.parse({ Err: code });
    const { exports } = exportsRouter({
      godotClip: vi.fn<Exports["godotClip"]>().mockResolvedValue(view),
      startGodotClip: vi
        .fn<Exports["startGodotClip"]>()
        .mockResolvedValue(step),
      advanceGodotClip: vi
        .fn<Exports["advanceGodotClip"]>()
        .mockResolvedValue(step),
      returnGodotClip: vi
        .fn<Exports["returnGodotClip"]>()
        .mockResolvedValue(step),
      recordGodotCheck: vi
        .fn<Exports["recordGodotCheck"]>()
        .mockResolvedValue(step),
    });
    const expected = { code, defined: true };
    await expect(call(exports.godotClip, input)).rejects.toMatchObject(
      expected
    );
    await expect(call(exports.startGodotClip, start)).rejects.toMatchObject(
      expected
    );
    await expect(
      call(exports.advanceGodotClip, delivery)
    ).rejects.toMatchObject(expected);
    await expect(call(exports.returnGodotClip, delivery)).rejects.toMatchObject(
      expected
    );
    await expect(call(exports.recordGodotCheck, check)).rejects.toMatchObject(
      expected
    );
  });
});

describe("Godot clip set oRPC commands", () => {
  type Exports = Parameters<typeof createRouter>[8];
  const exportsRouter = (exports: Partial<Exports>) =>
    routerWith(
      { Ok: examples.project },
      undefined,
      null,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      exports
    );
  const input = godotClipSetInputSchema.parse(godotClipSetExamples.inputs[0]);
  const start = startGodotClipSetInputSchema.parse(
    godotClipSetExamples.startInputs[0]
  );
  const delivery = godotDeliveryInputSchema.parse(
    godotClipExamples.deliveryInput
  );
  const check = recordGodotCheckInputSchema.parse(godotClipExamples.checkInput);
  const commands = (
    view: Awaited<ReturnType<Exports["godotClipSet"]>>,
    step: Awaited<ReturnType<Exports["startGodotClipSet"]>>
  ) => ({
    godotClipSet: vi.fn<Exports["godotClipSet"]>().mockResolvedValue(view),
    startGodotClipSet: vi
      .fn<Exports["startGodotClipSet"]>()
      .mockResolvedValue(step),
    advanceGodotClipSet: vi
      .fn<Exports["advanceGodotClipSet"]>()
      .mockResolvedValue(step),
    returnGodotClipSet: vi
      .fn<Exports["returnGodotClipSet"]>()
      .mockResolvedValue(step),
    recordGodotClipSetCheck: vi
      .fn<Exports["recordGodotClipSetCheck"]>()
      .mockResolvedValue(step),
  });
  const callAll = (router: ReturnType<typeof exportsRouter>) => [
    call(router.exports.godotClipSet, input),
    call(router.exports.startGodotClipSet, start),
    call(router.exports.advanceGodotClipSet, delivery),
    call(router.exports.returnGodotClipSet, delivery),
    call(router.exports.recordGodotClipSetCheck, check),
  ];

  it("sends the view and each step to its own command", async () => {
    const [view] = godotClipSetExamples.views;
    const [answer] = godotClipSetExamples.deliveries;
    const sent = commands(
      godotClipSetResultSchema.parse({ Ok: view }),
      godotClipSetDeliveryResultSchema.parse({ Ok: answer })
    );
    const answers = await Promise.all(callAll(exportsRouter(sent)));
    expect(answers).toStrictEqual([view, answer, answer, answer, answer]);
    expect(
      Object.values(sent).map((command) => command.mock.calls)
    ).toStrictEqual([
      [[input]],
      [[start]],
      [[delivery]],
      [[delivery]],
      [[check]],
    ]);
  });

  it("preserves an error of every command", async () => {
    const failure = { Err: "FILES_CHANGED" } as const;
    const answers = await Promise.allSettled(
      callAll(exportsRouter(commands(failure, failure)))
    );
    for (const answer of answers) {
      expect(answer).toMatchObject({
        status: "rejected",
        reason: { code: "FILES_CHANGED", defined: true },
      });
    }
  });
});

describe("Godot UI kit oRPC commands", () => {
  type Exports = Parameters<typeof createRouter>[8];
  const exportsRouter = (exports: Partial<Exports>) =>
    routerWith(
      { Ok: examples.project },
      undefined,
      null,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      exports
    );
  const input = godotUiKitInputSchema.parse(godotUiKitExamples.inputs[0]);
  const start = startGodotUiKitInputSchema.parse(
    godotUiKitExamples.startInputs[0]
  );
  const delivery = godotDeliveryInputSchema.parse(
    godotClipExamples.deliveryInput
  );
  const commands = (
    view: Awaited<ReturnType<Exports["godotUiKit"]>>,
    step: Awaited<ReturnType<Exports["startGodotUiKit"]>>
  ) => ({
    godotUiKit: vi.fn<Exports["godotUiKit"]>().mockResolvedValue(view),
    startGodotUiKit: vi
      .fn<Exports["startGodotUiKit"]>()
      .mockResolvedValue(step),
    advanceGodotUiKit: vi
      .fn<Exports["advanceGodotUiKit"]>()
      .mockResolvedValue(step),
    returnGodotUiKit: vi
      .fn<Exports["returnGodotUiKit"]>()
      .mockResolvedValue(step),
  });
  const callAll = (router: ReturnType<typeof exportsRouter>) => [
    call(router.exports.godotUiKit, input),
    call(router.exports.startGodotUiKit, start),
    call(router.exports.advanceGodotUiKit, delivery),
    call(router.exports.returnGodotUiKit, delivery),
  ];

  it("sends the view and each step to its own command", async () => {
    const [view] = godotUiKitExamples.views;
    const [answer] = godotUiKitExamples.deliveries;
    const sent = commands(
      godotUiKitResultSchema.parse({ Ok: view }),
      godotUiKitDeliveryResultSchema.parse({ Ok: answer })
    );
    const answers = await Promise.all(callAll(exportsRouter(sent)));
    expect(answers).toStrictEqual([view, answer, answer, answer]);
    expect(
      Object.values(sent).map((command) => command.mock.calls)
    ).toStrictEqual([[[input]], [[start]], [[delivery]], [[delivery]]]);
  });

  it("preserves an error of every command", async () => {
    const failure = { Err: "KIT_UNAVAILABLE" } as const;
    const answers = await Promise.allSettled(
      callAll(exportsRouter(commands(failure, failure)))
    );
    for (const answer of answers) {
      expect(answer).toMatchObject({
        status: "rejected",
        reason: { code: "KIT_UNAVAILABLE", defined: true },
      });
    }
  });
});

describe("Godot tileset oRPC commands", () => {
  type Exports = Parameters<typeof createRouter>[8];
  const exportsRouter = (exports: Partial<Exports>) =>
    routerWith(
      { Ok: examples.project },
      undefined,
      null,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      exports
    );
  const input = godotTilesetInputSchema.parse(godotTilesetExamples.input);
  const start = startGodotTilesetInputSchema.parse(
    godotTilesetExamples.startInputs[0]
  );
  const check = recordGodotTilesetCheckInputSchema.parse(
    godotTilesetExamples.checkInput
  );
  const delivery = godotDeliveryInputSchema.parse({
    projectId: check.projectId,
    deliveryId: check.deliveryId,
  });
  const project = { projectId: input.projectId };

  it("returns the tileset's state, its picture and what was sent", async () => {
    const [view] = godotTilesetExamples.views;
    const { sent } = godotTilesetExamples;
    const native = nativeGodotTilesetPictureResultSchema.parse({
      Ok: godotTilesetExamples.picture,
    });
    if ("Err" in native) {
      throw new Error("The tileset picture example is an error");
    }
    const picture = { ...native.Ok, image: "data:image/png;base64,AA==" };
    const godotTileset = vi
      .fn<Exports["godotTileset"]>()
      .mockResolvedValue(godotTilesetResultSchema.parse({ Ok: view }));
    const godotTilesetPicture = vi
      .fn<Exports["godotTilesetPicture"]>()
      .mockResolvedValue({ Ok: picture });
    const sentTilesets = vi
      .fn<Exports["sentTilesets"]>()
      .mockResolvedValue(sentTilesetsResultSchema.parse({ Ok: sent }));
    const { exports } = exportsRouter({
      godotTileset,
      godotTilesetPicture,
      sentTilesets,
    });
    const answers = await Promise.all([
      call(exports.godotTileset, input),
      call(exports.godotTilesetPicture, input),
      call(exports.sentTilesets, project),
    ]);
    expect(answers).toStrictEqual([view, picture, sent]);
    expect(godotTileset.mock.calls).toStrictEqual([[input]]);
    expect(godotTilesetPicture.mock.calls).toStrictEqual([[input]]);
    expect(sentTilesets.mock.calls).toStrictEqual([[project]]);
  });

  it("sends each delivery step to its own command", async () => {
    const [answer] = godotTilesetExamples.deliveries;
    const result = godotTilesetDeliveryResultSchema.parse({ Ok: answer });
    const startGodotTileset = vi
      .fn<Exports["startGodotTileset"]>()
      .mockResolvedValue(result);
    const advanceGodotTileset = vi
      .fn<Exports["advanceGodotTileset"]>()
      .mockResolvedValue(result);
    const returnGodotTileset = vi
      .fn<Exports["returnGodotTileset"]>()
      .mockResolvedValue(result);
    const recordGodotTilesetCheck = vi
      .fn<Exports["recordGodotTilesetCheck"]>()
      .mockResolvedValue(result);
    const { exports } = exportsRouter({
      startGodotTileset,
      advanceGodotTileset,
      returnGodotTileset,
      recordGodotTilesetCheck,
    });
    const answers = await Promise.all([
      call(exports.startGodotTileset, start),
      call(exports.advanceGodotTileset, delivery),
      call(exports.returnGodotTileset, delivery),
      call(exports.recordGodotTilesetCheck, check),
    ]);
    expect(answers).toStrictEqual([answer, answer, answer, answer]);
    expect(startGodotTileset.mock.calls).toStrictEqual([[start]]);
    expect(advanceGodotTileset.mock.calls).toStrictEqual([[delivery]]);
    expect(returnGodotTileset.mock.calls).toStrictEqual([[delivery]]);
    expect(recordGodotTilesetCheck.mock.calls).toStrictEqual([[check]]);
  });

  it.each(godotTilesetExamples.errors)("preserves %s", async (code) => {
    const failure = godotTilesetResultSchema.parse({ Err: code });
    if ("Ok" in failure) {
      throw new Error("The tileset error example is not an error");
    }
    const fail = async () => await Promise.resolve(failure);
    const { exports } = exportsRouter({
      godotTileset: fail,
      godotTilesetPicture: fail,
      startGodotTileset: fail,
      advanceGodotTileset: fail,
      returnGodotTileset: fail,
      recordGodotTilesetCheck: fail,
      sentTilesets: fail,
    });
    const answers = await Promise.allSettled([
      call(exports.godotTileset, input),
      call(exports.godotTilesetPicture, input),
      call(exports.startGodotTileset, start),
      call(exports.advanceGodotTileset, delivery),
      call(exports.returnGodotTileset, delivery),
      call(exports.recordGodotTilesetCheck, check),
      call(exports.sentTilesets, project),
    ]);
    const reason: unknown = expect.objectContaining({
      code,
      defined: true,
    });
    expect(answers).toStrictEqual(
      answers.map(() => ({ status: "rejected", reason }))
    );
  });
});

describe("Job preview oRPC commands", () => {
  it("keeps project ownership and artifact failures distinct", async () => {
    const projectId = examples.project.id;
    const router = routerWith(
      { Ok: examples.project },
      undefined,
      null,
      undefined,
      undefined,
      {
        preview: vi
          .fn<Parameters<typeof createRouter>[4]["preview"]>()
          .mockResolvedValue({ Err: "PROJECT_REQUIRED" }),
        referencePreview: vi
          .fn<Parameters<typeof createRouter>[4]["referencePreview"]>()
          .mockResolvedValue({ Err: "ARTIFACT_UNAVAILABLE" }),
      }
    );
    await expect(
      call(router.jobs.preview, {
        projectId,
        jobId: projectId,
        resultId: projectId,
      })
    ).rejects.toMatchObject({ code: "PROJECT_REQUIRED" });
    await expect(
      call(router.jobs.referencePreview, {
        projectId,
        revisionId: projectId,
      })
    ).rejects.toMatchObject({ code: "ARTIFACT_UNAVAILABLE" });
  });
});

describe("Project oRPC commands", () => {
  it("returns the created project and active project", async () => {
    const router = routerWith({ Ok: examples.project });
    await expect(
      call(router.projects.create, examples.input)
    ).resolves.toStrictEqual(examples.project);
    await expect(
      call(router.projects.current, undefined)
    ).resolves.toStrictEqual(examples.project);
  });

  it("returns a reopened project and null after closing", async () => {
    expect(projectWasClosed({ Ok: null })).toBeTruthy();
    expect(projectWasClosed({ Err: "PROJECT_ACTIVE" })).toBeFalsy();
    const router = routerWith({ Ok: examples.reopenedProject });
    await expect(call(router.projects.open, undefined)).resolves.toStrictEqual(
      examples.reopenedProject
    );
    await expect(call(router.projects.close, undefined)).resolves.toBeNull();
  });

  it.each(["JOB_CLOSE_FAILED", "JOB_DRAIN_TIMEOUT"] as const)(
    "preserves project close failure %s",
    async (code) => {
      expect(projectWasClosed({ Err: code })).toBeTruthy();
      const router = routerWith({ Ok: examples.project }, { Err: code });
      await expect(
        call(router.projects.close, undefined)
      ).rejects.toMatchObject({
        code,
        defined: true,
      });
    }
  );

  it.each(examples.errors)("preserves project error %s", async (example) => {
    const code = projectErrorSchema.parse(example);
    const router = routerWith({ Err: code });
    await expect(
      call(router.projects.create, examples.input)
    ).rejects.toMatchObject({
      code,
      defined: true,
    });
    await expect(
      call(router.projects.current, undefined)
    ).rejects.toMatchObject({
      code,
      defined: true,
    });
    await expect(call(router.projects.open, undefined)).rejects.toMatchObject({
      code,
      defined: true,
    });
  });
});

describe("Imported Source preview oRPC command", () => {
  it("returns the shared PNG data URL", async () => {
    const router = routerWith(
      { Ok: examples.project },
      undefined,
      importExamples.preview.dataUrl
    );
    await expect(
      call(router.assets.importedSourcePreview, importExamples.sourceInput)
    ).resolves.toBe(importExamples.preview.dataUrl);
  });

  it("returns the shared artifact error for an unavailable preview", async () => {
    const router = routerWith({ Ok: examples.project });
    await expect(
      call(router.assets.importedSourcePreview, importExamples.sourceInput)
    ).rejects.toMatchObject({
      code: importExamples.preview.error,
      defined: true,
    });
  });
});

describe("Pixel grid oRPC commands", () => {
  it("returns Source inspection, exact Target Size result, list and PNG previews", async () => {
    const parsed = pixelGridResultSchema.parse({ Ok: gridExamples.result });
    if (!("Ok" in parsed)) {
      throw new Error("Invalid contract fixture");
    }
    const router = routerWith({ Ok: examples.project }, undefined, null, {
      inspectPixelGrid: vi
        .fn<Parameters<typeof createRouter>[7]["inspectPixelGrid"]>()
        .mockResolvedValue({ Ok: gridExamples.inspection }),
      applyPixelGrid: vi
        .fn<Parameters<typeof createRouter>[7]["applyPixelGrid"]>()
        .mockResolvedValue(parsed),
      listPixelGridResults: vi
        .fn<Parameters<typeof createRouter>[7]["listPixelGridResults"]>()
        .mockResolvedValue({ Ok: [parsed.Ok] }),
      gridInputPreview: vi
        .fn<Parameters<typeof createRouter>[7]["gridInputPreview"]>()
        .mockResolvedValue(importExamples.preview.dataUrl),
      pixelGridPreview: vi
        .fn<Parameters<typeof createRouter>[7]["pixelGridPreview"]>()
        .mockResolvedValue(importExamples.preview.dataUrl),
    });
    const sourceInput = {
      projectId: gridExamples.input.projectId,
      resultId: gridExamples.input.resultId,
    };
    await expect(
      call(router.editing.inspectPixelGrid, sourceInput)
    ).resolves.toStrictEqual(gridExamples.inspection);
    await expect(
      call(
        router.editing.applyPixelGrid,
        savePixelGridInputSchema.parse(gridExamples.saveInput)
      )
    ).resolves.toStrictEqual(gridExamples.result);
    await expect(
      call(router.editing.listPixelGridResults, {
        projectId: sourceInput.projectId,
      })
    ).resolves.toStrictEqual([gridExamples.result]);
    await expect(
      call(router.editing.gridInputPreview, sourceInput)
    ).resolves.toBe(importExamples.preview.dataUrl);
    await expect(
      call(router.editing.pixelGridPreview, {
        projectId: sourceInput.projectId,
        resultId: gridExamples.result.candidate.resultId,
      })
    ).resolves.toBe(importExamples.preview.dataUrl);
  });

  it("passes colors, trim and the sampling report through unchanged", async () => {
    const [sampling] = gridExamples.samplingReports;
    const parsed = gridPreviewResultSchema.parse({
      Ok: {
        ...gridExamples.previewMetadata,
        settings: {
          ...gridExamples.previewMetadata.settings,
          colors: 24,
          trim: true,
        },
        sampling,
        inputPng: importExamples.preview.dataUrl,
        targetPng: importExamples.preview.dataUrl,
      },
    });
    if (!("Ok" in parsed)) {
      throw new Error("Invalid contract fixture");
    }
    const previewPixelGrid = vi
      .fn<Parameters<typeof createRouter>[7]["previewPixelGrid"]>()
      .mockResolvedValue(parsed);
    const router = routerWith({ Ok: examples.project }, undefined, null, {
      previewPixelGrid,
    });
    const input = applyPixelGridInputSchema.parse(gridExamples.coloredInput);
    await expect(
      call(router.editing.previewPixelGrid, input)
    ).resolves.toStrictEqual(parsed.Ok);
    expect(previewPixelGrid).toHaveBeenCalledWith(gridExamples.coloredInput);
    const { inputPng: _inputPng, ...target } = parsed.Ok;
    await expect(
      call(router.editing.previewGridTarget, input)
    ).resolves.toStrictEqual(target);
    previewPixelGrid.mockResolvedValueOnce({ Err: "STALE_PREVIEW" });
    await expect(
      call(router.editing.previewGridTarget, input)
    ).rejects.toMatchObject({
      code: "STALE_PREVIEW",
    });
  });

  it("rejects a Grid save without the previewed palette", async () => {
    const applyPixelGrid =
      vi.fn<Parameters<typeof createRouter>[7]["applyPixelGrid"]>();
    const router = routerWith({ Ok: examples.project }, undefined, null, {
      applyPixelGrid,
    });
    await expect(
      // @ts-expect-error Exercise runtime validation with a missing required field.
      call(router.editing.applyPixelGrid, {
        grid: { ...gridExamples.input, fit: "pad" },
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(applyPixelGrid).not.toHaveBeenCalled();
  });

  it.each(gridExamples.errors)(
    "preserves typed grid error %s",
    async (example) => {
      const code = pixelGridErrorSchema.parse(example);
      const router = routerWith({ Ok: examples.project }, undefined, null, {
        applyPixelGrid: vi
          .fn<Parameters<typeof createRouter>[7]["applyPixelGrid"]>()
          .mockResolvedValue({ Err: code }),
      });
      await expect(
        call(
          router.editing.applyPixelGrid,
          savePixelGridInputSchema.parse(gridExamples.saveInput)
        )
      ).rejects.toMatchObject({ code, defined: true });
    }
  );
});

describe("Integer scale oRPC commands", () => {
  it("returns exact scaled Candidate, scoped results and preview", async () => {
    const parsed = integerScaleResultSchema.parse({ Ok: scaleExamples.result });
    if (!("Ok" in parsed)) {
      throw new Error("Invalid contract fixture");
    }
    const router = routerWith({ Ok: examples.project }, undefined, null, {
      applyIntegerScale: vi
        .fn<Parameters<typeof createRouter>[7]["applyIntegerScale"]>()
        .mockResolvedValue(parsed),
      listIntegerScaleResults: vi
        .fn<Parameters<typeof createRouter>[7]["listIntegerScaleResults"]>()
        .mockResolvedValue({ Ok: [parsed.Ok] }),
      integerScalePreview: vi
        .fn<Parameters<typeof createRouter>[7]["integerScalePreview"]>()
        .mockResolvedValue(importExamples.preview.dataUrl),
    });
    await expect(
      call(router.editing.applyIntegerScale, scaleExamples.input)
    ).resolves.toStrictEqual(scaleExamples.result);
    await expect(
      call(router.editing.listIntegerScaleResults, {
        projectId: scaleExamples.input.projectId,
        resultId: scaleExamples.input.resultId,
      })
    ).resolves.toStrictEqual([scaleExamples.result]);
    await expect(
      call(router.editing.integerScalePreview, {
        projectId: scaleExamples.input.projectId,
        resultId: scaleExamples.result.candidate.resultId,
      })
    ).resolves.toBe(importExamples.preview.dataUrl);
    await expect(
      call(router.editing.applyIntegerScale, {
        ...scaleExamples.input,
        factor: 1.5,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it.each(scaleExamples.errors)(
    "preserves typed scale error %s",
    async (example) => {
      const code = integerScaleErrorSchema.parse(example);
      const router = routerWith({ Ok: examples.project }, undefined, null, {
        applyIntegerScale: vi
          .fn<Parameters<typeof createRouter>[7]["applyIntegerScale"]>()
          .mockResolvedValue({ Err: code }),
      });
      await expect(
        call(router.editing.applyIntegerScale, scaleExamples.input)
      ).rejects.toMatchObject({ code, defined: true });
    }
  );
});

describe("Candidate approval oRPC command", () => {
  it("returns the approved identity or preserves the typed save error", async () => {
    const result = approvalResultSchema.parse({
      Ok: approvalExamples.approval,
    });
    const input = approvalInputSchema.parse(approvalExamples.input);
    const approve = vi
      .fn<Parameters<typeof createRouter>[5]["approve"]>()
      .mockResolvedValueOnce(result);
    const router = routerWith(
      { Ok: examples.project },
      undefined,
      null,
      undefined,
      approve
    );
    await expect(call(router.assets.approve, input)).resolves.toStrictEqual(
      approvalExamples.approval
    );
    expect(approve).toHaveBeenCalledWith(input);
  });

  it.each(approvalExamples.errors)(
    "preserves approval error %s",
    async (code) => {
      const approve = vi
        .fn<Parameters<typeof createRouter>[5]["approve"]>()
        .mockResolvedValue({ Err: approvalErrorSchema.parse(code) });
      const router = routerWith(
        { Ok: examples.project },
        undefined,
        null,
        undefined,
        approve
      );
      await expect(
        call(
          router.assets.approve,
          approvalInputSchema.parse(approvalExamples.input)
        )
      ).rejects.toMatchObject({ code, defined: true });
    }
  );
});

describe("Background oRPC commands", () => {
  it("returns actual alpha evidence, the persisted Candidate and its preview", async () => {
    const input = applyBackgroundInputSchema.parse(backgroundExamples.input);
    const result = backgroundResultSchema.parse({
      Ok: backgroundExamples.result,
    });
    if (!("Ok" in result)) {
      throw new Error("Invalid background fixture");
    }
    const router = routerWith({ Ok: examples.project }, undefined, null, {
      inspectBackground: vi
        .fn<Parameters<typeof createRouter>[7]["inspectBackground"]>()
        .mockResolvedValue({ Ok: backgroundExamples.inspection }),
      applyBackground: vi
        .fn<Parameters<typeof createRouter>[7]["applyBackground"]>()
        .mockResolvedValue(result),
      listBackgroundResults: vi
        .fn<Parameters<typeof createRouter>[7]["listBackgroundResults"]>()
        .mockResolvedValue({ Ok: [result.Ok] }),
      backgroundPreview: vi
        .fn<Parameters<typeof createRouter>[7]["backgroundPreview"]>()
        .mockResolvedValue(importExamples.preview.dataUrl),
    });
    const source = { projectId: input.projectId, resultId: input.resultId };
    await expect(
      call(router.editing.inspectBackground, source)
    ).resolves.toStrictEqual(backgroundExamples.inspection);
    await expect(
      call(router.editing.applyBackground, input)
    ).resolves.toStrictEqual(backgroundExamples.result);
    await expect(
      call(router.editing.listBackgroundResults, {
        projectId: input.projectId,
      })
    ).resolves.toStrictEqual([backgroundExamples.result]);
    await expect(
      call(router.editing.backgroundPreview, {
        ...source,
        resultId: result.Ok.candidate.resultId,
      })
    ).resolves.toBe(importExamples.preview.dataUrl);
  });

  it("routes local threshold preview and durable Candidate", async () => {
    const input = alphaThresholdInputSchema.parse(
      backgroundExamples.thresholdInput
    );
    const result = backgroundResultSchema.parse({
      Ok: backgroundExamples.thresholdResult,
    });
    const preview = {
      ...backgroundExamples.thresholdMetadata,
      png: importExamples.preview.dataUrl,
    };
    const router = routerWith({ Ok: examples.project }, undefined, null, {
      previewAlphaThreshold: vi
        .fn<Parameters<typeof createRouter>[7]["previewAlphaThreshold"]>()
        .mockResolvedValue({ Ok: preview }),
      applyAlphaThreshold: vi
        .fn<Parameters<typeof createRouter>[7]["applyAlphaThreshold"]>()
        .mockResolvedValue(result),
    });
    await expect(
      call(router.editing.previewAlphaThreshold, input)
    ).resolves.toStrictEqual(preview);
    await expect(
      call(router.editing.applyAlphaThreshold, input)
    ).resolves.toStrictEqual(backgroundExamples.thresholdResult);
  });

  it.each(backgroundExamples.errors)(
    "preserves typed background error %s",
    async (example) => {
      const code = backgroundErrorSchema.parse(example);
      const router = routerWith({ Ok: examples.project }, undefined, null, {
        applyBackground: vi
          .fn<Parameters<typeof createRouter>[7]["applyBackground"]>()
          .mockResolvedValue({ Err: code }),
        previewAlphaThreshold: vi
          .fn<Parameters<typeof createRouter>[7]["previewAlphaThreshold"]>()
          .mockResolvedValue({ Err: code }),
        applyAlphaThreshold: vi
          .fn<Parameters<typeof createRouter>[7]["applyAlphaThreshold"]>()
          .mockResolvedValue({ Err: code }),
      });
      const thresholdInput = alphaThresholdInputSchema.parse(
        backgroundExamples.thresholdInput
      );
      await expect(
        call(router.editing.previewAlphaThreshold, thresholdInput)
      ).rejects.toMatchObject({
        code,
        defined: true,
      });
      await expect(
        call(router.editing.applyAlphaThreshold, thresholdInput)
      ).rejects.toMatchObject({
        code,
        defined: true,
      });
      await expect(
        call(
          router.editing.applyBackground,
          applyBackgroundInputSchema.parse(backgroundExamples.input)
        )
      ).rejects.toMatchObject({ code, defined: true });
    }
  );
});

describe("Color variant oRPC commands", () => {
  it("preserves the maximum uint64 string, current preview and Candidate", async () => {
    const input = colorVariantInputSchema.parse(colorVariantExamples.input);
    const output = colorVariantExamples.preview;
    const native = vi
      .fn<Parameters<typeof createRouter>[7]["previewColorVariant"]>()
      .mockResolvedValue({ Ok: output });
    const router = routerWith({ Ok: examples.project }, undefined, null, {
      previewColorVariant: native,
      applyColorVariant: vi
        .fn<Parameters<typeof createRouter>[7]["applyColorVariant"]>()
        .mockResolvedValue({ Ok: colorVariantExamples.result }),
      listColorVariants: vi
        .fn<Parameters<typeof createRouter>[7]["listColorVariants"]>()
        .mockResolvedValue({ Ok: [colorVariantExamples.result] }),
      colorVariantPreview: vi
        .fn<Parameters<typeof createRouter>[7]["colorVariantPreview"]>()
        .mockResolvedValue(colorVariantExamples.preview.png),
    });
    await expect(
      call(router.editing.previewColorVariant, input)
    ).resolves.toStrictEqual(output);
    expect(native).toHaveBeenCalledWith(input);
    await expect(
      call(
        router.editing.applyColorVariant,
        saveColorVariantInputSchema.parse(colorVariantExamples.applyInput)
      )
    ).resolves.toStrictEqual(colorVariantExamples.result);
    await expect(
      call(router.editing.listColorVariants, colorVariantExamples.listInput)
    ).resolves.toStrictEqual([colorVariantExamples.result]);
    await expect(
      call(
        router.editing.colorVariantPreview,
        colorVariantExamples.savedPreviewInput
      )
    ).resolves.toBe(colorVariantExamples.preview.png);
  });

  it("rejects a uint64 overflow before calling the native worker", async () => {
    const native =
      vi.fn<Parameters<typeof createRouter>[7]["previewColorVariant"]>();
    const router = routerWith({ Ok: examples.project }, undefined, null, {
      previewColorVariant: native,
    });
    await expect(
      call(router.editing.previewColorVariant, {
        ...colorVariantInputSchema.parse(colorVariantExamples.input),
        material: { materialId: "glass", seed: "18446744073709551616" },
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(native).not.toHaveBeenCalled();
  });

  it.each(colorVariantExamples.errors)(
    "preserves typed color variant error %s",
    async (example) => {
      const code = colorVariantErrorSchema.parse(example);
      const router = routerWith({ Ok: examples.project }, undefined, null, {
        previewColorVariant: vi
          .fn<Parameters<typeof createRouter>[7]["previewColorVariant"]>()
          .mockResolvedValue({ Err: code }),
      });
      await expect(
        call(
          router.editing.previewColorVariant,
          colorVariantInputSchema.parse(colorVariantExamples.input)
        )
      ).rejects.toMatchObject({ code, defined: true });
    }
  );
});

describe("Manual cleanup oRPC commands", () => {
  it("passes the reviewed draft, undo, save and saved list through the worker boundary", async () => {
    const input = cleanupInputSchema.parse(cleanupExamples.input);
    const preview = vi
      .fn<Parameters<typeof createRouter>[7]["previewCleanup"]>()
      .mockResolvedValue({ Ok: cleanupExamples.preview });
    const router = routerWith({ Ok: examples.project }, undefined, null, {
      previewCleanup: preview,
      undoCleanup: vi
        .fn<Parameters<typeof createRouter>[7]["undoCleanup"]>()
        .mockResolvedValue({
          Ok: { ...cleanupExamples.preview, strokeCount: 0 },
        }),
      applyCleanup: vi
        .fn<Parameters<typeof createRouter>[7]["applyCleanup"]>()
        .mockResolvedValue({ Ok: cleanupExamples.candidate }),
      listCleanupResults: vi
        .fn<Parameters<typeof createRouter>[7]["listCleanupResults"]>()
        .mockResolvedValue({ Ok: [cleanupExamples.candidate] }),
    });
    await expect(
      call(router.editing.previewCleanup, input)
    ).resolves.toStrictEqual(cleanupExamples.preview);
    expect(preview).toHaveBeenCalledWith(input);
    await expect(
      call(router.editing.undoCleanup, input)
    ).resolves.toMatchObject({
      strokeCount: 0,
    });
    await expect(
      call(
        router.editing.applyCleanup,
        saveCleanupInputSchema.parse(cleanupExamples.applyInput)
      )
    ).resolves.toStrictEqual(cleanupExamples.candidate);
    await expect(
      call(router.editing.listCleanupResults, cleanupExamples.listInput)
    ).resolves.toStrictEqual([cleanupExamples.candidate]);
  });

  it.each(cleanupExamples.errors)(
    "preserves typed cleanup error %s",
    async (example) => {
      const code = cleanupErrorSchema.parse(example);
      const router = routerWith({ Ok: examples.project }, undefined, null, {
        previewCleanup: vi
          .fn<Parameters<typeof createRouter>[7]["previewCleanup"]>()
          .mockResolvedValue({ Err: code }),
        undoCleanup: vi
          .fn<Parameters<typeof createRouter>[7]["undoCleanup"]>()
          .mockResolvedValue({ Err: code }),
        applyCleanup: vi
          .fn<Parameters<typeof createRouter>[7]["applyCleanup"]>()
          .mockResolvedValue({ Err: code }),
        listCleanupResults: vi
          .fn<Parameters<typeof createRouter>[7]["listCleanupResults"]>()
          .mockResolvedValue({ Err: code }),
      });
      await expect(
        call(router.editing.previewCleanup, cleanupExamples.input)
      ).rejects.toMatchObject({
        code,
        defined: true,
      });
      await expect(
        call(router.editing.undoCleanup, cleanupExamples.input)
      ).rejects.toMatchObject({
        code,
        defined: true,
      });
      await expect(
        call(router.editing.applyCleanup, cleanupExamples.applyInput)
      ).rejects.toMatchObject({ code, defined: true });
      await expect(
        call(router.editing.listCleanupResults, cleanupExamples.listInput)
      ).rejects.toMatchObject({ code, defined: true });
    }
  );
});
