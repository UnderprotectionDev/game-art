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

import { expect, _electron as electron } from "@playwright/test";
import type { ElectronApplication, Locator, Page } from "@playwright/test";
import { PNG } from "pngjs";

import { activate } from "../../../.claude/skills/verify-gameartcraft/harness";
import { closeApp, test } from "./close-app";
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
  await revision.getByRole("button", { name: "Open PNG at 1:1" }).click();
  const viewer = revision.getByRole("region", {
    name: "Export file",
    exact: true,
  });
  await expect(
    revision.getByText(/decoded now · actual 64 × 64 px/u)
  ).toBeVisible();
  const canvas = viewer.getByRole("img", { name: "Export file preview" });
  await expect(canvas).toHaveAttribute("width", "64");
  await expect(canvas).toHaveAttribute("height", "64");
  return await canvas.evaluate((element: HTMLCanvasElement) => [
    ...(element.getContext("2d")?.getImageData(0, 0, 64, 64).data ?? []),
  ]);
}

async function deliverOffline(background: "chroma" | "alpha") {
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
    const pixels = new PNG({ width: 128, height: 128 });
    for (let y = 0; y < 128; y += 1) {
      for (let x = 0; x < 128; x += 1) {
        const inside = x >= 32 && x < 96 && y >= 32 && y < 96;
        const offset = 4 * (y * 128 + x);
        if (inside) {
          pixels.data.set([128, 0, 0, 255], offset);
        } else if (background === "chroma") {
          pixels.data.set([0, 255, 0, 255], offset);
        }
      }
    }
    const edge = (32 * pixels.width + 32) * 4;
    if (background === "alpha") {
      pixels.data[edge - 1] = 63;
      pixels.data[edge + 3] = 64;
      pixels.data[edge + 7] = 65;
    }
    const sourceBytes = PNG.sync.write(pixels);
    writeFileSync(external, sourceBytes);
    const open = async () => {
      await choosePath(app, folder);
      await page.getByRole("button", { name: "Open Project" }).press("Enter");
      await expect(
        page.getByRole("button", { name: "Import PNG" }).first()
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
    // Import stays disabled until the Library catalog is ready.
    await expect(
      page.getByRole("button", { name: "Import PNG" }).first()
    ).toBeEnabled();
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    const editor = page.getByRole("region", { name: "Image editor" });
    await expect(editor).toBeVisible();
    rmSync(external);
    const tool = async (name: string) => {
      await editor
        .getByRole("toolbar", { name: "Editor tools" })
        .getByRole("button", { name, exact: true })
        .click();
    };
    const active = page.locator(".editor-tool-mount:not([hidden])");
    const inspector = page.locator(
      ".editor-tool-mount:not([hidden]) .editor-inspector"
    );
    const lineage = active.locator(".editor-lineage");
    if (background === "chroma") {
      await tool("Cutout");
      await inspector
        .getByRole("textbox", { name: "Background color (hex)" })
        .fill("00FF00");
      await inspector.getByRole("button", { name: "Apply cutout" }).click();
      await expect(
        active.getByRole("status", { name: "Editor status" })
      ).toContainText(/Cutout applied · C-/u);
    }
    await tool("Alpha");
    if (background === "alpha") {
      await inspector.getByRole("button", { name: "Set threshold" }).click();
    }
    await expect(inspector.getByLabel("Alpha cutoff (0–255)")).toBeVisible();
    await inspector.getByLabel("Alpha cutoff (0–255)").fill("64");
    const inputId = await editor.getAttribute("data-result-id");
    await inspector.getByRole("button", { name: "Apply 64" }).click();
    await expect
      .poll(async () => await editor.getAttribute("data-result-id"))
      .not.toBe(inputId);
    const alphaId = await editor.getAttribute("data-result-id");
    if (alphaId === null) {
      throw new Error("Alpha correction was not saved");
    }
    const threshold = PNG.sync.read(
      readFileSync(resolve(folder, "assets", alphaId, "result.png"))
    );
    expect([
      threshold.data[edge - 1],
      threshold.data[edge + 3],
      threshold.data[edge + 7],
    ]).toEqual([0, 255, 255]);
    await tool("Grid");
    const preset32 = inspector
      .getByRole("group", { name: "Target size" })
      .getByRole("button", { name: "32", exact: true });
    await preset32.click();
    await inspector.getByRole("button", { name: "Apply grid" }).click();
    await expect(lineage).toContainText("grid 32×32 · saved");
    await tool("Scale");
    await inspector.getByRole("button", { name: "Apply 2×" }).click();
    await expect(lineage).toContainText("2× scale · saved");

    await editor.getByRole("button", { name: /^Keep C-/u }).click();
    const first = page.getByRole("dialog", { name: "Approve new Asset" });
    const name = "Asset first";
    await first.getByLabel("Asset name").fill(name);
    await first.getByRole("button", { name: "Approve new Asset" }).click();
    await expect(first.getByText("Approved", { exact: true })).toBeVisible();
    await first
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click();
    await expect(first).toBeHidden();

    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await page.getByRole("button", { name, exact: true }).click();
    await page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("button", { name: "Edit locally" })
      .click();
    await editor.getByRole("button", { name: "Edit locally" }).click();
    await tool("Variant");
    const variant = active;
    const variantCanvas = variant.getByRole("img", {
      name: /pick colors to map$/u,
    });
    await expect(variantCanvas).toHaveAttribute("data-interactive", "true");
    const box = await variantCanvas.boundingBox();
    if (box === null) {
      throw new Error("Variant canvas is not laid out");
    }
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(
      variant.getByRole("list", { name: "Color mappings" })
    ).toContainText("#800000");
    await variant.getByRole("button", { name: /^Target color 1, /u }).click();
    const hex = page.getByRole("textbox", { name: "Hex" });
    await hex.fill("#000080");
    await hex.press("Enter");
    await page.keyboard.press("Escape");
    await variant
      .getByRole("button", { name: "Save as variant Candidate" })
      .click();
    await expect(variant.getByText("Color variant · saved")).toBeVisible();

    await tool("Eraser");
    const canvas = active.getByRole("img", { name: "Eraser draft canvas" });
    await editor.getByRole("button", { name: "1:1", exact: true }).click();
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    await expect
      .poll(async () => await centerPixel(canvas))
      .toEqual([0, 0, 128, 255]);
    await inspector.getByRole("button", { name: "2 px" }).click();
    const strokes = (count: string) =>
      inspector.getByText(count, { exact: true });
    const erase = async () => {
      const bounds = await canvas.boundingBox();
      if (!bounds) {
        throw new Error("Cleanup canvas unavailable");
      }
      await page.mouse.click(
        bounds.x + (33.5 * bounds.width) / 64,
        bounds.y + (33.5 * bounds.height) / 64
      );
      await expect(strokes("1 stroke")).toBeVisible();
      await expect
        .poll(async () => await centerPixel(canvas))
        .toEqual([0, 0, 0, 0]);
    };
    await erase();
    await active.getByRole("button", { name: "Undo stroke" }).click();
    await expect(strokes("0 strokes")).toBeVisible();
    await expect
      .poll(async () => await centerPixel(canvas))
      .toEqual([0, 0, 128, 255]);
    await erase();
    await editor.getByRole("button", { name: "Save as new Candidate" }).click();
    await expect(lineage).toContainText("saved");
    await editor.getByRole("button", { name: /^Keep C-/u }).click();
    const final = page.getByRole("dialog", { name: "Approve new Revision" });
    const finalName = "Asset second";
    await final.getByLabel("Asset name").fill(finalName);
    await final
      .getByRole("button", { name: "Approve separate Asset", exact: true })
      .click();
    await expect(final.getByText("Approved", { exact: true })).toBeVisible();
    await final
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click();
    await expect(final).toBeHidden();

    const revision = page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("article", { name: /^Revision /u });
    const tile = page.getByRole("button", { name: finalName, exact: true });
    const selectRevision = async () => {
      await page.getByRole("button", { name: /^All assets \d+$/u }).click();
      await tile.click();
      await expect(
        revision.getByRole("img", { name: "Approved Revision preview" })
      ).toBeVisible();
    };
    // Export receipts, with their validation, live in the Asset detail.
    const detail = page.getByRole("region", {
      name: "Asset detail",
      exact: true,
    });
    const receipts = page.getByRole("region", { name: "PNG export" });
    const openReceipts = async () => {
      await tile.dblclick();
      await detail
        .getByRole("button", { name: "Export receipts", exact: true })
        .click();
      await expect(receipts).toBeVisible();
    };
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await selectRevision();
    await choosePath(app, output);
    await revision.getByRole("button", { name: "Review export" }).click();
    await receipts
      .getByRole("button", { name: "Export PNG", exact: true })
      .click();
    await expect(receipts.getByText("Verified written PNG")).toBeVisible();
    const delivered = readFileSync(output);
    const expected = Array.from({ length: 64 * 64 }, (_, index) => {
      const x = index % 64;
      const y = Math.floor(index / 64);
      const inSprite = x >= 16 && x < 48 && y >= 16 && y < 48;
      const erased = x >= 32 && x < 34 && y >= 32 && y < 34;
      return inSprite && !erased ? [0, 0, 128, 255] : [0, 0, 0, 0];
    }).flat();
    expect(await exportedPixels(receipts)).toEqual(expected);
    const disk = PNG.sync.read(delivered);
    expect([disk.width, disk.height]).toEqual([64, 64]);
    const raw = Buffer.from(expected);
    for (const index of [
      32 * 64 + 32,
      32 * 64 + 33,
      33 * 64 + 32,
      33 * 64 + 33,
    ]) {
      raw[index * 4 + 2] = 128;
    }
    expect(disk.data).toEqual(raw);
    await receipts
      .getByRole("navigation", { name: "Export breadcrumb" })
      .getByRole("button", { name: "Library", exact: true })
      .click();
    await expectEmptyJournal(page);
    await page.getByRole("button", { name: "Project switcher" }).click();
    await page.getByRole("menuitem", { name: "Close Project" }).click();
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await open();
    await selectRevision();
    await openReceipts();
    await expect(receipts.getByText("Verified written PNG")).toBeVisible();
    expect(await exportedPixels(receipts)).toEqual(expected);
    expect(readFileSync(output)).toEqual(delivered);
    await receipts
      .getByRole("button", { name: "Library", exact: true })
      .click();
    await detail.getByRole("tab", { name: "Record", exact: true }).click();
    const record = page.getByRole("article", {
      name: "Generation Record",
      exact: true,
    });
    await record
      .getByRole("button", { name: /Original Source · preserved/u })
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
    await expect(
      record.getByText(createHash("sha256").update(sourceBytes).digest("hex"), {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      record
        .getByRole("region", { name: "Lineage" })
        .getByRole("button", { name: /Alpha threshold/u })
    ).toBeVisible();
    await expectEmptyJournal(page);
    expect(existsSync(marker)).toBe(false);
  } finally {
    await closeApp(app);
  }
}

test("opens an existing Project offline and delivers a locally edited PNG across reopen", async () => {
  await deliverOffline("chroma");
});

test("offline alpha cutoff preserves the boundary through delivery and reopen", async () => {
  await deliverOffline("alpha");
});
