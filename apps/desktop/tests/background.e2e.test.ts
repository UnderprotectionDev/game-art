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
import { test, expect, _electron as electron } from "@playwright/test";

const nativeFixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/background-transparency/knight-native.png"
);
const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/background-transparency/knight-opaque.png"
);

test("offline chroma-key publishes an immutable local Candidate and reloads its preserved PNG", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path unavailable");
  }
  const root = test.info().outputPath("fixture");
  const folder = resolve(root, "project");
  const bin = resolve(root, "bin");
  mkdirSync(folder, { recursive: true });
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
      .fill("Offline background");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    await expect(
      page.getByRole("button", { name: "Create Project" })
    ).toBeEnabled();
    await page.getByRole("button", { name: "Create Project" }).press("Enter");
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, fixture);
    await page.getByRole("button", { name: "Import PNG" }).press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await page
      .getByRole("tab", { name: "Background & alpha", exact: true })
      .click();
    await expect(
      page.getByText("Opaque pixels — no native transparency.")
    ).toBeVisible();
    const [sourceId] = readdirSync(resolve(folder, "assets"));
    if (sourceId === undefined) {
      throw new Error("Missing original Source");
    }
    const source = resolve(folder, "assets", sourceId, "source.png");
    const sourceRecord = resolve(
      folder,
      "assets",
      sourceId,
      "source.generation.json"
    );
    const originalRecord = readFileSync(sourceRecord);
    await page
      .getByRole("textbox", { name: "Background color (hex)" })
      .fill("#1ed250");
    await page.getByRole("button", { name: "Apply Chroma-key" }).press("Enter");
    await expect(
      page.getByRole("img", { name: "Background result preview" })
    ).toBeVisible();
    await expect(page.getByText("Pre-threshold PNG preserved")).toBeVisible();
    const id = readdirSync(resolve(folder, "assets")).find(
      (entry) => entry !== sourceId
    );
    if (id === undefined) {
      throw new Error("Missing background Candidate");
    }
    const result = readFileSync(resolve(folder, "assets", id, "result.png"));
    const preserved = readFileSync(
      resolve(folder, "assets", id, "pre-threshold.png")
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
        return {
          background: [...context.getImageData(0, 0, 1, 1).data],
          core: [...context.getImageData(15, 15, 1, 1).data],
          tip: [...context.getImageData(30, 6, 1, 1).data],
        };
      },
      [...result]
    );
    expect(rgba).toEqual({
      background: [0, 0, 0, 0],
      core: [146, 175, 192, 255],
      tip: [209, 226, 235, 255],
    });
    expect(preserved).toEqual(result);
    expect(readFileSync(source)).toEqual(readFileSync(fixture));
    expect(readFileSync(sourceRecord)).toEqual(originalRecord);
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await page.getByRole("button", { name: "Edit locally" }).click();
    await page
      .getByRole("tab", { name: "Background & alpha", exact: true })
      .click();
    await expect(
      page.getByRole("img", { name: "Background result preview" })
    ).toBeVisible();
    expect(
      readFileSync(resolve(folder, "assets", id, "pre-threshold.png"))
    ).toEqual(preserved);
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Your next asset starts here" })
    ).toBeVisible();
    expect(existsSync(marker)).toBeFalsy();
  } finally {
    await app.close();
  }
});

test("offline threshold restores the knight tip and approves a new Revision without AI", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path unavailable");
  }
  const root = test.info().outputPath("fixture");
  const folder = resolve(root, "project");
  const bin = resolve(root, "bin");
  mkdirSync(folder, { recursive: true });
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
      .fill("Offline threshold");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    await expect(
      page.getByRole("button", { name: "Create Project" })
    ).toBeEnabled();
    await page.getByRole("button", { name: "Create Project" }).press("Enter");
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, nativeFixture);
    await page.getByRole("button", { name: "Import PNG" }).press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await page
      .getByRole("tab", { name: "Background & alpha", exact: true })
      .click();
    await expect(
      page.getByText("Native alpha — partial transparency present.")
    ).toBeVisible();
    const [sourceId] = readdirSync(resolve(folder, "assets"));
    if (sourceId === undefined) {
      throw new Error("Missing original Source");
    }
    const source = resolve(folder, "assets", sourceId, "source.png");
    const sourceRecord = resolve(
      folder,
      "assets",
      sourceId,
      "source.generation.json"
    );
    const immutableRecord = readFileSync(sourceRecord);
    await page
      .getByRole("combobox", { name: "Alpha profile" })
      .selectOption("singleObject");
    await page
      .getByRole("button", { name: "Remove Background" })
      .press("Enter");
    const threshold = page.getByRole("region", {
      name: "Alpha threshold",
      exact: true,
    });
    await expect(threshold).toHaveCount(1);
    await expect(threshold.getByText("Target Size 32 × 32 px")).toBeVisible();
    const canvas = threshold.getByRole("img", {
      name: "Alpha threshold target preview",
    });
    await expect(canvas).toBeVisible();
    await expect(threshold.getByRole("button", { name: "4×" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await threshold.getByRole("button", { name: "1:1" }).press("Enter");
    const tip = async () =>
      await canvas.evaluate((element) => {
        if (!(element instanceof HTMLCanvasElement)) {
          throw new TypeError("Missing threshold Canvas");
        }
        return {
          width: element.width,
          height: element.height,
          rgba: [
            ...(element.getContext("2d")?.getImageData(30, 6, 1, 1).data ?? []),
          ],
        };
      });
    await expect
      .poll(tip)
      .toEqual({ width: 32, height: 32, rgba: [0, 0, 0, 0] });
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .include('[aria-label="Alpha threshold"]')
      .analyze();
    expect(accessibility.violations).toStrictEqual([]);
    await threshold.getByRole("button", { name: "4×" }).press("Enter");
    await expect
      .poll(async () => {
        const pixelView = await tip();
        return pixelView.width;
      })
      .toBe(128);
    await threshold.getByRole("button", { name: "1:1" }).press("Enter");
    await threshold
      .getByRole("spinbutton", { name: "Alpha threshold (0–255)" })
      .fill("32");
    await expect
      .poll(tip)
      .toEqual({ width: 32, height: 32, rgba: [209, 226, 235, 255] });
    await threshold
      .getByRole("spinbutton", { name: "Alpha threshold (0–255)" })
      .fill("128");
    await expect
      .poll(tip)
      .toEqual({ width: 32, height: 32, rgba: [0, 0, 0, 0] });
    await threshold
      .getByRole("button", { name: "Apply alpha threshold" })
      .press("Enter");
    const high = page.getByRole("figure", {
      name: "Alpha threshold 128 · Candidate",
      exact: true,
    });
    await expect(high).toHaveCount(1);
    await expect(
      page.getByRole("region", { name: "Alpha threshold", exact: true })
    ).toHaveCount(1);
    const savedResults = page.getByRole("combobox", {
      name: "Saved background results",
    });
    await expect(savedResults).toBeVisible();
    await savedResults.selectOption({
      label:
        (await savedResults
          .locator("option")
          .filter({ hasText: "Background result" })
          .textContent()) ?? "",
    });
    await expect(
      page.getByRole("figure", { name: "Background result · Candidate" })
    ).toBeVisible();
    await savedResults.selectOption({
      label:
        (await savedResults
          .locator("option")
          .filter({ hasText: "Alpha threshold 128" })
          .textContent()) ?? "",
    });
    await high.getByRole("button", { name: "Review approval" }).press("Enter");
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await approval
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .press("Enter");
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    const first = page
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    await expect(first).toHaveCount(1);
    const identity = await first.getAttribute("aria-label");
    if (identity === null) {
      throw new Error("Missing Revision identity");
    }
    const firstRevision = page.getByRole("article", {
      name: identity,
      exact: true,
    });
    await firstRevision.getByRole("button", { name: "Edit locally" }).click();
    await page
      .getByRole("tab", { name: "Background & alpha", exact: true })
      .click();
    const asset = await firstRevision.getByText(/^Asset /u).textContent();
    const firstPng = await firstRevision
      .getByRole("img", { name: "Approved Revision preview" })
      .getAttribute("src");
    const previousIds = readdirSync(resolve(folder, "assets"));
    const correction = firstRevision.getByRole("region", {
      name: "Alpha threshold",
      exact: true,
    });
    await correction
      .getByRole("spinbutton", { name: "Alpha threshold (0–255)" })
      .fill("32");
    const correctionApply = correction.getByRole("button", {
      name: "Apply alpha threshold",
    });
    await expect(correctionApply).toBeEnabled();
    await correctionApply.press("Enter");
    const low = firstRevision.getByRole("figure", {
      name: "Alpha threshold 32 · Candidate",
      exact: true,
    });
    await expect(low).toHaveCount(1);
    const lowId = readdirSync(resolve(folder, "assets")).find(
      (id) => !previousIds.includes(id)
    );
    if (lowId === undefined) {
      throw new Error("Missing threshold Candidate");
    }
    const lowPng = readFileSync(resolve(folder, "assets", lowId, "result.png"));
    const alpha = await page.evaluate(
      async (bytes) => {
        const bitmap = await createImageBitmap(
          new Blob([new Uint8Array(bytes)], { type: "image/png" })
        );
        const decodeCanvas = new OffscreenCanvas(32, 32);
        const context = decodeCanvas.getContext("2d");
        if (!context) {
          throw new Error("Canvas unavailable");
        }
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        return [...context.getImageData(30, 6, 1, 1).data];
      },
      [...lowPng]
    );
    expect(alpha).toEqual([209, 226, 235, 255]);
    await low.getByRole("button", { name: "Review approval" }).press("Enter");
    const revise = page.getByRole("dialog", { name: "Approve new Revision" });
    await revise
      .getByRole("button", { name: "Approve new Revision" })
      .press("Enter");
    // The completed approval replaces the active editor; the immutable
    // previous Revision remains accessible through the Revision list.
    await expect(
      firstRevision.getByText("Previous Revision", { exact: true })
    ).toBeVisible();
    await expect(
      firstRevision.getByRole("img", { name: "Approved Revision preview" })
    ).toHaveAttribute("src", firstPng ?? "Missing PNG");
    await firstRevision
      .getByRole("button", { name: "View active Revision" })
      .click();
    const active = page
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    await page
      .getByRole("tab", { name: "Background & alpha", exact: true })
      .click();
    await expect(active).toContainText(asset ?? "Missing Asset");
    await expect(
      active.getByRole("slider", { name: "Alpha threshold slider" })
    ).toHaveValue("32");
    await expect(
      page
        .getByRole("article")
        .filter({ hasText: "Active Revision" })
        .getByRole("button", { name: "Remove Background" })
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Project switcher" }).press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, folder);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await page.getByRole("button", { name: /^Previous revisions/u }).click();
    await expect(
      firstRevision.getByText("Previous Revision", { exact: true })
    ).toBeVisible();
    await expect(
      firstRevision.getByRole("img", { name: "Approved Revision preview" })
    ).toHaveAttribute("src", firstPng ?? "Missing PNG");
    expect(readFileSync(source)).toEqual(readFileSync(nativeFixture));
    expect(readFileSync(sourceRecord)).toEqual(immutableRecord);
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Your next asset starts here" })
    ).toBeVisible();
    expect(existsSync(marker)).toBeFalsy();
  } finally {
    await app.close();
  }
});
