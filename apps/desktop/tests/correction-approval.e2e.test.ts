import {
  chmodSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { test, expect, _electron as electron } from "@playwright/test";

import { createPalette, onlyPaletteId } from "./art-direction-helpers";

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/pixel-grid-soft.png"
);

async function launchCorrectionApp() {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const folder = test.info().outputPath("project");
  mkdirSync(folder, { recursive: true });
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  // The existing correction regression is also offline; never let its
  // startup connection diagnostics locate a real account or provider.
  const bin = test.info().outputPath("bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(resolve(bin, "codex"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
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
  return { app, folder };
}

test("opens a large approved Revision at 1:1 in the pixel grid editor", async () => {
  const { app, folder } = await launchCorrectionApp();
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
      .fill("Large Revision");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    const create = page.getByRole("button", { name: "Create Project" });
    await expect(create).toBeEnabled();
    await create.press("Enter");
    await app.evaluate(
      ({ dialog }, path) => {
        dialog.showOpenDialog = async () =>
          await Promise.resolve({ canceled: false, filePaths: [path] });
      },
      resolve(import.meta.dirname, "fixtures/art-direction/knight.asset.png")
    );
    await page.getByRole("button", { name: "Import PNG" }).press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await page.getByRole("button", { name: "Review original" }).press("Enter");
    const dialog = page.getByRole("dialog", { name: "Approve new Asset" });
    await dialog
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(dialog.getByText("Approved", { exact: true })).toBeVisible();
    await dialog
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .press("Enter");
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    const revision = page
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    await revision.getByRole("button", { name: "Edit locally" }).press("Enter");
    const viewer = revision.getByRole("group", {
      name: "Approved Revision starting preview",
    });
    await expect(
      viewer.getByRole("img", { name: "Editor starting approved Revision" })
    ).toBeVisible();
    await expect(viewer.getByText("Actual Size 336 × 384 px")).toBeVisible();
    await expect(viewer.getByRole("button", { name: "1:1" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  } finally {
    await app.close();
  }
});

test("offline correction keeps the earlier Revision active until approval succeeds", async () => {
  const { app, folder } = await launchCorrectionApp();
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
    await page.getByRole("textbox", { name: "Project name" }).fill("Knight");
    await page.getByRole("button", { name: "Choose folder" }).press("Enter");
    const create = page.getByRole("button", { name: "Create Project" });
    await expect(create).toBeEnabled();
    await create.press("Enter");
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await createPalette(page, "Knight palette", ["#102030", "#ffa040"]);
    const paletteId = onlyPaletteId(folder);
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, fixture);
    await page.getByRole("button", { name: "Import PNG" }).press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(
      page.getByRole("img", { name: "Imported source preview" })
    ).toBeVisible();
    const [source] = readdirSync(resolve(folder, "assets"));
    if (source === undefined) {
      throw new Error("Missing imported Source");
    }
    const sourcePath = resolve(folder, "assets", source, "source.png");
    const sourceRecord = resolve(
      folder,
      "assets",
      source,
      "source.generation.json"
    );
    const sourceBytes = readFileSync(sourcePath);
    const sourceRecordBytes = readFileSync(sourceRecord);

    await page.getByRole("tab", { name: "Pixel grid", exact: true }).click();
    await page
      .getByRole("button", { name: "Correct pixel grid" })
      .press("Enter");
    const importedEditor = page.getByRole("region", { name: "Pixel grid" });
    await expect(
      importedEditor.getByRole("img", { name: "Source grid overlay" })
    ).toBeVisible();
    await importedEditor
      .getByRole("checkbox", { name: "Manual grid" })
      .press("Space");
    await importedEditor.getByLabel("Target width").fill("32");
    await importedEditor.getByLabel("Target height").fill("32");
    await importedEditor.getByLabel("Grid pitch X").fill("4");
    await importedEditor.getByLabel("Grid pitch Y").fill("5");
    await importedEditor.getByLabel("Grid phase X").fill("0.5");
    await importedEditor.getByLabel("Grid phase Y").fill("1");
    await importedEditor.getByLabel("Aspect fit").selectOption("crop");
    await importedEditor.getByLabel("Grid palette").selectOption(paletteId);
    await importedEditor.getByLabel("Alpha threshold (optional)").fill("100");
    await importedEditor
      .getByRole("button", { name: "Apply grid correction" })
      .press("Enter");
    await importedEditor
      .getByRole("button", { name: "Review approval" })
      .press("Enter");
    const initial = page.getByRole("dialog", { name: "Approve new Asset" });
    await initial
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(initial.getByText("Approved", { exact: true })).toBeVisible();
    await initial
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .press("Enter");
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    const previous = page
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    await expect(previous).toHaveCount(1);
    const revisionLabel = await previous.getAttribute("aria-label");
    if (revisionLabel === null) {
      throw new Error("Missing Revision identity");
    }
    const assetLabel = await previous.getByText(/^Asset /u).textContent();
    const first = page.getByRole("article", {
      name: revisionLabel,
      exact: true,
    });
    const previousPng = await first
      .getByRole("img", { name: "Approved Revision preview" })
      .getAttribute("src");
    const beforeDirs = readdirSync(resolve(folder, "assets"));
    await first.getByRole("button", { name: "Edit locally" }).press("Enter");
    const editor = first.getByRole("region", { name: "Pixel grid" });
    await expect(
      editor.getByRole("img", { name: "Source grid overlay" })
    ).toBeVisible();
    await expect(editor.getByLabel("Target width")).toHaveValue("32");
    await expect(editor.getByLabel("Target height")).toHaveValue("32");
    await expect(
      editor.getByRole("checkbox", { name: "Manual grid" })
    ).toBeChecked();
    await expect(editor.getByLabel("Grid pitch X")).toHaveValue("4");
    await expect(editor.getByLabel("Grid pitch Y")).toHaveValue("5");
    await expect(editor.getByLabel("Grid phase X")).toHaveValue("0.5");
    await expect(editor.getByLabel("Grid phase Y")).toHaveValue("1");
    await expect(editor.getByLabel("Aspect fit")).toHaveValue("crop");
    await expect(
      editor.getByLabel("Grid palette").locator("option:checked")
    ).toHaveText("Keep Knight palette lock");
    await expect(editor.getByLabel("Alpha threshold (optional)")).toHaveValue(
      "100"
    );
    const starting = editor.getByRole("img", {
      name: "Editor starting approved Revision",
    });
    await expect(starting).toBeVisible();
    const expectedPixels = await page.evaluate(async (src) => {
      if (src === null) {
        throw new Error("Missing approved PNG");
      }
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      if (context === null) {
        throw new Error("Missing Canvas 2D");
      }
      context.drawImage(image, 0, 0);
      return [...context.getImageData(0, 0, image.width, image.height).data];
    }, previousPng);
    await expect
      .poll(
        async () =>
          await starting.evaluate((canvas) => {
            if (!(canvas instanceof HTMLCanvasElement)) {
              throw new TypeError("Missing starting Canvas");
            }
            return [
              ...(canvas.getContext("2d")?.getImageData(0, 0, 32, 32).data ??
                []),
            ];
          })
      )
      .toEqual(expectedPixels);
    await editor
      .getByRole("button", { name: "Apply grid correction" })
      .press("Enter");
    const untouched = editor
      .getByRole("figure")
      .filter({ hasText: "Target Size 32 × 32 px" });
    await untouched
      .getByRole("button", { name: "Review approval" })
      .press("Enter");
    const unchangedDialog = page.getByRole("dialog", {
      name: "Approve new Revision",
    });
    await expect(
      unchangedDialog.getByRole("img", { name: "Candidate to approve" })
    ).toHaveAttribute("src", previousPng ?? "");
    await unchangedDialog
      .getByRole("button", { name: "Cancel" })
      .press("Enter");
    await editor.getByLabel("Target width").fill("64");
    await editor.getByLabel("Target height").fill("64");
    await editor.getByLabel("Grid pitch X").fill("4");
    await editor.getByLabel("Grid pitch Y").fill("4");
    await editor.getByLabel("Grid phase X").fill("0");
    await editor.getByLabel("Grid phase Y").fill("0");
    await editor
      .getByRole("button", { name: "Apply grid correction" })
      .press("Enter");
    await expect(editor.getByText("Grid correction saved.")).toBeVisible();
    await expect(first.getByText("Active Revision")).toBeVisible();
    await editor
      .getByRole("figure")
      .filter({ hasText: "Target Size 64 × 64 px" })
      .getByRole("button", { name: "Review approval" })
      .press("Enter");
    const correction = page.getByRole("dialog", {
      name: "Approve new Revision",
    });
    await expect(
      correction.getByRole("img", { name: "Previous approved Revision" })
    ).toHaveAttribute("src", previousPng ?? "");
    await expect(correction.getByText("64 × 64 px")).toBeVisible();
    const prepared = await correction
      .getByRole("img", { name: "Candidate to approve" })
      .getAttribute("src");
    const pendingDirs = readdirSync(resolve(folder, "assets"));
    expect(pendingDirs).toHaveLength(beforeDirs.length + 2);
    await correction.getByRole("button", { name: "Cancel" }).press("Enter");
    await expect(first.getByText("Active Revision")).toBeVisible();
    await editor
      .getByRole("figure")
      .filter({ hasText: "Target Size 64 × 64 px" })
      .getByRole("button", { name: "Review approval" })
      .press("Enter");
    chmodSync(folder, 0o555);
    try {
      await correction
        .getByRole("button", { name: "Approve new Revision" })
        .press("Enter");
      await expect(correction.getByRole("alert")).toContainText(
        "Could not save"
      );
      expect(readdirSync(resolve(folder, "assets"))).toEqual(pendingDirs);
    } finally {
      chmodSync(folder, 0o755);
    }
    await correction
      .getByRole("button", { name: "Retry approval" })
      .press("Enter");
    await expect(
      first.getByText("Previous Revision", { exact: true })
    ).toBeVisible();
    await expect(
      first.getByRole("img", { name: "Approved Revision preview" })
    ).toHaveAttribute("src", previousPng ?? "");
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    const active = page
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    await expect(active).toHaveCount(1);
    await expect(
      active.getByText(assetLabel ?? "", { exact: true })
    ).toBeVisible();
    await expect(
      active.getByRole("img", { name: "Approved Revision preview" })
    ).toHaveAttribute("src", prepared ?? "");
    expect(readFileSync(sourcePath)).toEqual(sourceBytes);
    expect(readFileSync(sourceRecord)).toEqual(sourceRecordBytes);
    const activeLabel = await active.getAttribute("aria-label");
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
    await expect(
      page
        .getByRole("article", { name: activeLabel ?? "", exact: true })
        .getByText("Active Revision")
    ).toBeVisible();
    await page.getByRole("button", { name: /^Previous revisions/u }).click();
    await expect(
      page
        .getByRole("article", { name: revisionLabel, exact: true })
        .getByText("Previous Revision", { exact: true })
    ).toBeVisible();
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByRole("button", { name: "AI edit", exact: true }).click();
    await page
      .getByRole("combobox", { name: "Choose Source Revision" })
      .selectOption(revisionLabel.replace(/^Revision /u, ""));
    const compare = page.getByRole("region", { name: "AI Edit preview" });
    await expect(
      compare.getByRole("img", { name: "Approved Source Revision" })
    ).toHaveAttribute("src", previousPng ?? "");
    await expect(
      compare.getByRole("img", { name: "After · saved Revision" })
    ).toHaveAttribute("src", prepared ?? "");
    await expect(
      compare.getByText("Changed pixels", { exact: true })
    ).toHaveCount(0);
    await compare.getByRole("button", { name: "Flip", exact: true }).click();
    await expect(
      compare.getByRole("img", { name: "After · saved Revision" })
    ).toHaveCount(0);
    await compare
      .getByRole("button", { name: "Show after", exact: true })
      .press("Enter");
    await expect(
      compare.getByRole("img", { name: "After · saved Revision" })
    ).toBeVisible();
    await expect(
      compare.getByRole("img", { name: "Approved Source Revision" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Generate 4 edits" })
    ).toBeDisabled();
  } finally {
    await app.close();
  }
});
