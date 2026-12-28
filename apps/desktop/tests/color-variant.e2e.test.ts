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
import type { Locator, Page } from "@playwright/test";

import { activate } from "../../../.claude/skills/verify-gameartcraft/harness";
import { closeApp, test } from "./close-app";
// 3×2 RGBA potion: shared red cork, three liquid shades, partial alpha,
// hidden RGB and a nonmatching neutral pixel (same fixture as the core seam).
const potion = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAYAAACddGYaAAAAHElEQVR4nGNoYGD4z8nB/h9IMzCAOAeA1H8gDQBbRgfUh2QZIwAAAABJRU5ErkJggg==",
  "base64"
);

const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
const active = (page: Page) => page.locator(".editor-tool-mount:not([hidden])");
const tool = async (page: Page, name: string) => {
  await editor(page)
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true })
    .click();
};

async function closeApprovedDialog(page: Page, dialog: Locator) {
  await expect(dialog.getByText("Approved", { exact: true })).toBeVisible();
  const close = dialog
    .getByRole("button", { name: "Close", exact: true })
    .last();
  // The refreshed Project can show approval while the mutation still disables closing.
  await expect(close).toBeEnabled();
  await close.press("Enter");
  await expect(page.getByRole("dialog", { includeHidden: true })).toHaveCount(
    0
  );
}

const previewPixels = async (image: Locator) =>
  await image.evaluate(async (element: HTMLImageElement) => {
    await element.decode();
    const bitmap = await createImageBitmap(element);
    if (bitmap.width !== 3 || bitmap.height !== 2) {
      bitmap.close();
      return null;
    }
    const canvas = new OffscreenCanvas(3, 2);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas unavailable");
    }
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    return [...context.getImageData(0, 0, 3, 2).data];
  });

test("offline color mapping updates all matches and approves a separate Asset", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary unavailable");
  }
  const root = test.info().outputPath("fixture");
  const folder = resolve(root, "project");
  const fakeBin = resolve(root, "bin");
  const providerMarker = resolve(root, "provider-called");
  mkdirSync(folder, { recursive: true });
  mkdirSync(fakeBin);
  writeFileSync(
    resolve(fakeBin, "codex"),
    '#!/bin/sh\ntouch "$PROVIDER_MARKER"\nexit 1\n',
    { mode: 0o755 }
  );
  const external = resolve(root, "potion.png");
  writeFileSync(external, potion);
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = [fakeBin, env.PATH ?? "/usr/bin:/bin"].join(":");
  env.PROVIDER_MARKER = providerMarker;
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
    await page.getByRole("textbox", { name: "Project name" }).fill("Potion");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    const create = page.getByRole("button", { name: "Create Project" });
    await expect(create).toBeEnabled();
    await create.press("Enter");
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, external);
    // Import stays disabled until the Library catalog is ready.
    await expect(
      page.getByRole("button", { name: "Import PNG" }).first()
    ).toBeEnabled();
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(editor(page)).toBeVisible();
    await editor(page)
      .getByRole("button", { name: /^Keep C-/u })
      .press("Enter");
    const original = page.getByRole("dialog", { name: "Approve new Asset" });
    await original.getByLabel("Asset name").fill("Asset test");
    await original
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await closeApprovedDialog(page, original);
    const assetDir = resolve(folder, "assets");
    const previous = readdirSync(assetDir);
    const redDir = previous.find((dir) => dir.startsWith("revision-"));
    if (redDir === undefined) {
      throw new Error("Missing red Revision");
    }
    const redPng = readFileSync(resolve(assetDir, redDir, "result.png"));
    const redRecord = readFileSync(
      resolve(assetDir, redDir, "result.generation.json")
    );
    expect(redPng).toEqual(potion);
    const openRevisionVariant = async () => {
      await page.getByRole("button", { name: "Library", exact: true }).click();
      await page.getByRole("button", { name: /^All assets/u }).click();
      await page
        .locator(`.library-tile[title="${redDir.slice("revision-".length)}"]`)
        .click();
      await page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("button", { name: "Edit locally" })
        .click();
      await expect(editor(page)).toBeVisible();
      await tool(page, "Variant");
    };
    await openRevisionVariant();
    const variant = active(page);
    await expect(variant.getByLabel("Variation seed")).toHaveCount(0);
    // Each mapping starts from a color picked on the potion: the cork at
    // (0, 0), the half-transparent liquid at (1, 1) and the bright liquid at
    // (2, 1).
    const pick = async (x: number, y: number) => {
      const canvas = variant.getByRole("img", { name: /pick colors to map$/u });
      await expect(canvas).toHaveAttribute("data-interactive", "true");
      const box = await canvas.boundingBox();
      if (box === null) {
        throw new Error("Variant canvas is not laid out");
      }
      await page.mouse.click(
        box.x + (box.width * (x + 0.5)) / 3,
        box.y + (box.height * (y + 0.5)) / 2
      );
    };
    const target = async (row: number, color: string) => {
      await variant
        .getByRole("button", {
          name: new RegExp(`^Target color ${row}, `, "u"),
        })
        .click();
      const hex = page.getByRole("textbox", { name: "Hex" });
      await hex.fill(color);
      await hex.press("Enter");
      await page.keyboard.press("Escape");
      await expect(
        variant.getByRole("button", {
          name: `Target color ${row}, ${color.toUpperCase()}`,
        })
      ).toBeVisible();
    };
    const mappings = variant.getByRole("list", { name: "Color mappings" });
    await pick(0, 0);
    await expect(mappings.getByRole("listitem")).toHaveCount(1);
    await pick(1, 1);
    await expect(mappings.getByRole("listitem")).toHaveCount(2);
    await pick(2, 1);
    await expect(mappings.getByRole("listitem")).toHaveCount(3);
    // Picking reads the exact straight RGBA, so the half-transparent liquid
    // maps by its stored color.
    await expect(mappings).toContainText("#800000");
    await expect(mappings).toContainText("#C00000");
    await expect(mappings).toContainText("#FF0000");
    await target(1, "#000080");
    await target(2, "#0000c0");
    await target(3, "#0000ff");
    await expect(
      variant.getByText("4 matching pixels · 4 recolored")
    ).toBeVisible();
    const checkAccessibility = async () => {
      const accessibility = await new AxeBuilder({ page })
        .setLegacyMode(true)
        .analyze();
      expect(accessibility.violations).toEqual([]);
    };
    await checkAccessibility();
    await variant.getByRole("button", { name: "Painted area" }).click();
    await variant.getByLabel("Area y").fill("1");
    await variant.getByLabel("Area height").fill("1");
    await target(3, "#0020ff");
    await expect(
      variant.getByText("3 matching pixels · 3 recolored")
    ).toBeVisible();
    // The stage canvas draws the painted-area frame over the preview; the
    // True size well shows the unframed preview PNG.
    const preview = variant.getByRole("img", { name: "1× preview" });
    await expect
      .poll(async () => {
        const rgba = await previewPixels(preview);
        return rgba?.slice(-4);
      })
      .toEqual([0, 32, 255, 255]);
    const shownPixels = await previewPixels(preview);
    await variant
      .getByRole("button", { name: "Save as variant Candidate" })
      .click();
    await expect(variant.getByText("Color variant · saved")).toBeVisible();
    const variantDir = readdirSync(assetDir).find(
      (dir) => !previous.includes(dir)
    );
    if (variantDir === undefined || shownPixels === null) {
      throw new Error("Missing local Candidate");
    }
    await expect(editor(page)).toHaveAttribute("data-result-id", variantDir);
    const plainBytes = readFileSync(
      resolve(assetDir, variantDir, "result.png")
    );
    const savedPixels = await page.evaluate(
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
      [...plainBytes]
    );
    expect(savedPixels).toEqual(shownPixels);
    const plainRecord: unknown = JSON.parse(
      readFileSync(
        resolve(assetDir, variantDir, "result.generation.json"),
        "utf-8"
      )
    );
    expect(plainRecord).toMatchObject({
      generation: null,
      local: {
        localSeed: null,
        operation: "colorVariant",
        algorithmVersion: "1",
        parameters: { mask: { x: 0, y: 1, width: 3, height: 1 } },
      },
      lineage: [redDir.slice("revision-".length)],
    });

    await variant.getByRole("button", { name: /^Keep C-/u }).click();
    const approve = page.getByRole("dialog", {
      name: "Approve separate Asset",
    });
    await approve.getByLabel("Asset name").fill("Asset test");
    await approve
      .getByRole("button", { name: "Approve separate Asset" })
      .press("Enter");
    await closeApprovedDialog(page, approve);
    const approved = readdirSync(assetDir).filter(
      (dir) => !previous.includes(dir)
    );
    const blueDir = approved.find((dir) => dir.startsWith("revision-"));
    if (blueDir === undefined) {
      throw new Error("Missing blue Revision");
    }

    // A material variant of the red Revision: the editor restarts the
    // variant draft from the approved Revision itself.
    await openRevisionVariant();
    const again = active(page);
    await pick(0, 0);
    await pick(1, 1);
    await pick(2, 1);
    await target(1, "#000080");
    await target(2, "#0000c0");
    await target(3, "#0020ff");
    await again.getByRole("button", { name: "Painted area" }).click();
    await again.getByLabel("Area y").fill("1");
    await again.getByLabel("Area height").fill("1");
    await again.getByRole("switch", { name: /^Material variation/u }).click();
    await again.getByLabel(/^Material\s*Material$/u).fill("potion-glass");
    const save = again.getByRole("button", {
      name: "Save as variant Candidate",
    });
    await again.getByLabel("Variation seed").fill("18446744073709551616");
    await expect(save).toBeDisabled();
    await again.getByLabel("Variation seed").fill("18446744073709551615");
    await expect(
      again.getByText("3 matching pixels · 3 recolored")
    ).toBeVisible();
    await expect(
      again.getByRole("img", {
        name: "Color variant preview · pick colors to map",
      })
    ).toBeVisible();
    await checkAccessibility();
    await save.click();
    await expect(again.getByText("Color variant · saved")).toBeVisible();
    const records = readdirSync(assetDir).filter(
      (dir) => !previous.includes(dir)
    );
    const materialDir = records.find(
      (dir) => dir !== variantDir && !dir.startsWith("revision-")
    );
    if (materialDir === undefined) {
      throw new Error("Missing saved variant records");
    }
    const blueRecord: unknown = JSON.parse(
      readFileSync(
        resolve(assetDir, blueDir, "result.generation.json"),
        "utf-8"
      )
    );
    expect(blueRecord).toMatchObject({
      lineage: [variantDir],
      generation: null,
    });
    expect(readFileSync(resolve(assetDir, blueDir, "result.png"))).toEqual(
      plainBytes
    );
    const materialRecord: unknown = JSON.parse(
      readFileSync(
        resolve(assetDir, materialDir, "result.generation.json"),
        "utf-8"
      )
    );
    expect(materialRecord).toMatchObject({
      generation: null,
      local: {
        localSeed: "18446744073709551615",
        operation: "colorVariant",
        algorithmVersion: "1",
        parameters: {
          materialId: "potion-glass",
          mask: { x: 0, y: 1, width: 3, height: 1 },
        },
      },
      lineage: [redDir.slice("revision-".length)],
    });
    expect(readFileSync(resolve(assetDir, redDir, "result.png"))).toEqual(
      redPng
    );
    expect(
      readFileSync(resolve(assetDir, redDir, "result.generation.json"))
    ).toEqual(redRecord);
    expect(readFileSync(external)).toEqual(potion);
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await expect(page.locator(".library-tile")).toHaveCount(2);
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Your next asset starts here" })
    ).toBeVisible();
    expect(existsSync(providerMarker)).toBeFalsy();
  } finally {
    await closeApp(app);
  }
});
