import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { test, expect, _electron as electron } from "@playwright/test";
import type { ElectronApplication, Locator, Page } from "@playwright/test";

import { offlineCodexEnvironment } from "./offline-codex-environment";

async function choosePath(app: ElectronApplication, path: string) {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () =>
      await Promise.resolve({ canceled: false, filePaths: [filePath] });
    dialog.showSaveDialog = async () =>
      await Promise.resolve({ canceled: false, filePath });
  }, path);
}

async function expectEmptyJournal(page: Page) {
  await page.getByRole("tab", { name: "Jobs", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your next asset starts here" })
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Generation jobs" })
      .getByRole("button", { name: "All 0", exact: true })
  ).toBeVisible();
  await expect(
    page.getByText("Generation job journal unavailable.")
  ).toBeHidden();
  await page.getByRole("tab", { name: "Library", exact: true }).click();
}

async function editSavedCandidate(page: Page, result: Locator) {
  const path = await result.getByText(/^Result: assets\//u).textContent();
  const id = /^Result: assets\/(?<id>[\da-f]{8})[\da-f-]+\/result\.png$/u.exec(
    path ?? ""
  )?.groups?.id;
  if (id === undefined) {
    throw new Error(`Missing saved Candidate identity in ${path}`);
  }
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await page.getByRole("button", { name: /^Candidates \d+$/u }).click();
  await page
    .getByRole("button", { name: `Local Candidate ${id}`, exact: true })
    .click();
  await page.getByRole("button", { name: "Edit locally" }).click();
}

async function centerPixel(canvas: Locator) {
  return await canvas.evaluate((element: HTMLCanvasElement) => [
    ...(element
      .getContext("2d")
      ?.getImageData(
        Math.floor(element.width / 2),
        Math.floor(element.height / 2),
        1,
        1
      ).data ?? []),
  ]);
}

async function exportedPixels(revision: Locator) {
  await revision.getByRole("button", { name: "Open written PNG" }).click();
  const viewer = revision.getByRole("group", {
    name: "Export file",
    exact: true,
  });
  await expect(viewer.getByText("Actual Size 64 × 64 px")).toBeVisible();
  const canvas = viewer.getByRole("img", { name: "Export file preview" });
  await expect(canvas).toHaveAttribute("width", "64");
  await expect(canvas).toHaveAttribute("height", "64");
  return await canvas.evaluate((element: HTMLCanvasElement) => [
    ...(element.getContext("2d")?.getImageData(0, 0, 64, 64).data ?? []),
  ]);
}

test("opens an existing Project offline and delivers a locally edited PNG across reopen", async () => {
  test.setTimeout(60_000);

  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary unavailable");
  }
  const folder = test.info().outputPath("project");
  cpSync(
    resolve(
      import.meta.dirname,
      "../../../crates/core/tests/fixtures/populated-project"
    ),
    folder,
    { recursive: true }
  );
  const external = test.info().outputPath("external.png");
  const output = test.info().outputPath("delivered.png");
  const bin = test.info().outputPath("bin");
  const marker = test.info().outputPath("provider-called");
  const env = { ...offlineCodexEnvironment(bin), PROVIDER_MARKER: marker };
  writeFileSync(
    resolve(bin, "codex"),
    '#!/bin/sh\ntouch "$PROVIDER_MARKER"\nexit 1\n',
    { mode: 0o755 }
  );
  const args = [`--user-data-dir=${test.info().outputPath("user-data")}`];
  const app = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          args,
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
        }
      : { env, args: [desktop, ...args], executablePath: electronPath }
  );
  try {
    const page = await app.firstWindow();
    await page.context().setOffline(true);
    const source = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 128;
      canvas.height = 128;
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Could not create the input PNG");
      }
      context.fillStyle = "#00ff00";
      context.fillRect(0, 0, 128, 128);
      context.fillStyle = "#800000";
      context.fillRect(32, 32, 64, 64);
      return canvas.toDataURL("image/png");
    });
    const sourceBytes = Buffer.from(
      source.slice("data:image/png;base64,".length),
      "base64"
    );
    writeFileSync(external, sourceBytes);
    const open = async () => {
      await choosePath(app, folder);
      await page.getByRole("button", { name: "Open Project" }).press("Enter");
      await expect(
        page.getByRole("button", { name: "Import PNG" })
      ).toBeVisible();
    };
    await open();
    await page
      .getByRole("button", { name: "Candidates 2", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "AI Candidate 33333333" })
    ).toBeVisible();
    await expectEmptyJournal(page);

    await choosePath(app, external);
    await page.getByRole("button", { name: "Import PNG" }).press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(
      page.getByRole("img", { name: "Imported source preview" })
    ).toBeVisible();
    rmSync(external);
    await page
      .getByRole("tab", { name: "Background & alpha", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Background color (hex)" })
      .fill("#00ff00");
    await page.getByRole("button", { name: "Apply Chroma-key" }).click();
    const chroma = page.getByRole("figure", {
      name: "Background result · Candidate",
      exact: true,
    });
    await expect(chroma.getByText(/Transparency present/u)).toBeVisible();
    await chroma
      .getByRole("spinbutton", { name: "Alpha threshold (0–255)" })
      .fill("64");
    await chroma.getByRole("button", { name: "Apply alpha threshold" }).click();
    const threshold = page.getByRole("figure", {
      name: "Alpha threshold 64 · Candidate",
      exact: true,
    });
    await expect(
      threshold.getByRole("img", { name: "Background result preview" })
    ).toBeVisible();
    await threshold.getByRole("button", { name: "Correct pixel grid" }).click();
    const grid = threshold.getByRole("region", {
      name: "Pixel grid",
      exact: true,
    });
    await grid.getByLabel("Target width").fill("32");
    await grid.getByLabel("Target height").fill("32");
    await grid.getByRole("button", { name: "Apply grid correction" }).click();
    await grid.getByRole("button", { name: "Apply integer scale" }).click();
    const scaled = grid
      .locator("figure")
      .filter({
        has: page.getByText("Scaled result 64 × 64 px", { exact: true }),
      })
      .last();
    await expect(scaled.getByText("Verified 2 × 2 RGBA blocks")).toBeVisible();
    await editSavedCandidate(page, scaled);

    await page
      .getByRole("tab", { name: "Palette & color", exact: true })
      .click();
    const color = page.getByRole("region", {
      name: "Color variant",
      exact: true,
    });
    await color.getByLabel("Source color 1").fill("#800000");
    await color.getByLabel("Target color 1").fill("#000080");
    await color.getByRole("button", { name: "Apply color variant" }).click();
    const variant = color.locator("figure").filter({
      has: page.getByText("Color Variant · Pending approval", {
        exact: true,
      }),
    });
    await expect(
      variant.getByRole("img", { name: "Saved color variant preview" })
    ).toBeVisible();
    await editSavedCandidate(page, variant);

    await page.getByRole("tab", { name: "Cleanup", exact: true }).click();
    const cleanup = page.getByRole("region", {
      name: /^Manual cleanup — /u,
    });
    await cleanup
      .getByRole("button", { name: "Manual cleanup", exact: true })
      .click();
    const canvas = cleanup.getByRole("img", { name: "Cleanup draft canvas" });
    await cleanup.getByRole("button", { name: "1:1", exact: true }).click();
    await expect
      .poll(async () => await centerPixel(canvas))
      .toEqual([0, 0, 128, 255]);
    await cleanup
      .getByRole("spinbutton", { name: "Eraser size (px)" })
      .fill("2");
    await cleanup.getByRole("button", { name: "Eraser (2 px)" }).click();
    await canvas.scrollIntoViewIfNeeded();
    const bounds = await canvas.boundingBox();
    if (!bounds) {
      throw new Error("Cleanup canvas unavailable");
    }
    const erase = async () => {
      await page.mouse.click(
        bounds.x + (33.5 * bounds.width) / 64,
        bounds.y + (33.5 * bounds.height) / 64
      );
      await expect(
        cleanup.getByText("1 stroke", { exact: true })
      ).toBeVisible();
      await expect
        .poll(async () => await centerPixel(canvas))
        .toEqual([0, 0, 0, 0]);
    };
    await erase();
    await cleanup.getByRole("button", { name: "Undo stroke" }).click();
    await expect(cleanup.getByText("0 strokes", { exact: true })).toBeVisible();
    await expect
      .poll(async () => await centerPixel(canvas))
      .toEqual([0, 0, 128, 255]);
    await erase();
    await cleanup.getByRole("button", { name: "Apply cleanup" }).click();
    await cleanup.getByRole("button", { name: "Review approval" }).click();
    const dialog = page.getByRole("dialog", { name: "Approve new Asset" });
    await dialog.getByRole("button", { name: "Approve new Asset" }).click();
    await expect(dialog.getByText("Approved", { exact: true })).toBeVisible();
    const asset = await dialog.getByText(/^Asset /u).textContent();
    const name = asset?.match(/^Asset [\da-f]{8}/u)?.[0];
    if (name === undefined) {
      throw new Error("Missing approved Asset identity");
    }
    await dialog
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click();
    await expect(dialog).toBeHidden();

    const revision = page.getByRole("article", { name: /^Revision /u });
    const selectRevision = async () => {
      await page.getByRole("button", { name: /^All assets \d+$/u }).click();
      await page.getByRole("button", { name, exact: true }).click();
      await expect(
        revision.getByRole("img", { name: "Approved Revision preview" })
      ).toBeVisible();
    };
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await selectRevision();
    await choosePath(app, output);
    await revision.getByRole("button", { name: "Export PNG" }).click();
    await expect(revision.getByText("PNG validated at export")).toBeVisible();
    const delivered = readFileSync(output);
    const expected = Array.from({ length: 64 * 64 }, (_, index) => {
      const x = index % 64;
      const y = Math.floor(index / 64);
      const inSprite = x >= 16 && x < 48 && y >= 16 && y < 48;
      const erased = x >= 32 && x < 34 && y >= 32 && y < 34;
      return inSprite && !erased ? [0, 0, 128, 255] : [0, 0, 0, 0];
    }).flat();
    expect(await exportedPixels(revision)).toEqual(expected);
    await expectEmptyJournal(page);
    await page.getByRole("button", { name: "Project switcher" }).click();
    await page.getByRole("menuitem", { name: "Close Project" }).click();
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await open();
    await selectRevision();
    await expect(revision.getByText("PNG validated at export")).toBeVisible();
    expect(await exportedPixels(revision)).toEqual(expected);
    expect(readFileSync(output)).toEqual(delivered);
    await page.getByRole("tab", { name: "Record", exact: true }).click();
    const record = page.getByRole("article", {
      name: "Generation Record",
      exact: true,
    });
    await record
      .getByRole("button", { name: "Preview original Source" })
      .click();
    const sourcePreview = record.getByRole("img", {
      name: "Original Source preview",
    });
    await expect(sourcePreview).toBeVisible();
    await expect
      .poll(
        async () =>
          await sourcePreview.evaluate((image: HTMLImageElement) => [
            image.naturalWidth,
            image.naturalHeight,
          ])
      )
      .toEqual([128, 128]);
    await record.getByText("File details", { exact: true }).click();
    await expect(
      record.getByText(createHash("sha256").update(sourceBytes).digest("hex"), {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      record.getByRole("definition").filter({ hasText: /^Alpha threshold$/u })
    ).toBeVisible();
    await expectEmptyJournal(page);
    expect(existsSync(marker)).toBe(false);
  } finally {
    await app.close();
  }
});
