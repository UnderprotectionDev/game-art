import {
  cpSync,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { _electron as electron, expect } from "@playwright/test";
import type { ElectronApplication, Page } from "@playwright/test";
import type { BrowserWindow } from "electron";

import { closeApp, test } from "./close-app";

const desktop = resolve(import.meta.dirname, "..");
const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/populated-project"
);

async function choosePath(app: ElectronApplication, path: string) {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () =>
      await Promise.resolve({ canceled: false, filePaths: [filePath] });
  }, path);
}

async function openOffline(app: ElectronApplication, folder: string) {
  const page = await app.firstWindow();
  await page.context().setOffline(true);
  await choosePath(app, folder);
  await page.getByRole("button", { name: "Open Project" }).press("Enter");
  return page;
}

async function approveImport(
  app: ElectronApplication,
  page: Page,
  filename: string
) {
  await choosePath(app, resolve(fixture, "assets/knight", filename));
  const importPng = page
    .getByRole("button", {
      name: "Import PNG",
      exact: true,
    })
    .first();
  await expect(importPng).toBeEnabled();
  await importPng.press("Enter");
  await page.getByRole("button", { name: "HD", exact: true }).click();
  await page.getByRole("button", { name: "Import and edit" }).press("Enter");
  // The imported original is the editor's input; approve it unedited.
  await page
    .getByRole("region", { name: "Image editor" })
    .getByRole("button", { name: /^Keep C-/u })
    .press("Enter");
  const dialog = page.getByRole("dialog", { name: "Approve new Asset" });
  await dialog.getByLabel("Asset name").fill("Asset test");
  await dialog
    .getByRole("button", { name: "Approve new Asset" })
    .press("Enter");
  await expect(dialog.getByText("Approved", { exact: true })).toBeVisible();
  await dialog
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click();
  await expect(dialog).toBeHidden();
  const editor = page.getByRole("region", { name: "Image editor" });
  await editor.getByRole("button", { name: "Library", exact: true }).click();
  await expect(editor).toBeHidden();
}

function approvedTiles(page: Page) {
  return page
    .getByRole("region", { name: /^Approved assets/u })
    .getByRole("button", { name: /^Asset /u });
}

test("searches and filters an Asset by its saved tag after an offline Project move and catalog rebuild", async () => {
  test.setTimeout(60_000);

  const knightTag = "Knight-library-accept";
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const userData = test.info().outputPath("user-data");
  const folder = test.info().outputPath("project");
  const moved = test.info().outputPath("moved");
  const fakeBin = test.info().outputPath("bin");
  const providerMarker = test.info().outputPath("provider-called");
  cpSync(fixture, folder, { recursive: true });
  mkdirSync(fakeBin, { recursive: true });
  writeFileSync(
    resolve(fakeBin, "codex"),
    '#!/bin/sh\ntouch "$PROVIDER_MARKER"\nexit 1\n',
    {
      mode: 0o755,
    }
  );
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${fakeBin}:${env.PATH ?? "/usr/bin:/bin"}`;
  env.PROVIDER_MARKER = providerMarker;
  const args = [`--user-data-dir=${userData}`];
  const launch = async () =>
    await electron.launch(
      process.env.PACKAGED_SMOKE === "1"
        ? {
            env,
            args,
            executablePath: resolve(
              desktop,
              "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
            ),
          }
        : { env, executablePath: electronPath, args: [desktop, ...args] }
    );

  let knightId: string | null = null;
  const first = await launch();
  try {
    const page = await openOffline(first, folder);
    await approveImport(first, page, "candidate.png");
    await approveImport(first, page, "source.png");
    await page.getByRole("button", { name: /^All assets 2$/u }).press("Enter");
    await expect(approvedTiles(page)).toHaveCount(2);
    const shelves = page.getByRole("navigation", { name: "Shelves" });
    // Without saved tags the sidebar offers no tag shelves.
    await expect(shelves).toHaveCount(0);
    const tagShelf = shelves.getByRole("button", {
      name: new RegExp(`^${knightTag} \\d+$`, "u"),
    });
    await page
      .getByRole("button", { name: "List", exact: true })
      .press("Enter");
    const rows = approvedTiles(page);
    await expect(rows).toHaveCount(2);
    knightId = await rows.nth(1).getAttribute("title");
    if (knightId === null) {
      throw new Error("The knight row is missing its result ID");
    }
    const knight = rows.and(page.getByTitle(knightId, { exact: true }));
    await rows.first().press("ArrowDown");
    await expect(knight).toBeFocused();
    await knight.press("Enter");
    const detail = page.getByRole("region", {
      name: "Asset detail",
      exact: true,
    });
    await expect(detail).toBeVisible();
    await detail.getByRole("button", { name: "Edit tags" }).click();
    const editor = page.getByRole("dialog", { name: "Edit Asset tags" });
    const input = editor.getByRole("textbox", { name: "New tag" });
    await input.fill(knightTag);
    await editor.getByRole("button", { name: "Save tags" }).click();
    await expect(editor).toBeHidden();
    await expect(
      detail.getByRole("region", { name: "Asset tags" }).getByText(knightTag)
    ).toBeVisible();
    const returnToLibrary = detail.getByRole("button", {
      name: "Library",
      exact: true,
    });
    await returnToLibrary.focus();
    await expect(returnToLibrary).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(detail).toBeHidden();
    await expect(knight).toBeFocused();

    const search = page.getByRole("textbox", { name: "Filter library" });
    await page.keyboard.press("ControlOrMeta+k");
    await expect(search).toBeFocused();
    await search.fill("kNiGh");
    await expect(approvedTiles(page)).toHaveCount(1);
    await expect(approvedTiles(page)).toHaveAttribute("aria-pressed", "true");
    await expect(approvedTiles(page)).toHaveAttribute("title", knightId ?? "");
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .include('[aria-label="Shelves"]')
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await tagShelf.press("Enter");
    await expect(tagShelf).toHaveAttribute("aria-pressed", "true");
    await search.fill("missing");
    await expect(
      page.getByRole("heading", { name: "No matching Assets" })
    ).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: "Selected result" })
    ).toBeHidden();
    await page.getByRole("button", { name: "Clear filters" }).press("Enter");
    await expect(approvedTiles(page)).toHaveCount(2);

    await tagShelf.press("Enter");
    await expect(approvedTiles(page)).toHaveCount(1);
    await page.getByRole("tab", { name: "Art Direction" }).click();
    const workspaceSearch = page.getByRole("textbox", {
      name: "Search assets",
    });
    await workspaceSearch.fill("kNiGh");
    await workspaceSearch.press("Enter");
    await expect(page.getByRole("tab", { name: "Library" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await expect(search).toHaveValue("kNiGh");
    await expect(tagShelf).toHaveAttribute("aria-pressed", "false");
    await expect(approvedTiles(page)).toHaveCount(1);
    await expect(approvedTiles(page)).toHaveAttribute("title", knightId ?? "");

    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("button", { name: "Open Project" })
    ).toBeEnabled();
  } finally {
    await closeApp(first);
  }

  rmSync(resolve(userData, "catalog"), { recursive: true });
  renameSync(folder, moved);
  const reopened = await launch();
  try {
    const page = await openOffline(reopened, moved);
    await expect(approvedTiles(page)).toHaveCount(2);
    const tagOption = page
      .getByRole("navigation", { name: "Shelves" })
      .getByRole("button", { name: `${knightTag} 1`, exact: true });
    await expect(tagOption).toBeVisible();
    // A long tag stays on one line in its shelf row (truncated, not wrapped).
    expect(
      await tagOption.locator("span").evaluate((name) => {
        const lineHeight = Number(
          getComputedStyle(name).lineHeight.replace("px", "")
        );
        return Math.round(name.scrollHeight / lineHeight);
      })
    ).toBe(1);
    await tagOption.click();
    await expect(approvedTiles(page)).toHaveCount(1);
    await expect(approvedTiles(page)).toHaveAttribute("title", knightId ?? "");
    await expect(approvedTiles(page).locator("img")).toBeVisible();
    expect(existsSync(providerMarker)).toBe(false);
    if (process.env.GAC_BACKGROUND_TEST === "1") {
      const window = await reopened.browserWindow(page);
      expect(
        await window.evaluate((appWindow: BrowserWindow) => ({
          visible: appWindow.isVisible(),
          focused: appWindow.isFocused(),
        }))
      ).toEqual({ visible: false, focused: false });
    }
  } finally {
    await closeApp(reopened);
  }
});
