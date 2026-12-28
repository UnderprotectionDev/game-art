import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, _electron as electron } from "@playwright/test";
import type { Page } from "@playwright/test";

import { activate } from "../../../.claude/skills/verify-gameartcraft/harness";
import examples from "../../../packages/contracts/tests/fixtures/palette-remap.json" with { type: "json" };
import { createPalette } from "./art-direction-helpers";
import { closeApp, test } from "./close-app";

const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
const activeTool = (page: Page) =>
  page.locator(".editor-tool-mount:not([hidden])");
const inspector = (page: Page) => activeTool(page).locator(".editor-inspector");
const tool = async (page: Page, name: string) => {
  await editor(page)
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true })
    .click();
};

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/palette-lock.png"
);

test("an offline imported PNG remaps to a reopened palette, previews before publication and recovers its own candidate", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const root = test.info().outputPath("fixture");
  const folder = resolve(root, "project");
  mkdirSync(folder, { recursive: true });
  const bin = resolve(root, "bin");
  mkdirSync(bin);
  const marker = resolve(root, "provider-called");
  writeFileSync(
    resolve(bin, "codex"),
    '#!/bin/sh\ntouch "$PROVIDER_MARKER"\nexit 1\n',
    { mode: 0o755 }
  );
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
  env.PROVIDER_MARKER = marker;
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const app = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args: [userDataArg],
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, executablePath: electronPath, args: [desktop, userDataArg] }
  );
  try {
    const page = await app.firstWindow();
    await page.context().setOffline(true);
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Offline remap");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    const create = page.getByRole("button", { name: "Create Project" });
    await expect(create).toBeEnabled();
    await create.press("Enter");
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await expect(page.getByText("No palettes yet")).toBeVisible();
    await createPalette(
      page,
      examples.result.palette.name,
      examples.result.palette.colors
    );
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, fixture);
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    // Import stays disabled until the Library catalog is ready.
    await expect(
      page.getByRole("button", { name: "Import PNG" }).first()
    ).toBeEnabled();
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(editor(page)).toBeVisible();
    const [sourceId] = readdirSync(resolve(folder, "assets"));
    if (sourceId === undefined) {
      throw new Error("Source directory is missing");
    }
    const original = readFileSync(fixture);
    const source = resolve(folder, "assets", sourceId, "source.png");
    const sourceRecord = readFileSync(
      resolve(folder, "assets", sourceId, "source.generation.json")
    );
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await page.reload();
    await page.context().setOffline(true);
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("button", { name: "Open in Editor" })
      .click();
    await tool(page, "Palette");
    await inspector(page)
      .getByRole("combobox", { name: "Palette" })
      .selectOption({
        label: `${examples.result.palette.name} · ${examples.result.palette.colors.length} colors`,
      });
    await inspector(page)
      .getByRole("button", { name: "Preview remap" })
      .click();
    const after = activeTool(page).getByRole("img", {
      name: `Remapped to ${examples.result.palette.name}`,
    });
    await expect(after).toBeVisible();
    await activeTool(page)
      .getByRole("button", { name: "Split", exact: true })
      .click();
    await expect(
      activeTool(page).getByRole("img", { name: /before palette$/u })
    ).toBeVisible();
    await expect(after).toBeVisible();
    await activeTool(page).getByRole("button", { name: "1:1" }).click();
    const expectedPreviewPixels = [
      0, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 127, 0, 0, 0, 0,
    ];
    // The canvas is visible before its asynchronous draw completes.
    await expect
      .poll(
        async () =>
          await after.evaluate((canvas: HTMLCanvasElement) => {
            const context = canvas.getContext("2d");
            if (!context) {
              throw new Error("Canvas unavailable");
            }
            return [
              ...context.getImageData(0, 0, canvas.width, canvas.height).data,
            ];
          })
      )
      .toEqual(expectedPreviewPixels);
    // Leaving asks before it drops the preview.
    await activeTool(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    const leave = page.getByRole("alertdialog", {
      name: "Leave without applying?",
    });
    await expect(leave).toContainText("Your Palette remap settings changed");
    await expect(
      leave.getByRole("button", { name: "Apply and leave" })
    ).toBeEnabled();
    await leave.getByRole("button", { name: "Keep editing" }).click();
    await expect(after).toBeVisible();
    expect(readdirSync(resolve(folder, "assets"))).toEqual([sourceId]);
    await inspector(page)
      .getByRole("button", { name: "Apply remap", exact: true })
      .click();
    await expect(
      activeTool(page).getByText(
        `Remap · ${examples.result.palette.name} · saved`
      )
    ).toBeVisible();
    const resultId = readdirSync(resolve(folder, "assets")).find(
      (id) => id !== sourceId
    );
    if (resultId === undefined) {
      throw new Error("Remap result directory is missing");
    }
    // Later tools continue from the saved remap Candidate.
    await expect(editor(page)).toHaveAttribute("data-result-id", resultId);
    const result = readFileSync(
      resolve(folder, "assets", resultId, "result.png")
    );
    const rgba = await page.evaluate(
      async (bytes) => {
        const bitmap = await createImageBitmap(
          new Blob([new Uint8Array(bytes)], { type: "image/png" })
        );
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Canvas unavailable");
        }
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        return [
          ...context.getImageData(0, 0, canvas.width, canvas.height).data,
        ];
      },
      [...result]
    );
    expect(rgba).toEqual(expectedPreviewPixels);
    expect(result).not.toEqual(original);
    expect(readFileSync(source)).toEqual(original);
    expect(readFileSync(fixture)).toEqual(original);
    expect(
      readFileSync(
        resolve(folder, "assets", sourceId, "source.generation.json")
      )
    ).toEqual(sourceRecord);
    const resultRecord = readFileSync(
      resolve(folder, "assets", resultId, "result.generation.json"),
      "utf-8"
    );
    expect(JSON.parse(resultRecord)).toMatchObject({
      resultId,
      lineage: [sourceId],
      assetId: null,
      revisionId: null,
      local: { operation: "paletteRemap", algorithmVersion: "1" },
    });
    expect(existsSync(marker)).toBeFalsy();
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await expect(page.getByTitle(/2 saved results recovered/u)).toBeVisible();
    await page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("button", { name: "Open in Editor" })
      .click();
    await tool(page, "Palette");
    await expect(
      inspector(page).getByRole("combobox", { name: "Palette" })
    ).toBeVisible();
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
  } finally {
    await closeApp(app);
  }
});
