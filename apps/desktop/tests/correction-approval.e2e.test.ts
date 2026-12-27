import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { userInfo } from "node:os";
import { resolve } from "node:path";

import { expect, _electron as electron } from "@playwright/test";
import type { Page } from "@playwright/test";

import { activate } from "../../../.claude/skills/verify-gameartcraft/harness";
import { captureApproval } from "./approval-evidence";
import { createPalette, onlyPaletteId } from "./art-direction-helpers";
import { closeApp, test } from "./close-app";
import { offlineCodexEnvironment } from "./offline-codex-environment";

const fixture = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures/pixel-grid-soft.png"
);

const imageEditor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
/** The subtitle of the open editor, e.g. "Active Revision". */
const revisionState = (page: Page, text: string) =>
  page
    .locator(".editor-tool-mount:not([hidden]) .editor-title")
    .getByText(new RegExp(`^${text}`, "u"));
const inspector = (page: Page) =>
  page.locator(".editor-tool-mount:not([hidden]) .editor-inspector");
const chooseTool = async (page: Page, name: string) => {
  await imageEditor(page)
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true })
    .click();
};
/** Prepares a manual pixel grid with the given target, pitch and phase. */
const applyManualGrid = async (
  page: Page,
  settings: {
    width: string;
    height: string;
    pitch: readonly [string, string];
    phase: readonly [string, string];
    paletteId?: string;
    guideRevisionId?: string;
  }
) => {
  await chooseTool(page, "Grid");
  const panel = inspector(page);
  await panel.getByRole("button", { name: "W×H" }).click();
  await panel.getByLabel("Target width").fill(settings.width);
  await panel.getByLabel("Target height").fill(settings.height);
  await panel.getByLabel("Grid pitch X").fill(settings.pitch[0]);
  await panel.getByLabel("Grid pitch Y").fill(settings.pitch[1]);
  await panel.getByLabel("Grid phase X").fill(settings.phase[0]);
  await panel.getByLabel("Grid phase Y").fill(settings.phase[1]);
  if (settings.paletteId !== undefined) {
    await panel.getByLabel("Grid palette").selectOption(settings.paletteId);
  }
  if (settings.guideRevisionId !== undefined) {
    await panel
      .getByLabel("Logical grid guide")
      .selectOption(settings.guideRevisionId);
  }
  const apply = panel.getByRole("button", { name: /^Apply /u });
  await expect(apply).toBeEnabled({ timeout: 20_000 });
  await apply.click();
  await expect(
    page
      .locator(".editor-tool-mount:not([hidden])")
      .getByLabel("Lineage")
      .getByText(`grid ${settings.width}×${settings.height} · saved`)
  ).toBeVisible({ timeout: 20_000 });
};
/** Decodes an image URL into its RGBA bytes. */
const decodePixels = async (page: Page, src: string | null) =>
  await page.evaluate(async (url) => {
    if (url === null) {
      throw new Error("Missing PNG");
    }
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    if (context === null) {
      throw new Error("Missing Canvas 2D");
    }
    context.drawImage(image, 0, 0);
    return {
      width: image.width,
      height: image.height,
      pixels: [...context.getImageData(0, 0, image.width, image.height).data],
    };
  }, src);

async function launchCorrectionApp() {
  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron binary path is unavailable");
  }
  const folder = test.info().outputPath("project");
  mkdirSync(folder, { recursive: true });
  const env = offlineCodexEnvironment(test.info().outputPath("bin"));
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

async function checkLargeRevision(pixelArt: boolean) {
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
    let importPath = fixture;
    if (pixelArt) {
      await page
        .getByRole("tab", { name: "Art Direction", exact: true })
        .click();
      await createPalette(page, "Knight palette", ["#102030", "#ffa040"]);
      await page.getByRole("tab", { name: "Library", exact: true }).click();
    } else {
      importPath = test.info().outputPath("wide.png");
      const png = await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 5000;
        canvas.height = 1000;
        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Missing Canvas 2D");
        }
        context.fillStyle = "#102030";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = "#ffa040";
        context.fillRect(4999, 0, 1, 1);
        return canvas.toDataURL("image/png").split(",")[1];
      });
      if (!png) {
        throw new Error("Missing PNG");
      }
      writeFileSync(importPath, Buffer.from(png, "base64"));
    }
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, importPath);
    // Import stays disabled until the Library catalog is ready.
    const importPng = page.getByRole("button", { name: "Import PNG" }).first();
    await expect(importPng).toBeEnabled();
    await importPng.press("Enter");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    if (pixelArt) {
      const lineage = imageEditor(page)
        .locator(".editor-tool-mount:not([hidden])")
        .getByLabel("Lineage");
      await applyManualGrid(page, {
        width: "32",
        height: "32",
        pitch: ["4", "4"],
        phase: ["0", "0"],
      });
      await chooseTool(page, "Palette");
      await inspector(page)
        .getByRole("combobox", { name: "Palette" })
        .selectOption({ label: "Knight palette · 2 colors" });
      await inspector(page)
        .getByRole("button", { name: "Preview remap" })
        .click();
      await inspector(page)
        .getByRole("button", { name: "Apply remap", exact: true })
        .click();
      await expect(lineage).toContainText("Remap · Knight palette · saved");
      await applyManualGrid(page, {
        width: "32",
        height: "32",
        pitch: ["1", "1"],
        phase: ["0", "0"],
      });
      await chooseTool(page, "Eraser");
      const canvas = imageEditor(page).getByRole("img", {
        name: "Eraser draft canvas",
      });
      await expect(canvas).toHaveAttribute("data-interactive", "true");
      await canvas.click();
      await imageEditor(page)
        .getByRole("button", { name: "Save as new Candidate" })
        .click();
      await expect(lineage).toContainText("stroke erased · saved");
      await chooseTool(page, "Scale");
      const panel = inspector(page);
      const increase = panel.getByRole("button", { name: "Increase factor" });
      for (let step = 0; step < 3; step += 1) {
        // oxlint-disable-next-line no-await-in-loop -- Each click updates the same scale factor.
        await increase.click();
      }
      await panel.getByRole("button", { name: "Apply 5×" }).click();
      await expect(lineage).toContainText("5× scale · saved");
    }
    const approve = imageEditor(page).getByRole("button", {
      name: /^Keep C-/u,
    });
    await expect(approve).toBeEnabled();
    await approve.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Approve new Asset" });
    await dialog.getByLabel("Asset name").fill("Asset test");
    await dialog
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await expect(dialog.getByText("Approved", { exact: true })).toBeVisible();
    await dialog
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .press("Enter");
    await imageEditor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    const revision = page
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    const revisionEdit = revision.getByRole("button", { name: "Edit locally" });
    // The inspector enables local editing once the saved image has loaded.
    await expect(revisionEdit).toBeEnabled();
    await revisionEdit.press("Enter");
    // The approved Revision opens read-only in the image editor; 1:1 shows
    // its native pixels without changing the output size.
    const viewer = imageEditor(page);
    await expect(
      viewer.getByRole("status", { name: "Editor status" })
    ).toContainText("Viewing approved Revision R1");
    await expect(viewer.getByLabel("Lineage")).toContainText(
      pixelArt ? "actual · 160×160" : "actual · 5000×1000"
    );
    const starting = viewer.getByRole("img", { name: /\/ R1 result$/u });
    await expect(starting).toBeVisible();
    await viewer.getByRole("button", { name: "1:1" }).click();
    await expect(viewer.getByRole("button", { name: "1:1" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(
      viewer.getByRole("status", { name: "Editor status" })
    ).toContainText("Actual size · 1:1");
    await expect(starting).toHaveAttribute("width", pixelArt ? "160" : "5000");
    await expect(starting).toHaveAttribute("height", pixelArt ? "160" : "1000");
    if (!pixelArt) {
      await expect
        .poll(
          async () =>
            await starting.evaluate((canvas: HTMLCanvasElement) => ({
              width: canvas.getBoundingClientRect().width * devicePixelRatio,
              edge: [
                ...(canvas.getContext("2d")?.getImageData(4999, 0, 1, 1).data ??
                  []),
              ],
            }))
        )
        .toEqual({ width: expect.closeTo(5000, 4), edge: [255, 160, 64, 255] });
    }
    if (pixelArt) {
      const tools = viewer.getByRole("toolbar", { name: "Editor tools" });
      await expect(
        tools.getByRole("button", { name: "Palette", exact: true })
      ).toBeVisible();
      await expect(
        tools.getByRole("button", { name: "HD size", exact: true })
      ).toHaveCount(0);
    }
  } finally {
    await closeApp(app);
  }
}

test("opens a large approved Revision at 1:1 in the image editor", async () => {
  await checkLargeRevision(false);
});

test("remaps a grid Candidate, scales after cleanup, and reopens the pixel art Revision", async () => {
  await checkLargeRevision(true);
});

test("offline correction keeps the earlier Revision active until approval succeeds", async () => {
  test.setTimeout(90_000);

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
    // Import stays disabled until the Library catalog is ready.
    await expect(
      page.getByRole("button", { name: "Import PNG" }).first()
    ).toBeEnabled();
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("spinbutton", { name: "Target width" }).fill("32");
    await page.getByRole("spinbutton", { name: "Target height" }).fill("32");
    await page.getByRole("button", { name: "Import and edit" }).press("Enter");
    await expect(imageEditor(page)).toBeVisible();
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

    await applyManualGrid(page, {
      width: "32",
      height: "32",
      pitch: ["4", "5"],
      phase: ["0.5", "1"],
      paletteId,
    });
    await imageEditor(page)
      .getByRole("button", { name: /^Keep C-/u })
      .press("Enter");
    const initial = page.getByRole("dialog", { name: "Approve new Asset" });
    await initial.getByLabel("Asset name").fill("Asset test");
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
    const expected = await decodePixels(page, previousPng);
    const beforeDirs = readdirSync(resolve(folder, "assets"));
    const firstEdit = first.getByRole("button", { name: "Edit locally" });
    // The inspector enables local editing once the saved image has loaded.
    await expect(firstEdit).toBeEnabled();
    await firstEdit.press("Enter");
    // The approved Revision opens read-only; its native pixels are shown at
    // 1:1 before any local edit starts a new Candidate.
    const editor = imageEditor(page);
    await expect(
      editor.getByRole("status", { name: "Editor status" })
    ).toContainText("Viewing approved Revision R1");
    const starting = editor.getByRole("img", { name: /\/ R1 result$/u });
    await expect(starting).toBeVisible();
    await editor.getByRole("button", { name: "1:1" }).click();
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
      .toEqual(expected.pixels);
    await editor
      .getByRole("toolbar", { name: "Zoom" })
      .getByRole("button", { name: "Fit" })
      .click();

    // The Grid tool starts from the Revision's own grid recipe; re-applying
    // it unchanged saves a Candidate with the approved pixels.
    await chooseTool(page, "Grid");
    const grid = inspector(page);
    await expect(
      grid
        .getByRole("group", { name: "Target size" })
        .getByRole("button", { name: "32", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(grid.getByLabel("Grid pitch X")).toHaveValue("4.0");
    await expect(grid.getByLabel("Grid pitch Y")).toHaveValue("5.0");
    await expect(grid.getByLabel("Grid phase X")).toHaveValue("0.5");
    await expect(grid.getByLabel("Grid phase Y")).toHaveValue("1");
    await expect(
      grid.getByLabel("Grid palette").locator("option:checked")
    ).toHaveText("Keep Knight palette lock");
    const reapply = grid.getByRole("button", { name: "Apply 4.0" });
    await expect(reapply).toBeEnabled({ timeout: 20_000 });
    await reapply.click();
    await expect(
      page
        .locator(".editor-tool-mount:not([hidden])")
        .getByLabel("Lineage")
        .getByText("grid 32×32 · saved")
    ).toBeVisible({ timeout: 20_000 });
    await editor.getByRole("button", { name: /^Keep C-/u }).press("Enter");
    const unchangedDialog = page.getByRole("dialog", {
      name: "Approve new Revision",
    });
    expect(
      await decodePixels(
        page,
        await unchangedDialog
          .getByRole("img", { name: "Candidate to approve" })
          .getAttribute("src")
      )
    ).toEqual(expected);
    await unchangedDialog
      .getByRole("button", { name: "Cancel" })
      .press("Enter");
    // A further grid correction re-prepares the approved Revision, not the
    // saved grid result.
    await applyManualGrid(page, {
      width: "64",
      height: "64",
      pitch: ["4", "4"],
      phase: ["0", "0"],
      guideRevisionId: revisionLabel.replace(/^Revision /u, ""),
    });
    const approve = editor.getByRole("button", { name: /^Keep C-/u });
    await approve.press("Enter");
    const correction = page.getByRole("dialog", {
      name: "Approve new Revision",
    });
    expect(
      await decodePixels(
        page,
        await correction
          .getByRole("img", { name: "Previous approved Revision" })
          .getAttribute("src")
      )
    ).toEqual(expected);
    await expect(correction.getByText("64 × 64 px")).toBeVisible();
    const prepared = await correction
      .getByRole("img", { name: "Candidate to approve" })
      .getAttribute("src");
    const preparedPixels = await decodePixels(page, prepared);
    expect(preparedPixels.width).toBe(64);
    await captureApproval(page, "correction-local");
    const pendingDirs = readdirSync(resolve(folder, "assets"));
    expect(pendingDirs).toHaveLength(beforeDirs.length + 2);
    const latestGrid = await editor.getAttribute("data-result-id");
    expect(latestGrid).toBeTruthy();
    const guideRecord: unknown = JSON.parse(
      readFileSync(
        resolve(folder, "assets", latestGrid ?? "", "result.generation.json"),
        "utf-8"
      )
    );
    expect(guideRecord).toMatchObject({
      local: {
        parameters: {
          guide: {
            logicalSize: { width: 32, height: 32 },
            revision: { revisionId: revisionLabel.replace(/^Revision /u, "") },
          },
        },
      },
    });
    await correction.getByRole("button", { name: "Cancel" }).press("Enter");
    await expect(revisionState(page, "Active Revision")).toBeVisible();
    await approve.press("Enter");
    // Windows chmod does not block creation of the Revision staging directory.
    // Restrict just this fresh test directory, without inheritance.
    const windows = process.platform === "win32";
    const account = userInfo().username;
    if (windows) {
      execFileSync("icacls.exe", [folder, "/deny", `${account}:(AD)`], {
        windowsHide: true,
      });
    } else {
      chmodSync(folder, 0o555);
    }
    try {
      await correction
        .getByRole("button", { name: "Approve new Revision" })
        .press("Enter");
      await expect(correction.getByRole("alert")).toContainText(
        "Could not save"
      );
      expect(readdirSync(resolve(folder, "assets"))).toEqual(pendingDirs);
      await captureApproval(page, "correction-local-failed", true);
      await expect(revisionState(page, "Active Revision")).toBeVisible();
    } finally {
      if (windows) {
        execFileSync("icacls.exe", [folder, "/remove:d", account], {
          windowsHide: true,
        });
      } else {
        chmodSync(folder, 0o755);
      }
    }
    await correction.getByRole("button", { name: "Retry save" }).press("Enter");
    await expect(revisionState(page, "Previous Revision")).toBeVisible();
    await expect(
      correction.getByText("Approved", { exact: true })
    ).toBeVisible();
    await captureApproval(page, "correction-local-saved");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    const active = page
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    await expect(active).toHaveCount(1);
    await expect(
      active.getByText(assetLabel ?? "", { exact: true })
    ).toBeVisible();
    expect(
      await decodePixels(
        page,
        await active
          .getByRole("img", { name: "Approved Revision preview" })
          .getAttribute("src")
      )
    ).toEqual(preparedPixels);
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
      page.getByRole("button", { name: "Generate 1 edit" })
    ).toBeDisabled();
  } finally {
    await closeApp(app);
  }
});
