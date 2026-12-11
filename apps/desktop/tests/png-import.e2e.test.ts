import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { AxeBuilder } from "@axe-core/playwright";
import { test, expect, _electron as electron } from "@playwright/test";

import importExamples from "../../../packages/contracts/tests/fixtures/png-import.json" with { type: "json" };

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/populated-project/assets/knight/source.png"
);

test("native-selected PNG stays a pending candidate offline after moving the external file", async () => {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const root = test.info().outputPath("fixture");
  const folder = resolve(root, "project");
  mkdirSync(folder, { recursive: true });
  const fakeBin = resolve(root, "bin");
  mkdirSync(fakeBin);
  const providerMarker = resolve(root, "provider-called");
  writeFileSync(
    resolve(fakeBin, "codex"),
    '#!/bin/sh\ntouch "$PROVIDER_MARKER"\nexit 1\n',
    { mode: 0o755 }
  );
  const original = readFileSync(fixture);
  const external = resolve(root, "fern.PNG");
  const invalid = resolve(root, "invalid.png");
  writeFileSync(external, original);
  writeFileSync(invalid, "Not a PNG.");
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${fakeBin}:${env.PATH ?? "/usr/bin:/bin"}`;
  env.PROVIDER_MARKER = providerMarker;
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const desktopApp = await electron.launch(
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
    const page = await desktopApp.firstWindow();
    await page.context().setOffline(true);
    expect(await page.evaluate(() => navigator.onLine)).toBeFalsy();
    await desktopApp.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [filePath] });
    }, folder);
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Offline art");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    const create = page.getByRole("button", { name: "Create Project" });
    await expect(create).toBeEnabled();
    await create.press("Enter");
    await expect(page.getByText("Project open")).toBeVisible();
    const importButton = page.getByRole("button", { name: "Import PNG" });

    await desktopApp.evaluate(({ dialog }) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: true, filePaths: [] });
    });
    await importButton.press("Enter");
    await expect(importButton).toBeEnabled();
    await expect(page.getByText("No imported candidates yet.")).toBeVisible();

    await desktopApp.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [filePath] });
    }, invalid);
    await importButton.press("Enter");
    await expect(page.getByRole("alert")).toContainText("Choose a valid PNG.");
    await expect(page.getByText("No imported candidates yet.")).toBeVisible();
    expect(existsSync(resolve(folder, "assets"))).toBeFalsy();

    await desktopApp.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [filePath] });
    }, external);
    await importButton.press("Enter");
    await expect(page.getByText("Pending approval")).toBeVisible();
    await page.getByText("Source details", { exact: true }).click();
    await expect(page.getByText(external, { exact: true })).toBeVisible();
    await expect(page.getByText("2 × 2 px")).toBeVisible();
    const preview = page.getByRole("img", { name: "Imported source preview" });
    await expect(preview).toBeVisible();
    const previewPixels = async () =>
      await preview.evaluate((image: HTMLImageElement) => {
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d");
        if (!context || canvas.width !== 2 || canvas.height !== 2) {
          return null;
        }
        context.drawImage(image, 0, 0);
        return [...context.getImageData(0, 0, 2, 2).data];
      });
    await expect.poll(previewPixels).toEqual(importExamples.preview.rgba);
    await page
      .getByRole("tab", { name: "Generate & Jobs", exact: true })
      .click();
    await expect(page.getByText("No generation jobs yet.")).toBeVisible();
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    expect(readFileSync(external)).toEqual(original);
    const entries = readdirSync(resolve(folder, "assets"));
    expect(entries).toHaveLength(1);
    const [id] = entries;
    if (id === undefined) {
      throw new Error("Imported Candidate directory not found");
    }
    const sourcePath = resolve(folder, "assets", id, "source.png");
    const recordPath = resolve(folder, "assets", id, "source.generation.json");
    const bytes = readFileSync(recordPath);
    expect(readFileSync(sourcePath)).toEqual(original);
    await expect(page.getByText(id, { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Close Project" }).press("Enter");
    await expect(page.getByText("No folder selected")).toBeVisible();
    renameSync(external, resolve(root, "moved.png"));
    // Reload the closed workspace before reopening: no list or preview cache
    // from the original renderer/QueryClient can satisfy this assertion.
    await page.reload();
    await page.context().setOffline(true);
    expect(await page.evaluate(() => navigator.onLine)).toBeFalsy();
    await expect(page.getByText("No folder selected")).toBeVisible();
    await desktopApp.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [filePath] });
    }, folder);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await expect(page.getByText("1 saved result recovered")).toBeVisible();
    await page.getByRole("button", { name: `Open candidate ${id}` }).click();
    await page.getByText("Source details", { exact: true }).click();
    await expect(page.getByText("Pending approval")).toBeVisible();
    await expect(page.getByText(id, { exact: true })).toBeVisible();
    await expect(preview).toBeVisible();
    await expect.poll(previewPixels).toEqual(importExamples.preview.rgba);
    await page
      .getByRole("tab", { name: "Generate & Jobs", exact: true })
      .click();
    await expect(page.getByText("No generation jobs yet.")).toBeVisible();
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    expect(readFileSync(sourcePath)).toEqual(original);
    expect(readFileSync(recordPath)).toEqual(bytes);
    expect(existsSync(providerMarker)).toBeFalsy();
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .analyze();
    expect(accessibility.violations).toEqual([]);
    // Importing from another Library section must enter just the new editor,
    // even when a previous Candidate is already saved.
    const sections = page.getByRole("tablist", { name: "Library sections" });
    await sections.getByRole("tab", { name: "Inspect PNG" }).click();
    await expect(
      page.getByRole("button", { name: "Open exported PNG" })
    ).toBeVisible();
    await desktopApp.evaluate(
      ({ dialog }, filePath) => {
        dialog.showOpenDialog = async () =>
          await Promise.resolve({ canceled: false, filePaths: [filePath] });
      },
      resolve(
        import.meta.dirname,
        "../../../crates/core/tests/fixtures/background-transparency/knight-opaque.png"
      )
    );
    await importButton.press("Enter");
    await expect(
      page.getByRole("region", { name: "Selected candidate" })
    ).toHaveCount(1);
    await expect(
      page.getByRole("region", { name: "Background and alpha" })
    ).toHaveCount(1);
    await expect(
      page.getByRole("img", { name: "Candidate thumbnail" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Open exported PNG" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("textbox", { name: "Background color (hex)" })
    ).toBeVisible();
    await expect(page.getByText("32 × 32 px", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Correct pixel grid" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("combobox", { name: "Palette for lock" })
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Back to candidates" }).click();
    await expect(
      page.getByRole("button", { name: /^Open candidate /u })
    ).toHaveCount(2);
    await expect(
      page.getByRole("region", { name: "Background and alpha" })
    ).toHaveCount(0);
    await page.getByRole("button", { name: `Open candidate ${id}` }).click();
    await expect(page.getByText("2 × 2 px", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Selected candidate" })
    ).toHaveCount(1);
  } finally {
    await desktopApp.close();
  }
});
