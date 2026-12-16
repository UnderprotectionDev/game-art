import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { test, expect, _electron as electron } from "@playwright/test";
import type { ElectronApplication, Locator, Page } from "@playwright/test";

import { createPalette, onlyPaletteId } from "./art-direction-helpers";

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
      dialog.showMessageBox = async () => {
        process.env.GAC_TEST_CONFIRMED = "1";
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
  await activate(article.getByRole("button", { name: "Open written PNG" }));
  const viewer = article.getByRole("group", {
    name: "Export file",
    exact: true,
  });
  await expect(
    viewer.getByText(`Actual Size ${size} × ${size} px`)
  ).toBeVisible();
  await expect(viewer.getByRole("button", { name: "1:1" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(article.getByText("Source Size: 128 × 128 px")).toBeVisible();
  await expect(
    article.getByText(`Revision Target Size: ${size} × ${size} px`)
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
    writeFileSync(resolve(bin, "codex"), "#!/bin/sh\nexit 1\n", {
      mode: 0o755,
    });
    const env = Object.fromEntries(
      Object.entries(process.env).flatMap(([key, value]) =>
        key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
          ? [[key, value]]
          : []
      )
    );
    env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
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
      await page.getByRole("spinbutton", { name: "Target width" }).fill("32");
      await page.getByRole("spinbutton", { name: "Target height" }).fill("32");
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
        name: /^Approve C-/u,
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
      await expect(lineage).toContainText("grid 32×32 · saved");
      const asset32 = await approve(page, approveCurrent, "Knight 32");
      await activate(tools.getByRole("button", { name: "Scale", exact: true }));
      await activate(panel.getByRole("button", { name: "Apply 2×" }));
      await expect(lineage).toContainText("2× scale · saved");
      const scaledId = await workspace.getAttribute("data-result-id");
      if (scaledId === null) {
        throw new Error("Missing scaled Candidate identity");
      }
      await activate(
        workspace
          .getByRole("navigation", { name: "Editor location" })
          .getByRole("button", { name: "Library" })
      );
      await activate(
        page.getByRole("button", {
          name: `Local Candidate ${scaledId.slice(0, 8)}`,
        })
      );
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
      const receipts = detail
        .getByRole("complementary", { name: "Result inspector" })
        .getByRole("region", { name: "PNG export" });
      const openReceipts = async (name: string) => {
        await page.getByRole("button", { name }).dblclick();
        await detail.getByText("Export receipts", { exact: true }).click();
        await expect(receipts).toBeVisible();
      };
      const backToLibrary = async () => {
        await activate(
          detail
            .getByRole("navigation", { name: "Breadcrumb" })
            .getByRole("button", { name: "Library", exact: true })
        );
      };
      const output32 = resolve(root, "knight-32.png");
      const output64 = resolve(root, "knight-64.png");
      expect(existsSync(output32)).toBe(false);
      expect(existsSync(output64)).toBe(false);

      await activate(page.getByRole("button", { name: asset32 }));
      const exportPng = article.getByRole("button", {
        name: /^Export PNG · R\d+…$/u,
      });
      writeFileSync(output32, "existing delivery");
      await chooseOutput(app, output32, 0);
      await cancelReplacement(app, exportPng);
      expect(readFileSync(output32, "utf-8")).toBe("existing delivery");
      await expect(article.getByText("PNG exported")).toHaveCount(0);
      await chooseOutput(app, output32, 1);
      await activate(exportPng);
      await expect(article.getByText("PNG exported")).toBeVisible();
      await openReceipts(asset32);
      await expect(receipts.getByText("32 × 32 px decoded")).toBeVisible();
      await expect(
        receipts.getByText("Saved Palette Lock verified")
      ).toBeVisible();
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
      await backToLibrary();

      await activate(page.getByRole("button", { name: asset64 }));
      await chooseOutput(app, output64, 1);
      await activate(exportPng);
      await expect(article.getByText("PNG exported")).toBeVisible();
      await openReceipts(asset64);
      await expect(receipts.getByText("64 × 64 px decoded")).toBeVisible();
      await expect(
        receipts.getByText("2 × 2 RGBA blocks verified")
      ).toBeVisible();
      await expect(receipts.getByText("Transparency verified")).toBeVisible();
      await expect(
        receipts.getByText("Saved Palette Lock verified")
      ).toBeVisible();
      const sixtyFour = await readExport(receipts, 64);
      const repeated = Array.from({ length: 64 * 64 }, (_, index) => {
        const offset =
          (Math.floor(index / 128) * 32 + Math.floor((index % 64) / 2)) * 4;
        return thirtyTwo.slice(offset, offset + 4);
      }).flat();
      expect(sixtyFour).toEqual(repeated);
      expect(readFileSync(output32)).toEqual(previous);
      expect(readFileSync(source)).toEqual(readFileSync(sword));
      await backToLibrary();
      await openReceipts(asset32);
      const firstExport = receipts.getByRole("region", { name: /^Export /u });
      const firstLabel = await firstExport.getAttribute("aria-label");
      const firstSource = await firstExport
        .getByText(/^Source Revision /u)
        .textContent();
      if (firstLabel === null || firstSource === null) {
        throw new Error("Missing first export receipt identity");
      }
      await activate(
        detail.getByRole("button", { name: "Edit locally", exact: true })
      );
      // The Revision opens read-only; local editing starts a new Candidate.
      await activate(
        workspace.getByRole("button", { name: "Edit locally", exact: true })
      );
      await activate(tools.getByRole("button", { name: "Grid", exact: true }));
      await activate(
        panel
          .getByRole("group", { name: "Target size" })
          .getByRole("button", { name: "64", exact: true })
      );
      await activate(panel.getByRole("button", { name: "Apply grid" }));
      await expect(lineage).toContainText("grid 64×64 · saved");
      await activate(approveCurrent);
      const correction = page.getByRole("dialog", {
        name: "Approve new Revision",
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
      await activate(
        workspace
          .getByRole("navigation", { name: "Editor location" })
          .getByRole("button", { name: "Library" })
      );
      // Leaving the editor returns to the edited R1, which is kept as a
      // previous Revision of the Asset's new active R2.
      await expect(detail.getByText("2 Revisions · R2 active")).toBeVisible();
      await activate(detail.getByRole("button", { name: /^R2 · active/u }));
      await detail.getByText("Export receipts", { exact: true }).click();
      expect(readFileSync(output32)).toEqual(previous);
      await expect(
        receipts.getByText(/^Selected Revision .* · 64 × 64 px$/u)
      ).toBeVisible();
      await expect(
        receipts.getByText(firstSource, { exact: true })
      ).toBeVisible();
      await expect(receipts.getByText("32 × 32 px decoded")).toBeVisible();

      const reExport = receipts.getByRole("button", {
        name: "Re-export to this path",
      });
      await chooseOutput(app, output32, 0);
      await cancelReplacement(app, reExport);
      expect(readFileSync(output32)).toEqual(previous);
      await expect(receipts.getByText(/^Earlier exports/u)).toHaveCount(0);

      await chooseOutput(app, output32, 1);
      await activate(reExport);
      await expect(receipts.getByText("64 × 64 px decoded")).toBeVisible();
      const replacement = readFileSync(output32);
      expect(replacement).not.toEqual(previous);
      const latest = receipts.getByRole("region", { name: /^Export /u });
      const latestLabel = await latest.getAttribute("aria-label");
      if (latestLabel === null || latestLabel === firstLabel) {
        throw new Error("Missing replacement export identity");
      }
      await readExport(receipts, 64);
      await backToLibrary();
      await expect(
        page.getByRole("button", { name: /^Previous revisions 1/u })
      ).toBeVisible();
      await activate(page.getByRole("button", { name: asset32 }));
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
        receipts.getByRole("region", { name: latestLabel })
      ).toBeVisible();
      await receipts.getByText("Earlier exports (1)", { exact: true }).click();
      const historical = receipts.getByRole("region", {
        name: firstLabel,
        exact: true,
      });
      await expect(
        historical.getByText(firstSource, { exact: true })
      ).toBeVisible();
      await expect(
        historical.getByText(`Replaced by ${latestLabel} at this path.`)
      ).toBeVisible();
      await expect(historical.getByText("32 × 32 px decoded")).toBeVisible();
      await activate(
        historical.getByRole("button", { name: "Open written PNG" })
      );
      await expect(
        historical.getByText("The file has changed since export.")
      ).toBeVisible();
      await expect(
        historical.getByText("Actual Size 64 × 64 px")
      ).toBeVisible();
      await expect(
        historical.getByText("Revision Target Size: Unknown")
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
      await app.close();
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
