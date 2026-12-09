import { projectErrorSchema } from "@gameartcraft/contracts";
import { call } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import importExamples from "../../../packages/contracts/tests/fixtures/png-import.json";
import examples from "../../../packages/contracts/tests/fixtures/projects.json";
import { createRouter } from "../src/worker/ipc/router";

function routerWith(
  result: Awaited<ReturnType<Parameters<typeof createRouter>[4]["create"]>>,
  closeResult?: Awaited<
    ReturnType<Parameters<typeof createRouter>[4]["close"]>
  >,
  preview: string | null = null
) {
  return createRouter(
    "0.0.0",
    () => "0.0.0",
    {
      diagnose: vi.fn<Parameters<typeof createRouter>[2]["diagnose"]>(),
      current: () => null,
    },
    {
      start: vi.fn<Parameters<typeof createRouter>[3]["start"]>(),
      status: () => "idle",
      cancel: () => "cancelled",
    },
    {
      create: async () => await Promise.resolve(result),
      current: async () =>
        await Promise.resolve("Ok" in result ? result.Ok : null),
      open: async () => await Promise.resolve(result),
      close: async () => await Promise.resolve(closeResult ?? { Ok: null }),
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
    },
    {
      importPng: vi.fn<Parameters<typeof createRouter>[6]["importPng"]>(),
      listImports: vi.fn<Parameters<typeof createRouter>[6]["listImports"]>(),
      importedSourcePreview: async () => await Promise.resolve(preview),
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
      applyPaletteLock:
        vi.fn<Parameters<typeof createRouter>[8]["applyPaletteLock"]>(),
      listPaletteLockResults:
        vi.fn<Parameters<typeof createRouter>[8]["listPaletteLockResults"]>(),
      paletteLockPreview:
        vi.fn<Parameters<typeof createRouter>[8]["paletteLockPreview"]>(),
    }
  );
}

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
    const router = routerWith({ Ok: examples.reopenedProject });
    await expect(call(router.projects.open, undefined)).resolves.toStrictEqual(
      examples.reopenedProject
    );
    await expect(call(router.projects.close, undefined)).resolves.toBeNull();
  });

  it.each(["JOB_CLOSE_FAILED", "JOB_DRAIN_TIMEOUT"] as const)(
    "preserves project close failure %s",
    async (code) => {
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
