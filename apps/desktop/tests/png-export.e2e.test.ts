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

async function approve(page: Page, review: Locator) {
  await activate(review);
  const dialog = page.getByRole("dialog", { name: "Approve new Asset" });
  await activate(dialog.getByRole("button", { name: "Approve new Asset" }));
  await expect(dialog.getByText("Approved", { exact: true })).toBeVisible();
  const asset = await dialog.getByText(/^Asset /u).textContent();
  if (asset === null) {
    throw new Error("Missing approved Asset identity");
  }
  await activate(
    dialog.getByRole("button", { name: "Close", exact: true }).last()
  );
  return asset.slice(0, "Asset ".length + 8);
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
      await activate(page.getByRole("button", { name: "Import PNG" }));
      await activate(page.getByRole("button", { name: "Import and edit" }));
      await page.getByRole("tab", { name: "Pixel grid", exact: true }).click();
      await activate(page.getByRole("button", { name: "Correct pixel grid" }));
      const grid = page.getByRole("region", {
        name: "Pixel grid",
        exact: true,
      });
      await grid.getByLabel("Target width").fill("32");
      await grid.getByLabel("Target height").fill("32");
      await grid.getByLabel("Grid palette").selectOption(onlyPaletteId(folder));
      await activate(
        grid.getByRole("button", { name: "Apply grid correction" })
      );
      await activate(grid.getByRole("button", { name: "Apply integer scale" }));
      const scaled = grid
        .locator("figure")
        .filter({
          has: page.getByText("Scaled result 64 × 64 px", { exact: true }),
        })
        .last();
      const gridReview = grid
        .getByRole("button", { name: "Review approval" })
        .first();
      const asset32 = await approve(page, gridReview);
      const asset64 = await approve(
        page,
        scaled.getByRole("button", { name: "Review approval" })
      );
      await page.getByRole("button", { name: "Library", exact: true }).click();
      await page.getByRole("button", { name: /^All assets/u }).click();

      const article = page.getByRole("article", { name: /^Revision /u });
      const output32 = resolve(root, "knight-32.png");
      const output64 = resolve(root, "knight-64.png");
      expect(existsSync(output32)).toBe(false);
      expect(existsSync(output64)).toBe(false);

      await activate(page.getByRole("button", { name: asset32, exact: true }));
      const exportPng = article.getByRole("button", { name: "Export PNG" });
      writeFileSync(output32, "existing delivery");
      await chooseOutput(app, output32, 0);
      await cancelReplacement(app, exportPng);
      expect(readFileSync(output32, "utf-8")).toBe("existing delivery");
      await expect(article.getByText("PNG validated at export")).toHaveCount(0);
      await chooseOutput(app, output32, 1);
      await activate(exportPng);
      await expect(article.getByText("32 × 32 px decoded")).toBeVisible();
      await expect(
        article.getByText("Saved Palette Lock verified")
      ).toBeVisible();
      const thirtyTwo = await readExport(article, 32);
      const previous = readFileSync(output32);
      expect(thirtyTwo[3]).toBe(0);
      const visibleColors = new Set<string>();
      for (let index = 0; index < thirtyTwo.length; index += 4) {
        if (thirtyTwo[index + 3] !== 0) {
          visibleColors.add(thirtyTwo.slice(index, index + 3).join(","));
        }
      }
      expect(visibleColors).toEqual(new Set(["19,43,91", "255,212,71"]));

      await activate(page.getByRole("button", { name: asset64, exact: true }));
      await chooseOutput(app, output64, 1);
      await activate(exportPng);
      await expect(article.getByText("64 × 64 px decoded")).toBeVisible();
      await expect(
        article.getByText("2 × 2 RGBA blocks verified")
      ).toBeVisible();
      await expect(article.getByText("Transparency verified")).toBeVisible();
      await expect(
        article.getByText("Saved Palette Lock verified")
      ).toBeVisible();
      const sixtyFour = await readExport(article, 64);
      const repeated = Array.from({ length: 64 * 64 }, (_, index) => {
        const offset =
          (Math.floor(index / 128) * 32 + Math.floor((index % 64) / 2)) * 4;
        return thirtyTwo.slice(offset, offset + 4);
      }).flat();
      expect(sixtyFour).toEqual(repeated);
      expect(readFileSync(output32)).toEqual(previous);
      expect(readFileSync(source)).toEqual(readFileSync(sword));
      await activate(page.getByRole("button", { name: asset32, exact: true }));
      const firstExport = article.getByRole("region", { name: /^Export /u });
      const firstLabel = await firstExport.getAttribute("aria-label");
      const firstSource = await firstExport
        .getByText(/^Source Revision /u)
        .textContent();
      if (firstLabel === null || firstSource === null) {
        throw new Error("Missing first export receipt identity");
      }
      await activate(article.getByRole("button", { name: "Edit locally" }));
      const editor = article.getByRole("region", {
        name: "Pixel grid",
        exact: true,
      });
      await editor.getByLabel("Target width").fill("64");
      await editor.getByLabel("Target height").fill("64");
      await activate(
        editor.getByRole("button", { name: "Apply grid correction" })
      );
      const corrected = editor
        .locator("figure")
        .filter({ hasText: "Target Size 64 × 64 px" });
      await activate(
        corrected.getByRole("button", { name: "Review approval" })
      );
      const correction = page.getByRole("dialog", {
        name: "Approve new Revision",
      });
      await activate(
        correction.getByRole("button", { name: "Approve new Revision" })
      );
      await expect(
        article.getByText("Previous Revision", { exact: true })
      ).toBeVisible();
      expect(readFileSync(output32)).toEqual(previous);
      await activate(
        article.getByRole("button", { name: "View active Revision" })
      );
      await expect(
        article.getByText(/^Selected Revision .* · 64 × 64 px$/u)
      ).toBeVisible();
      await expect(
        article.getByText(firstSource, { exact: true })
      ).toBeVisible();
      await expect(article.getByText("32 × 32 px decoded")).toBeVisible();

      const reExport = article.getByRole("button", {
        name: "Re-export to this path",
      });
      await chooseOutput(app, output32, 0);
      await cancelReplacement(app, reExport);
      expect(readFileSync(output32)).toEqual(previous);
      await expect(article.getByText(/^Earlier exports/u)).toHaveCount(0);

      await chooseOutput(app, output32, 1);
      await activate(reExport);
      await expect(article.getByText("64 × 64 px decoded")).toBeVisible();
      const replacement = readFileSync(output32);
      expect(replacement).not.toEqual(previous);
      const latest = article.getByRole("region", { name: /^Export /u });
      const latestLabel = await latest.getAttribute("aria-label");
      if (latestLabel === null || latestLabel === firstLabel) {
        throw new Error("Missing replacement export identity");
      }
      await readExport(article, 64);

      await activate(page.getByRole("button", { name: "Project switcher" }));
      await activate(page.getByRole("menuitem", { name: "Close Project" }));
      await expect(
        page.getByRole("heading", { name: "Game Art Craft" })
      ).toBeVisible();
      await pickInput(app, folder);
      await activate(page.getByRole("button", { name: "Open Project" }));
      await page.getByRole("button", { name: /^All assets/u }).click();
      await activate(page.getByRole("button", { name: asset32, exact: true }));
      await expect(
        article.getByRole("region", { name: latestLabel })
      ).toBeVisible();
      await article.getByText("Earlier exports (1)", { exact: true }).click();
      const historical = article.getByRole("region", {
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
