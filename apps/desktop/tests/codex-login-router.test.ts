import { call } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { createRouter } from "../src/worker/ipc/router";

function routerWith(
  started: Awaited<ReturnType<Parameters<typeof createRouter>[3]["start"]>>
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
      start: async () => await Promise.resolve(started),
      status: () => "idle",
      cancel: () => "cancelled",
    },
    {
      inspectFolder:
        vi.fn<Parameters<typeof createRouter>[4]["inspectFolder"]>(),
      create: vi.fn<Parameters<typeof createRouter>[4]["create"]>(),
      current: async () => await Promise.resolve({ Ok: null }),
      open: vi.fn<Parameters<typeof createRouter>[4]["open"]>(),
      close: async () => await Promise.resolve({ Ok: null }),
    },
    {
      usageLimit: vi.fn<Parameters<typeof createRouter>[5]["usageLimit"]>(),
      recheckUsageLimit:
        vi.fn<Parameters<typeof createRouter>[5]["recheckUsageLimit"]>(),
      continueAfterLimit:
        vi.fn<Parameters<typeof createRouter>[5]["continueAfterLimit"]>(),
      start: vi.fn<Parameters<typeof createRouter>[5]["start"]>(),
      cancel: vi.fn<Parameters<typeof createRouter>[5]["cancel"]>(),
      retry: vi.fn<Parameters<typeof createRouter>[5]["retry"]>(),
      preview: vi.fn<Parameters<typeof createRouter>[5]["preview"]>(),
      referencePreview:
        vi.fn<Parameters<typeof createRouter>[5]["referencePreview"]>(),
      list: vi.fn<Parameters<typeof createRouter>[5]["list"]>(),
      journal: vi.fn<Parameters<typeof createRouter>[5]["journal"]>(),
      setJournalAside:
        vi.fn<Parameters<typeof createRouter>[5]["setJournalAside"]>(),
    },
    {
      approvedRevisionPreview:
        vi.fn<Parameters<typeof createRouter>[6]["approvedRevisionPreview"]>(),
      approve: vi.fn<Parameters<typeof createRouter>[6]["approve"]>(),
      inspectImport:
        vi.fn<Parameters<typeof createRouter>[6]["inspectImport"]>(),
      discardImport: () => null,
      importPng: vi.fn<Parameters<typeof createRouter>[6]["importPng"]>(),
      listImports: vi.fn<Parameters<typeof createRouter>[6]["listImports"]>(),
      importedSourcePreview:
        vi.fn<Parameters<typeof createRouter>[6]["importedSourcePreview"]>(),
    },
    {
      saveStyleProfile:
        vi.fn<Parameters<typeof createRouter>[7]["saveStyleProfile"]>(),
      getStyleProfile:
        vi.fn<Parameters<typeof createRouter>[7]["getStyleProfile"]>(),
      savePalette: vi.fn<Parameters<typeof createRouter>[7]["savePalette"]>(),
      listPalettes: vi.fn<Parameters<typeof createRouter>[7]["listPalettes"]>(),
    },
    {
      previewCleanup:
        vi.fn<Parameters<typeof createRouter>[8]["previewCleanup"]>(),
      undoCleanup: vi.fn<Parameters<typeof createRouter>[8]["undoCleanup"]>(),
      applyCleanup: vi.fn<Parameters<typeof createRouter>[8]["applyCleanup"]>(),
      listCleanupResults:
        vi.fn<Parameters<typeof createRouter>[8]["listCleanupResults"]>(),
      previewColorVariant:
        vi.fn<Parameters<typeof createRouter>[8]["previewColorVariant"]>(),
      applyColorVariant:
        vi.fn<Parameters<typeof createRouter>[8]["applyColorVariant"]>(),
      listColorVariants:
        vi.fn<Parameters<typeof createRouter>[8]["listColorVariants"]>(),
      colorVariantPreview:
        vi.fn<Parameters<typeof createRouter>[8]["colorVariantPreview"]>(),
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
        vi.fn<Parameters<typeof createRouter>[8]["inspectPixelGrid"]>(),
      gridInputPreview:
        vi.fn<Parameters<typeof createRouter>[8]["gridInputPreview"]>(),
      previewPixelGrid:
        vi.fn<Parameters<typeof createRouter>[8]["previewPixelGrid"]>(),
      applyPixelGrid:
        vi.fn<Parameters<typeof createRouter>[8]["applyPixelGrid"]>(),
      listPixelGridResults:
        vi.fn<Parameters<typeof createRouter>[8]["listPixelGridResults"]>(),
      applyHdResize:
        vi.fn<Parameters<typeof createRouter>[8]["applyHdResize"]>(),
      hdResizePreview:
        vi.fn<Parameters<typeof createRouter>[8]["hdResizePreview"]>(),
      applyIntegerScale:
        vi.fn<Parameters<typeof createRouter>[8]["applyIntegerScale"]>(),
      listIntegerScaleResults:
        vi.fn<Parameters<typeof createRouter>[8]["listIntegerScaleResults"]>(),
      integerScalePreview:
        vi.fn<Parameters<typeof createRouter>[8]["integerScalePreview"]>(),
      pixelGridPreview:
        vi.fn<Parameters<typeof createRouter>[8]["pixelGridPreview"]>(),
      previewPaletteRemap:
        vi.fn<Parameters<typeof createRouter>[8]["previewPaletteRemap"]>(),
      applyPaletteRemap:
        vi.fn<Parameters<typeof createRouter>[8]["applyPaletteRemap"]>(),
      listPaletteRemapResults:
        vi.fn<Parameters<typeof createRouter>[8]["listPaletteRemapResults"]>(),
      paletteRemapPreview:
        vi.fn<Parameters<typeof createRouter>[8]["paletteRemapPreview"]>(),
      applyPaletteLock:
        vi.fn<Parameters<typeof createRouter>[8]["applyPaletteLock"]>(),
      listPaletteLockResults:
        vi.fn<Parameters<typeof createRouter>[8]["listPaletteLockResults"]>(),
      paletteLockPreview:
        vi.fn<Parameters<typeof createRouter>[8]["paletteLockPreview"]>(),
    },
    {
      inspectPng: vi.fn<Parameters<typeof createRouter>[9]["inspectPng"]>(),
      writePng: vi.fn<Parameters<typeof createRouter>[9]["writePng"]>(),
      preparePng: vi.fn<Parameters<typeof createRouter>[9]["preparePng"]>(),
      list: vi.fn<Parameters<typeof createRouter>[9]["list"]>(),
      openWrittenPng:
        vi.fn<Parameters<typeof createRouter>[9]["openWrittenPng"]>(),
    },
    {
      catalogNeedsRebuild:
        vi.fn<Parameters<typeof createRouter>[10]["catalogNeedsRebuild"]>(),
      list: vi.fn<Parameters<typeof createRouter>[10]["list"]>(),
      saveAssetTags:
        vi.fn<Parameters<typeof createRouter>[10]["saveAssetTags"]>(),
      preview: vi.fn<Parameters<typeof createRouter>[10]["preview"]>(),
      record: vi.fn<Parameters<typeof createRouter>[10]["record"]>(),
    }
  );
}

describe("Codex sign-in transport", () => {
  it("maps an unopened browser to a typed oRPC error", async () => {
    const router = routerWith({ browserOpened: false });
    await expect(
      call(router.codex.startLogin, undefined)
    ).rejects.toMatchObject({
      code: "BROWSER_UNAVAILABLE",
      defined: true,
    });
  });

  it("returns the core status once the browser opened", async () => {
    const router = routerWith({ browserOpened: true, status: "pending" });
    await expect(call(router.codex.startLogin, undefined)).resolves.toBe(
      "pending"
    );
  });
});
