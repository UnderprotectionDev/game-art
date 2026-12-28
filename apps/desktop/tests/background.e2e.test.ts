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
import { PNG } from "pngjs";

import {
  activate,
  launchApp,
} from "../../../.claude/skills/verify-gameartcraft/harness";
import { closeApp, test } from "./close-app";

const nativeFixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/background-transparency/knight-native.png"
);
const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/background-transparency/knight-opaque.png"
);

const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
const tool = async (page: Page, name: string) => {
  await editor(page)
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true })
    .click();
};
/** The visible tool; tools stay mounted (hidden) after a switch. */
const active = (page: Page) => page.locator(".editor-tool-mount:not([hidden])");
const inspector = (page: Page) =>
  page.locator(".editor-tool-mount:not([hidden]) .editor-inspector");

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
    // Import stays disabled until the Library catalog is ready.
    await expect(
      page.getByRole("button", { name: "Import PNG" }).first()
    ).toBeEnabled();
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(editor(page)).toBeVisible();
    await tool(page, "Cutout");
    // The Before pane reports the decoded input as opaque.
    await expect(
      active(page).locator(
        ".editor-pane[data-role='Before'] .editor-pane-label"
      )
    ).toContainText("opaque");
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
    const sample = inspector(page).getByRole("textbox", {
      name: "Background color (hex)",
    });
    await expect(sample).toHaveValue("1ED250");
    const applyCutout = inspector(page).getByRole("button", {
      name: "Apply cutout",
    });
    await sample.fill("000000");
    await expect(
      inspector(page).getByText("Review background separation")
    ).toBeVisible();
    await expect(applyCutout).toBeDisabled();
    const before = active(page).locator(
      ".editor-pane[data-role='Before'] canvas"
    );
    await before.click({ position: { x: 1, y: 1 } });
    await expect(sample).toHaveValue("1ED250");
    const after = active(page).locator(
      ".editor-pane[data-role='After'] canvas"
    );
    await expect(after).toBeVisible();
    await expect
      .poll(
        async () =>
          await after.evaluate(
            (canvas: HTMLCanvasElement) =>
              canvas.getContext("2d")?.getImageData(0, 0, 1, 1).data[3]
          )
      )
      .toBe(0);
    expect(readdirSync(resolve(folder, "assets"))).toEqual([sourceId]);
    // Keep never approves an image other than the previewed one unasked.
    await editor(page)
      .getByRole("button", { name: /^Keep C-/u })
      .click();
    await expect(
      page.getByRole("button", { name: "Apply and keep" })
    ).toBeEnabled();
    await expect(
      page.getByRole("button", { name: /^Keep C-.* without it$/u })
    ).toBeEnabled();
    await page.keyboard.press("Escape");
    await page.mouse.move(0, 899);
    await page.screenshot({
      path: test.info().outputPath("cutout-preview.png"),
      animations: "disabled",
      caret: "hide",
      scale: "css",
    });
    await applyCutout.click();
    await expect(
      active(page).getByRole("status", { name: "Editor status" })
    ).toContainText(/Cutout applied · C-/u);
    // Chroma-key leaves no soft pixel, so there is no cutoff to choose.
    await tool(page, "Alpha");
    await expect(
      inspector(page).getByText("Edges are already clean")
    ).toBeVisible();
    await expect(inspector(page).getByRole("slider")).toHaveCount(0);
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
    // Reopening shows the saved cutout in place of the import it was made from.
    await page
      .getByRole("button", { name: / · 32×32 background removed/u })
      .click();
    await page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("button", { name: "Open in Editor" })
      .click();
    await expect(editor(page)).toBeVisible();
    await tool(page, "Alpha");
    await expect(
      inspector(page).getByText("Edges are already clean")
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
    await closeApp(app);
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
    // Import stays disabled until the Library catalog is ready.
    await expect(
      page.getByRole("button", { name: "Import PNG" }).first()
    ).toBeEnabled();
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(editor(page)).toBeVisible();
    await tool(page, "Alpha");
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
    const canvas = active(page).getByRole("img", {
      name: "Alpha threshold preview",
    });
    await expect(canvas).toBeVisible();
    // The cutoff works on the import itself: no Candidate is saved first.
    await expect(
      inspector(page).getByRole("term").filter({ hasText: "Made clear" })
    ).toBeVisible();
    expect(readdirSync(resolve(folder, "assets"))).toEqual([sourceId]);
    await expect(
      editor(page).getByRole("button", { name: "Fit", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await editor(page)
      .getByRole("button", { name: "1:1", exact: true })
      .click();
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
      .include(".editor-tool-mount:not([hidden]) .editor-inspector")
      .analyze();
    expect(accessibility.violations).toStrictEqual([]);
    const cutoff = inspector(page).getByRole("textbox", {
      name: "Alpha cutoff (0–255)",
    });
    await cutoff.fill("32");
    await expect
      .poll(tip)
      .toEqual({ width: 32, height: 32, rgba: [209, 226, 235, 255] });
    await cutoff.fill("127");
    await inspector(page)
      .getByRole("slider", { name: "Alpha cutoff slider" })
      .press("ArrowRight");
    await expect(cutoff).toHaveValue("128");
    await expect
      .poll(tip)
      .toEqual({ width: 32, height: 32, rgba: [0, 0, 0, 0] });
    const beforeHigh = readdirSync(resolve(folder, "assets"));
    await inspector(page).getByRole("button", { name: "Apply 128" }).click();
    const newEntry = () =>
      readdirSync(resolve(folder, "assets")).find(
        (entry) => !beforeHigh.includes(entry)
      );
    await expect.poll(newEntry).toBeDefined();
    const highId = newEntry();
    if (highId === undefined) {
      throw new Error("Missing threshold 128 Candidate");
    }
    // The saved threshold result is the editor's newest step.
    await expect(editor(page)).toHaveAttribute("data-result-id", highId);
    await editor(page)
      .getByRole("button", { name: /^Keep C-/u })
      .click();
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Asset test");
    await approval
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await approval
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .press("Enter");
    await editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    const selection = page.getByRole("complementary", {
      name: "Selected result",
    });
    const first = selection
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
    // The inspector title names the Asset: "Asset test · A-XXXX".
    const assetTitle = selection.getByRole("heading", { level: 2 });
    const asset = await assetTitle.textContent();
    const firstPng = await firstRevision
      .getByRole("img", { name: "Approved Revision preview" })
      .getAttribute("src");
    await firstRevision.getByRole("button", { name: "Edit locally" }).click();
    await expect(editor(page)).toBeVisible();
    await tool(page, "Alpha");
    const previousIds = readdirSync(resolve(folder, "assets"));
    await inspector(page)
      .getByRole("textbox", { name: "Alpha cutoff (0–255)" })
      .fill("32");
    const correctionApply = inspector(page).getByRole("button", {
      name: "Apply 32",
    });
    await expect(correctionApply).toBeEnabled();
    await correctionApply.click();
    await expect
      .poll(() =>
        readdirSync(resolve(folder, "assets")).find(
          (id) => !previousIds.includes(id)
        )
      )
      .toBeDefined();
    const lowId = readdirSync(resolve(folder, "assets")).find(
      (id) => !previousIds.includes(id)
    );
    if (lowId === undefined) {
      throw new Error("Missing threshold Candidate");
    }
    await expect(editor(page)).toHaveAttribute("data-result-id", lowId);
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
    await editor(page)
      .getByRole("button", { name: /^Keep C-/u })
      .click();
    const revise = page.getByRole("dialog", { name: "Approve new Revision" });
    await revise
      .getByRole("button", { name: "Approve new Revision" })
      .press("Enter");
    await expect(revise.getByText("Approved", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    // The immutable previous Revision remains accessible.
    await page.getByRole("button", { name: /^Previous revisions/u }).click();
    await expect(
      firstRevision.getByText("Previous Revision", { exact: true })
    ).toBeVisible();
    await expect(
      firstRevision.getByRole("img", { name: "Approved Revision preview" })
    ).toHaveAttribute("src", firstPng ?? "Missing PNG");
    await firstRevision
      .getByRole("button", { name: "View active Revision" })
      .click();
    const activeRevision = selection
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    await expect(activeRevision).toHaveCount(1);
    await expect(assetTitle).toHaveText(asset ?? "Missing Asset");
    await activeRevision.getByRole("button", { name: "Edit locally" }).click();
    await expect(editor(page)).toBeVisible();
    await tool(page, "Alpha");
    // The approved Revision decodes with opaque and transparent pixels.
    await expect(
      inspector(page)
        .getByRole("definition")
        .filter({ hasText: /^[1-9][\d,]* px$/u })
    ).not.toHaveCount(0);
    await tool(page, "Scale");
    // Imported at its own size, so one image pixel is one sprite pixel.
    await expect(
      inspector(page).getByRole("button", { name: "Apply 2×" })
    ).toBeEnabled();
    await tool(page, "Grid");
    // The grid changes no visible pixel, so there is nothing to save again.
    await expect(
      inspector(page).getByText(/already has exactly these pixels/u)
    ).toBeVisible();
    await expect(
      inspector(page).getByRole("button", { name: "Apply grid" })
    ).toBeDisabled();
    // The active Revision is already background-prepared.
    await tool(page, "Cutout");
    await expect(
      inspector(page).getByText("Background already prepared")
    ).toBeVisible();
    await editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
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
    await closeApp(app);
  }
});

const inBody = (x: number, y: number) => x >= 20 && x < 44 && y >= 16 && y < 52;

test("erasing the stray pixels of a rejected sprite leads back to a saved cutout", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path unavailable");
  }
  const root = test.info().outputPath("fixture");
  const folder = resolve(root, "project");
  mkdirSync(folder, { recursive: true });
  // 64×64 on flat green with three pixels that belong to no object.
  const stray = [
    [5, 6],
    [57, 9],
    [8, 58],
  ] as const;
  const sprite = new PNG({ width: 64, height: 64 });
  for (let y = 0; y < 64; y += 1) {
    for (let x = 0; x < 64; x += 1) {
      const isStray = stray.some(([sx, sy]) => sx === x && sy === y);
      const visible = isStray ? [200, 40, 60, 255] : [10, 200, 40, 255];
      sprite.data.set(
        inBody(x, y) ? [80, 90, 100, 255] : visible,
        (y * 64 + x) * 4
      );
    }
  }
  const spritePath = resolve(root, "stray.png");
  writeFileSync(spritePath, PNG.sync.write(sprite));
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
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
    const pick = async (path: string) => {
      await app.evaluate(({ dialog }, picked) => {
        dialog.showOpenDialog = async () =>
          await Promise.resolve({ canceled: false, filePaths: [picked] });
      }, path);
    };
    await pick(folder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Stray pixels");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    await expect(
      page.getByRole("button", { name: "Create Project" })
    ).toBeEnabled();
    await page.getByRole("button", { name: "Create Project" }).press("Enter");
    await pick(spritePath);
    const importPng = page.getByRole("button", { name: "Import PNG" }).first();
    await expect(importPng).toBeEnabled();
    await importPng.press("Enter");
    await page.getByRole("button", { name: "Custom" }).press("Enter");
    await page.getByRole("spinbutton", { name: "Sprite width" }).fill("64");
    await page.getByRole("spinbutton", { name: "Sprite height" }).fill("64");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(editor(page)).toBeVisible();

    await tool(page, "Cutout");
    const applyCutout = inspector(page).getByRole("button", {
      name: "Apply cutout",
    });
    await expect(
      inspector(page).getByText("Review background separation")
    ).toBeVisible();
    await expect(applyCutout).toBeDisabled();

    await tool(page, "Eraser");
    const draft = active(page).getByRole("img", {
      name: "Eraser draft canvas",
    });
    await expect(draft).toHaveAttribute("data-interactive", "true");
    await active(page).getByRole("button", { name: "1 px" }).click();
    const box = await draft.boundingBox();
    if (box === null) {
      throw new Error("Missing eraser canvas");
    }
    for (const [index, [x, y]] of stray.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- Each click is one ordered stroke.
      await page.mouse.click(
        box.x + ((x + 0.5) * box.width) / 64,
        box.y + ((y + 0.5) * box.height) / 64
      );
      // oxlint-disable-next-line no-await-in-loop -- The next stroke needs this one drawn.
      await expect(
        active(page).getByText(
          `${index + 1} ${index === 0 ? "stroke" : "strokes"}`,
          {
            exact: true,
          }
        )
      ).toBeVisible();
    }
    await editor(page)
      .getByRole("button", { name: "Save as new Candidate" })
      .click();
    await expect(active(page).getByLabel("Lineage")).toContainText("saved");

    await tool(page, "Alpha");
    await expect(inspector(page).getByRole("slider")).toHaveCount(0);
    await inspector(page)
      .getByRole("button", { name: "Remove background" })
      .click();
    await expect(applyCutout).toBeEnabled();
    await applyCutout.click();
    await expect(
      active(page).getByRole("status", { name: "Editor status" })
    ).toContainText(/Cutout applied · C-/u);
    const id = await editor(page).getAttribute("data-result-id");
    if (id === null) {
      throw new Error("Missing cutout Candidate");
    }
    const saved = PNG.sync.read(
      readFileSync(resolve(folder, "assets", id, "result.png"))
    );
    for (let y = 0; y < 64; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        expect(saved.data[(y * 64 + x) * 4 + 3], `alpha at ${x},${y}`).toBe(
          inBody(x, y) ? 255 : 0
        );
      }
    }
  } finally {
    await closeApp(app);
  }
});

/** Imports a sprite into a new Project and opens Cutout on it. */
async function openCutout(
  session: Awaited<ReturnType<typeof launchApp>>,
  sprite: PNG
) {
  const { page } = session;
  const path = resolve(session.root, "sprite.png");
  writeFileSync(path, PNG.sync.write(sprite));
  await session.pickPath(session.projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Soft edge");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await session.pickPath(path);
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  await activate(page.getByRole("button", { name: "Import and edit" }));
  await expect(editor(page)).toBeVisible();
  await tool(page, "Cutout");
}

const inSoftBody = (x: number, y: number, margin = 0) =>
  Math.min(x, y) >= 200 - margin && Math.max(x, y) < 400 + margin;
const inHole = (x: number, y: number) =>
  Math.min(x, y) >= 250 && Math.max(x, y) < 300;

test("a soft-edged sprite on white separates at once and its enclosed background goes on request", async () => {
  const session = await launchApp();
  try {
    const { page } = session;
    const size = 600;
    const sprite = new PNG({ width: size, height: size });
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        let gray = 255;
        if (inSoftBody(x, y) && !inHole(x, y)) {
          gray = 30;
        } else if (inSoftBody(x, y, 1) && !inHole(x, y)) {
          gray = 246;
        } else if (x === 17 && y === 0) {
          gray = 254;
        } else if (x === 404 && y === 300) {
          gray = 241;
        }
        sprite.data.set([gray, gray, gray, 255], (y * size + x) * 4);
      }
    }
    await openCutout(session, sprite);

    const distance = inspector(page).getByRole("textbox", {
      name: "Color distance",
    });
    const apply = inspector(page).getByRole("button", { name: "Apply cutout" });
    const alert = inspector(page).getByRole("alert");
    await expect(distance).toHaveValue("16");
    await expect(apply).toBeEnabled();

    // Each refusal names its cause and a step that works.
    await distance.fill("0");
    await expect(alert).toContainText("Color distance 16 covers all of it");
    await inspector(page)
      .getByRole("button", { name: "Use distance 16" })
      .click();
    await expect(apply).toBeEnabled();
    await distance.fill("1");
    await expect(alert).toContainText("Color distance 16 leaves fewer");
    await inspector(page)
      .getByRole("button", { name: "Use distance 16" })
      .click();
    await expect(apply).toBeEnabled();
    await distance.fill("255");
    await expect(alert).toContainText("also removes the art");
    await inspector(page)
      .getByRole("button", { name: "Use distance 16" })
      .click();
    await expect(apply).toBeEnabled();

    const enclosed = inspector(page).getByRole("switch", {
      name: /1 enclosed area has the background color/u,
    });
    await expect(enclosed).not.toBeChecked();

    // Left in place, the area stays named and one step away.
    await apply.click();
    await expect(active(page).getByLabel("Lineage")).toContainText(
      "Cutout · 1 enclosed area kept"
    );
    await expect(
      inspector(page).getByText("1 enclosed area kept", { exact: true })
    ).toBeVisible();
    // Every edge is hard, so Alpha has nothing to adjust.
    await expect(
      inspector(page).getByRole("button", { name: "Adjust alpha" })
    ).toHaveCount(0);

    // A later step still names the area, and one press returns to the choice.
    await tool(page, "Grid");
    await inspector(page).getByRole("button", { name: "Apply grid" }).click();
    await expect(active(page).getByLabel("Lineage")).toContainText(
      "Grid 64×64"
    );
    await tool(page, "Inspect");
    const checks = inspector(page).getByRole("list", { name: "Checks" });
    await expect(checks).toContainText("1 enclosed area left");
    await checks
      .getByRole("button", { name: /Review/u })
      .first()
      .click();
    await expect(
      inspector(page).getByText("1 enclosed area left", { exact: true })
    ).toBeVisible();
    await inspector(page)
      .getByRole("button", { name: "Go back before Cutout" })
      .click();
    await expect(enclosed).not.toBeChecked();
    await enclosed.press("Space");
    await expect(enclosed).toBeChecked();
    await expect(enclosed).toBeFocused();
    await expect(apply).toBeEnabled();
    await apply.click();
    await expect(
      active(page).getByRole("status", { name: "Editor status" })
    ).toContainText(/Cutout applied · C-/u);
    const id = await editor(page).getAttribute("data-result-id");
    const saved = PNG.sync.read(
      readFileSync(
        resolve(session.projectFolder, "assets", id ?? "", "result.png")
      )
    );
    const wrong: string[] = [];
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const alpha = inSoftBody(x, y) && !inHole(x, y) ? 255 : 0;
        if (saved.data[(y * size + x) * 4 + 3] !== alpha) {
          wrong.push(`${x},${y}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  } finally {
    await session.close();
  }
});

const inSmallBody = (x: number, y: number) =>
  Math.min(x, y) >= 16 && Math.max(x, y) < 48;
const inSmallHole = (x: number, y: number) =>
  Math.min(x, y) >= 28 && Math.max(x, y) < 36;
const inDot = (x: number, y: number) =>
  Math.min(x, y) > 3 && Math.max(x, y) < 7;

test("agreeing to remove a separate piece survives the enclosed area choice", async () => {
  const session = await launchApp();
  try {
    const { page } = session;
    const size = 64;
    const sprite = new PNG({ width: size, height: size });
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const art = (inSmallBody(x, y) && !inSmallHole(x, y)) || inDot(x, y);
        const gray = art ? 30 : 255;
        sprite.data.set([gray, gray, gray, 255], (y * size + x) * 4);
      }
    }
    await openCutout(session, sprite);

    const apply = inspector(page).getByRole("button", { name: "Apply cutout" });
    const remove = inspector(page).getByRole("button", {
      name: "Remove this piece",
    });
    await remove.click();
    await expect(apply).toBeEnabled();
    await inspector(page)
      .getByRole("switch", { name: /1 enclosed area/u })
      .press("Space");
    await expect(apply).toBeEnabled();
    await expect(remove).toHaveCount(0);
    await apply.click();
    await expect(
      active(page).getByRole("status", { name: "Editor status" })
    ).toContainText(/Cutout applied · C-/u);
    const id = await editor(page).getAttribute("data-result-id");
    const saved = PNG.sync.read(
      readFileSync(
        resolve(session.projectFolder, "assets", id ?? "", "result.png")
      )
    );
    const alpha = (x: number, y: number) => saved.data[(y * size + x) * 4 + 3];
    expect([alpha(5, 5), alpha(32, 32), alpha(20, 20)]).toEqual([0, 0, 255]);
  } finally {
    await session.close();
  }
});
