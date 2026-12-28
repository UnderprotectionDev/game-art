import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, _electron as electron } from "@playwright/test";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import type { BaseWindow, MessageBoxOptions } from "electron";
import { PNG } from "pngjs";
import { z } from "zod";

import { captureApproval } from "./approval-evidence";
import { createPalette, onlyPaletteId } from "./art-direction-helpers";
import { closeApp, test } from "./close-app";
import { offlineCodexEnvironment } from "./offline-codex-environment";

const sword = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/target-review/sword-tip-kept.png"
);

async function activate(button: Locator) {
  await expect(button).toBeEnabled();
  await button.focus();
  await expect(button).toBeFocused();
  await button.press("Enter");
}

async function pickInput(app: ElectronApplication, path: string) {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () =>
      await Promise.resolve({ canceled: false, filePaths: [filePath] });
  }, path);
}

async function chooseOutput(
  app: ElectronApplication,
  path: string,
  response: number
) {
  await app.evaluate(
    ({ dialog }, { filePath, confirmation }) => {
      dialog.showSaveDialog = async () =>
        await Promise.resolve({ canceled: false, filePath });
      process.env.GAC_TEST_CONFIRMED = "0";
      process.env.GAC_TEST_REPLACE_DETAIL = "";
      dialog.showMessageBox = async (
        windowOrOptions: BaseWindow | MessageBoxOptions,
        options?: MessageBoxOptions
      ) => {
        const settings = options ?? windowOrOptions;
        process.env.GAC_TEST_CONFIRMED = "1";
        process.env.GAC_TEST_REPLACE_DETAIL =
          "detail" in settings ? (settings.detail ?? "") : "";
        return await Promise.resolve({
          response: confirmation,
          checkboxChecked: false,
        });
      };
    },
    { filePath: path, confirmation: response }
  );
}

// The button stays enabled until the click is handled, so wait for the dialog
// before the next step replaces its answer.
async function cancelReplacement(app: ElectronApplication, button: Locator) {
  await activate(button);
  await expect
    .poll(async () => await app.evaluate(() => process.env.GAC_TEST_CONFIRMED))
    .toBe("1");
  await expect(button).toBeEnabled();
}

async function approve(page: Page, review: Locator, name: string) {
  await activate(review);
  const dialog = page.getByRole("dialog", { name: "Approve new Asset" });
  await dialog.getByLabel("Asset name").fill(name);
  await activate(dialog.getByRole("button", { name: "Approve new Asset" }));
  await expect(dialog.getByText("Approved", { exact: true })).toBeVisible();
  await activate(
    dialog.getByRole("button", { name: "Close", exact: true }).last()
  );
  return name;
}

async function readExport(article: Locator, size: number) {
  await activate(article.getByRole("button", { name: "Open PNG at 1:1" }));
  const viewer = article.getByRole("region", {
    name: "Export file",
    exact: true,
  });
  await expect(
    article.getByText(
      new RegExp(`decoded now · actual ${size} × ${size} px`, "u")
    )
  ).toBeVisible();
  await expect(viewer.getByRole("button", { name: "1:1" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(
    article.locator(".export-facts").getByText("128 × 128 px", { exact: true })
  ).toBeVisible();
  const canvas = viewer.getByRole("img", { name: "Export file preview" });
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("width", String(size));
  await expect(canvas).toHaveAttribute("height", String(size));
  const result = await canvas.evaluate((element: HTMLCanvasElement) => {
    const ctx = element.getContext("2d");
    return {
      width: element.getBoundingClientRect().width * devicePixelRatio,
      height: element.getBoundingClientRect().height * devicePixelRatio,
      rgba: [
        ...(ctx?.getImageData(0, 0, element.width, element.height).data ?? []),
      ],
    };
  });
  expect(result.width).toBeCloseTo(size, 0);
  expect(result.height).toBeCloseTo(size, 0);
  expect(result.rgba).toHaveLength(size * size * 4);
  return result.rgba;
}

test("offline delivery validates PNGs and keeps each export bound to its source Revision", async () => {
  test.setTimeout(90_000);

  const root = mkdtempSync(resolve(tmpdir(), "gac-png-export-"));
  try {
    const desktop = resolve(import.meta.dirname, "..");
    const electronPath: unknown = createRequire(import.meta.url)("electron");
    if (typeof electronPath !== "string") {
      throw new TypeError("Electron binary path is unavailable");
    }
    const folder = resolve(root, "project");
    const source = resolve(root, "knight-source.png");
    const bin = resolve(root, "bin");
    mkdirSync(folder);
    mkdirSync(bin);
    writeFileSync(source, readFileSync(sword));
    const env = offlineCodexEnvironment(bin);
    const userDataArg = `--user-data-dir=${resolve(root, "user-data")}`;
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
        : { env, args: [desktop, userDataArg], executablePath: electronPath }
    );
    try {
      const page = await app.firstWindow();
      await page.context().setOffline(true);
      await pickInput(app, folder);
      await page
        .getByRole("button", { name: "Create project", exact: true })
        .click();
      await page.getByRole("textbox", { name: "Project name" }).fill("Knight");
      await activate(page.getByRole("button", { name: "Choose folder" }));
      await activate(page.getByRole("button", { name: "Create Project" }));
      await page
        .getByRole("tab", { name: "Art Direction", exact: true })
        .click();
      await createPalette(page, "Knight palette", ["#132B5B", "#FFD447"]);
      await page.getByRole("tab", { name: "Library", exact: true }).click();
      await pickInput(app, source);
      await activate(page.getByRole("button", { name: "Import PNG" }).first());
      await page.getByRole("button", { name: "Custom" }).press("Enter");
      await page.getByRole("spinbutton", { name: "Sprite width" }).fill("32");
      await page.getByRole("spinbutton", { name: "Sprite height" }).fill("32");
      await activate(page.getByRole("button", { name: "Import and edit" }));
      const workspace = page.getByRole("region", { name: "Image editor" });
      const tools = workspace.getByRole("toolbar", { name: "Editor tools" });
      const panel = page.locator(
        ".editor-tool-mount:not([hidden]) .editor-inspector"
      );
      const lineage = workspace
        .locator(".editor-tool-mount:not([hidden])")
        .getByLabel("Lineage");
      const approveCurrent = workspace.getByRole("button", {
        name: /^Keep C-/u,
      });
      await expect(workspace).toBeVisible();
      // The selected 32 × 32 Target Size opens the grid tool first.
      await expect(
        tools.getByRole("button", { name: "Grid", exact: true })
      ).toHaveAttribute("aria-pressed", "true");
      await expect(
        panel
          .getByRole("group", { name: "Target size" })
          .getByRole("button", { name: "32", exact: true })
      ).toHaveAttribute("aria-pressed", "true");
      // The grid preparation saves the Palette Lock in the same step.
      await panel
        .getByLabel("Grid palette")
        .selectOption(onlyPaletteId(folder));
      await activate(panel.getByRole("button", { name: "Apply grid" }));
      await expect(lineage).toContainText(/Grid 32×32 (?:· .*)?· saved/u);
      const gridId = z
        .uuid()
        .parse(await workspace.getAttribute("data-result-id"));
      const asset32 = await approve(page, approveCurrent, "Knight 32");
      await expect(
        workspace.getByRole("button", { name: "Approved", exact: true })
      ).toBeFocused();
      await activate(tools.getByRole("button", { name: "Scale", exact: true }));
      await activate(panel.getByRole("button", { name: "Apply 2×" }));
      await expect(lineage).toContainText("Scale 2× · saved");
      const scaledId = await workspace.getAttribute("data-result-id");
      if (scaledId === null) {
        throw new Error("Missing scaled Candidate identity");
      }
      await activate(
        workspace
          .getByRole("navigation", { name: "Editor location" })
          .getByRole("button", { name: "Library" })
      );
      await activate(page.getByRole("button", { name: /^Candidates/u }));
      await page
        .getByRole("button", {
          name: / · 64×64 scaled/u,
        })
        .press("Space");
      const asset64 = await approve(
        page,
        page
          .getByRole("complementary", { name: "Selected result" })
          .getByRole("button", { name: "Review candidate" }),
        "Knight 64"
      );
      await page.getByRole("button", { name: /^All assets/u }).click();

      const article = page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("article", { name: /^Revision /u });
      // Export receipts and their validation live in the Asset detail.
      const detail = page.getByRole("region", {
        name: "Asset detail",
        exact: true,
      });
      const receipts = page.getByRole("region", { name: "PNG export" });
      const openReceipts = async (name: string) => {
        await page.getByRole("button", { name }).dblclick();
        await detail
          .getByRole("button", { name: "Export receipts", exact: true })
          .click();
        await expect(receipts).toBeVisible();
      };
      const closeExport = async () => {
        await activate(
          receipts.getByRole("button", { name: "Library", exact: true })
        );
      };
      const backToLibrary = async () => {
        await closeExport();
        await activate(
          detail
            .getByRole("navigation", { name: "Breadcrumb" })
            .getByRole("button", { name: "Library", exact: true })
        );
      };
      const output32 = resolve(root, "knight-32.png");
      const output64 = resolve(root, "knight-64.png");
      const invalidOutput = resolve(root, "bad-target.png");
      expect(existsSync(output32)).toBe(false);
      expect(existsSync(output64)).toBe(false);

      await page.getByRole("button", { name: asset32 }).press("Space");
      const openExport = async () => {
        await activate(article.getByRole("button", { name: "Review export" }));
        await expect(receipts).toBeVisible();
      };
      const exportPng = receipts.getByRole("button", {
        name: "Export PNG",
        exact: true,
      });
      await openExport();
      await expect(exportPng).toBeEnabled();
      const gridRecipe = resolve(
        folder,
        "assets",
        gridId,
        "result.generation.json"
      );
      const savedGrid = readFileSync(gridRecipe, "utf-8");
      const paletteColor = /#132b5b/iu;
      expect(savedGrid).toMatch(paletteColor);
      writeFileSync(gridRecipe, savedGrid.replace(paletteColor, "#FF0000"));
      try {
        await chooseOutput(app, invalidOutput, 1);
        await activate(exportPng);
        await expect(
          receipts.getByText("PNG validation failed", { exact: true })
        ).toBeVisible();
        await expect(
          receipts.getByRole("button", { name: "Copy diagnostic" })
        ).toBeEnabled();
        expect(existsSync(invalidOutput)).toBe(false);
        await captureApproval(page, "10.5-export-error");
      } finally {
        writeFileSync(gridRecipe, savedGrid);
      }
      await closeExport();
      await openExport();
      writeFileSync(output32, "existing delivery");
      if (process.platform === "darwin") {
        // The native save panel already confirmed the replacement, so the
        // app must not ask again even if its own box would cancel.
        await chooseOutput(app, output32, 0);
      } else {
        await chooseOutput(app, output32, 0);
        await cancelReplacement(app, exportPng);
        expect(readFileSync(output32, "utf-8")).toBe("existing delivery");
        await expect(
          receipts.getByRole("heading", { name: "Decoded from disk" })
        ).toHaveCount(0);
        await chooseOutput(app, output32, 1);
      }
      await activate(exportPng);
      await expect(
        receipts.getByRole("heading", { name: "Decoded from disk" })
      ).toBeVisible();
      if (process.platform === "darwin") {
        expect(await app.evaluate(() => process.env.GAC_TEST_CONFIRMED)).toBe(
          "0"
        );
      }
      await expect(receipts.getByText("32 × 32 px · decoded")).toBeVisible();
      await expect(receipts.getByText(/colors · 0 px outside/u)).toBeVisible();
      const thirtyTwo = await readExport(receipts, 32);
      const previous = readFileSync(output32);
      expect(thirtyTwo[3]).toBe(0);
      const visibleColors = new Set<string>();
      for (let index = 0; index < thirtyTwo.length; index += 4) {
        if (thirtyTwo[index + 3] !== 0) {
          visibleColors.add(thirtyTwo.slice(index, index + 3).join(","));
        }
      }
      expect(visibleColors).toEqual(new Set(["19,43,91", "255,212,71"]));
      await closeExport();

      await page.getByRole("button", { name: asset64 }).press("Space");
      await openExport();
      await chooseOutput(app, output64, 1);
      await activate(exportPng);
      await expect(
        receipts.getByRole("heading", { name: "Decoded from disk" })
      ).toBeVisible();
      await expect(receipts.getByText("64 × 64 px · decoded")).toBeVisible();
      await expect(
        receipts.getByText("1,024 of 1,024 2×2 blocks uniform")
      ).toBeVisible();
      await expect(receipts.getByText(/colors · 0 px outside/u)).toBeVisible();
      const sixtyFour = await readExport(receipts, 64);
      const repeated = Array.from({ length: 64 * 64 }, (_, index) => {
        const offset =
          (Math.floor(index / 128) * 32 + Math.floor((index % 64) / 2)) * 4;
        return thirtyTwo.slice(offset, offset + 4);
      }).flat();
      expect(sixtyFour).toEqual(repeated);
      const small = PNG.sync.read(previous);
      const large = PNG.sync.read(readFileSync(output64));
      expect([small.width, small.height, large.width, large.height]).toEqual([
        32, 32, 64, 64,
      ]);
      const scaled = Buffer.alloc(64 * 64 * 4);
      for (let i = 0; i < 64 * 64; i += 1) {
        const sourceIndex = Math.floor(i / 128) * 32 + Math.floor((i % 64) / 2);
        scaled.writeUInt32BE(small.data.readUInt32BE(sourceIndex * 4), i * 4);
      }
      expect(large.data).toEqual(scaled);
      expect(readFileSync(output32)).toEqual(previous);
      expect(readFileSync(source)).toEqual(readFileSync(sword));
      await closeExport();
      await openReceipts(asset32);
      const firstLabel = await receipts
        .getByRole("button", { name: /^View receipt/u })
        .getByText(/^E-/u)
        .textContent();
      if (firstLabel === null) {
        throw new Error("Missing first export receipt identity");
      }
      await closeExport();
      await activate(
        detail.getByRole("button", { name: "Edit locally", exact: true })
      );
      await activate(tools.getByRole("button", { name: "Grid", exact: true }));
      await activate(
        panel
          .getByRole("group", { name: "Target size" })
          .getByRole("button", { name: "64", exact: true })
      );
      await activate(panel.getByRole("button", { name: "Apply grid" }));
      await expect(lineage).toContainText(/Grid 64×64 (?:· .*)?· saved/u);
      await activate(approveCurrent);
      const correction = page.getByRole("dialog", {
        name: "Approve new Revision",
        includeHidden: true,
      });
      await activate(
        correction.getByRole("button", { name: "Approve new Revision" })
      );
      await expect(
        correction.getByText("Approved", { exact: true })
      ).toBeVisible();
      await activate(
        correction.getByRole("button", { name: "Close", exact: true }).last()
      );
      await expect(correction).toHaveCount(0);
      await activate(
        workspace
          .getByRole("navigation", { name: "Editor location" })
          .getByRole("button", { name: "Library" })
      );
      // Leaving the editor selects the new active R2 in All assets. The edited
      // R1 is kept as a previous Revision.
      await activate(page.getByRole("button", { name: "Open Asset" }));
      await expect(detail.getByText("2 Revisions · R2 active")).toBeVisible();
      await activate(detail.getByRole("button", { name: /^R2 · active/u }));
      await detail
        .getByRole("button", { name: "Export receipts", exact: true })
        .click();
      expect(readFileSync(output32)).toEqual(previous);
      await expect(
        receipts.getByRole("heading", { name: "Previous export" })
      ).toBeVisible();
      await expect(
        receipts
          .getByRole("region", { name: "Compare exports" })
          .getByText("32 × 32 px", { exact: true })
      ).toBeVisible();
      const reExport = receipts.getByRole("button", { name: "Re-export R2…" });
      const destination = realpathSync(output32);
      const changed = Buffer.alloc(previous.length);
      writeFileSync(output32, changed);
      await chooseOutput(app, output32, 0);
      await cancelReplacement(app, reExport);
      expect(
        await app.evaluate(() => process.env.GAC_TEST_REPLACE_DETAIL)
      ).toContain(destination);
      expect(readFileSync(output32)).toEqual(changed);
      writeFileSync(output32, previous);

      // Rust only records stable publication identity on Unix. Without it,
      // the native prompt must precede the in-app replacement review.
      const nativeConfirmation = process.platform === "win32";
      await chooseOutput(app, output32, nativeConfirmation ? 1 : 0);
      await activate(reExport);
      await expect(
        receipts.getByRole("heading", { name: "Replace PNG", exact: true })
      ).toBeVisible();
      await expect(
        receipts.getByText(`Cancel leaves ${basename(destination)}`, {
          exact: false,
        })
      ).toBeVisible();
      expect(await app.evaluate(() => process.env.GAC_TEST_CONFIRMED)).toBe(
        nativeConfirmation ? "1" : "0"
      );
      await activate(receipts.getByRole("button", { name: "Cancel" }));
      expect(readFileSync(output32)).toEqual(previous);
      await activate(reExport);
      await activate(
        receipts.getByRole("button", { name: "Replace knight-32.png" })
      );
      await expect(receipts.getByText("64 × 64 px · decoded")).toBeVisible();
      const replacement = readFileSync(output32);
      expect(replacement).not.toEqual(previous);
      const latestLabel = await receipts
        .getByRole("button", { name: /^View receipt/u })
        .first()
        .getByText(/^E-/u)
        .textContent();
      if (latestLabel === null || latestLabel === firstLabel) {
        throw new Error("Missing replacement export identity");
      }
      await readExport(receipts, 64);
      await backToLibrary();
      await expect(
        page.getByRole("button", { name: /^Previous revisions 1/u })
      ).toBeVisible();
      await page.getByRole("button", { name: asset32 }).press("Space");
      await expect(
        page
          .getByRole("complementary", { name: "Selected result" })
          .getByRole("heading", { name: new RegExp(`^${asset32} · A-`, "u") })
      ).toBeVisible();
      await expect(
        article.getByRole("button", { name: /^R2 · active/u })
      ).toHaveAttribute("aria-pressed", "true");

      await activate(page.getByRole("button", { name: "Project switcher" }));
      await activate(page.getByRole("menuitem", { name: "Close Project" }));
      await expect(
        page.getByRole("heading", { name: "Game Art Craft" })
      ).toBeVisible();
      await pickInput(app, folder);
      await activate(page.getByRole("button", { name: "Open Project" }));
      await page.getByRole("button", { name: /^All assets/u }).click();
      await openReceipts(asset32);
      await expect(
        receipts.getByRole("button", { name: latestLabel })
      ).toBeVisible();
      await activate(
        receipts.getByRole("button", {
          name: firstLabel,
        })
      );
      await expect(
        receipts.getByRole("heading", { name: "Historical receipt" })
      ).toBeVisible();
      await expect(receipts.getByText("32 × 32 px · decoded")).toBeVisible();
      await activate(
        receipts.getByRole("button", { name: "Open current PNG" })
      );
      await expect(
        receipts.getByText(/The file has changed since export/u)
      ).toBeVisible();
      await expect(
        receipts.getByText(/decoded now · actual 64 × 64 px/u)
      ).toBeVisible();
      expect(readFileSync(output32)).toEqual(replacement);

      if (process.env.GAC_BACKGROUND_TEST === "1") {
        expect(
          await app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows().some(
              (window) => window.isVisible() || window.isFocused()
            )
          )
        ).toBe(false);
      }
      const axe = await new AxeBuilder({ page }).setLegacyMode(true).analyze();
      expect(axe.violations).toEqual([]);
    } finally {
      await closeApp(app);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
