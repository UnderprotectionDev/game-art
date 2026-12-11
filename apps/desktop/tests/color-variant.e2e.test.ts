import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { expect, test, _electron as electron } from "@playwright/test";

// 3×2 RGBA potion: shared red cork, three liquid shades, partial alpha,
// hidden RGB and a nonmatching neutral pixel (same fixture as the core seam).
const potion = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAYAAACddGYaAAAAHElEQVR4nGNoYGD4z8nB/h9IMzCAOAeA1H8gDQBbRgfUh2QZIwAAAABJRU5ErkJggg==",
  "base64"
);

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
    await page.getByRole("textbox", { name: "Project name" }).fill("Potion");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    await page.getByRole("button", { name: "Create Project" }).press("Enter");
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, external);
    await page.getByRole("button", { name: "Import PNG" }).press("Enter");
    await page.getByRole("button", { name: "Review original" }).press("Enter");
    const original = page.getByRole("dialog", { name: "Approve new Asset" });
    await original
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(original.getByText("Approved", { exact: true })).toBeVisible();
    await original
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .press("Enter");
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
    await page.getByRole("tab", { name: "Revisions", exact: true }).click();
    await page.getByRole("button", { name: "Open Revision" }).click();
    await page.getByRole("tab", { name: "Color variant", exact: true }).click();
    const editor = page.getByRole("region", { name: "Color variant" });
    await expect(editor.getByLabel("Local Seed")).toHaveCount(0);
    const fillMapping = async (row: number, source: string, target: string) => {
      if (row !== 1) {
        await editor
          .getByRole("button", { name: "Add color mapping" })
          .press("Enter");
      }
      await editor.getByLabel(`Source color ${row}`).fill(source);
      await editor.getByLabel(`Target color ${row}`).fill(target);
    };
    await fillMapping(1, "#800000", "#000080");
    await fillMapping(2, "#c00000", "#0000c0");
    await fillMapping(3, "#ff0000", "#0000ff");
    await expect(editor.getByText("4 matching pixels")).toBeVisible();
    const overlay = editor.getByRole("img", { name: "Matching color overlay" });
    const pixelAt = async () =>
      await overlay.evaluate((image: HTMLImageElement) => {
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d");
        if (!context || canvas.width !== 3 || canvas.height !== 2) {
          return null;
        }
        context.drawImage(image, 0, 0);
        return [...context.getImageData(0, 0, 1, 1).data];
      });
    await expect.poll(pixelAt).toEqual([255, 0, 255, 255]);
    await editor
      .getByRole("checkbox", { name: "Limit to rectangular selection" })
      .press("Space");
    await editor.getByLabel("Mask y").fill("1");
    await editor.getByLabel("Mask height").fill("1");
    await editor.getByLabel("Target color 3").fill("#0020ff");
    await expect(editor.getByText("3 matching pixels")).toBeVisible();
    await expect.poll(pixelAt).toEqual([128, 0, 0, 255]);
    const preview = editor.getByRole("img", {
      name: "Color variant preview",
      exact: true,
    });
    const plainPng = await preview.getAttribute("src");
    await editor
      .getByRole("button", { name: "Apply color variant" })
      .press("Enter");
    await expect(
      editor.getByText("Color Variant · Pending approval")
    ).toBeVisible();
    const variantDir = readdirSync(assetDir).find(
      (dir) => !previous.includes(dir)
    );
    if (variantDir === undefined || plainPng === null) {
      throw new Error("Missing local Candidate");
    }
    const plainBytes = readFileSync(
      resolve(assetDir, variantDir, "result.png")
    );
    expect(plainBytes.toString("base64")).toBe(plainPng.split(",")[1]);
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
      },
      lineage: [redDir.slice("revision-".length)],
    });

    await editor
      .getByRole("button", { name: "Review approval" })
      .press("Enter");
    const approve = page.getByRole("dialog", {
      name: "Approve separate Asset",
    });
    await approve
      .getByRole("button", { name: "Approve separate Asset" })
      .press("Enter");
    await expect(approve.getByText("Approved", { exact: true })).toBeVisible();
    await approve
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .press("Enter");

    await editor
      .getByRole("checkbox", { name: "Material variation" })
      .press("Space");
    await editor.getByLabel("Material identity").fill("potion-glass");
    await editor.getByLabel("Local Seed").fill("18446744073709551616");
    await expect(
      editor.getByRole("button", { name: "Apply color variant" })
    ).toBeDisabled();
    await editor.getByLabel("Local Seed").fill("18446744073709551615");
    await expect(editor.getByText("3 matching pixels")).toBeVisible();
    await editor
      .getByRole("button", { name: "Apply color variant" })
      .press("Enter");
    await expect(
      editor.getByText("Color Variant · Pending approval")
    ).toBeVisible();
    const records = readdirSync(assetDir).filter(
      (dir) => !previous.includes(dir)
    );
    const blueDir = records.find((dir) => dir.startsWith("revision-"));
    const materialDir = records.find(
      (dir) => dir !== variantDir && !dir.startsWith("revision-")
    );
    if (blueDir === undefined || materialDir === undefined) {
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
    });
    expect(readFileSync(resolve(assetDir, redDir, "result.png"))).toEqual(
      redPng
    );
    expect(
      readFileSync(resolve(assetDir, redDir, "result.generation.json"))
    ).toEqual(redRecord);
    expect(readFileSync(external)).toEqual(potion);
    await page.getByRole("button", { name: "Back to revisions" }).click();
    await expect(
      page.getByText("Active Revision", { exact: true })
    ).toHaveCount(2);
    await page
      .getByRole("tab", { name: "Generate & Jobs", exact: true })
      .click();
    await expect(page.getByText("No generation jobs yet.")).toBeVisible();
    expect(existsSync(providerMarker)).toBeFalsy();
  } finally {
    await app.close();
  }
});
