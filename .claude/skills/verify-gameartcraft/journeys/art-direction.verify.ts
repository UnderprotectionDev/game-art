import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  createPalette,
  createProfile,
  expectSelectedPalette,
  onlyPaletteId,
  selectProfilePalette,
} from "../../../../apps/desktop/tests/art-direction-helpers";
import { jobStatus } from "../../../../apps/desktop/tests/jobs-ui-helpers";
import {
  activate,
  importAtSourceSize,
  launchApp,
  resize,
  test,
} from "../harness";
import type { Session } from "../harness";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);
const paletteName = "Ember 16";
const colors = [
  "#1a1010",
  "#342020",
  "#563232",
  "#784343",
  "#9a5454",
  "#bc6565",
  "#de7676",
  "#ff8787",
  "#100f1a",
  "#202034",
  "#323256",
  "#434378",
  "#54549a",
  "#6565bc",
  "#7676de",
  "#8787ff",
];

async function expectOpaquePaletteColors(page: Page, grid: Buffer) {
  const opaqueColors = await page.evaluate(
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
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const colorsSeen = new Set<string>();
      for (let offset = 0; offset < data.length; offset += 4) {
        if (data[offset + 3] === 255) {
          const hex = Array.from(data.slice(offset, offset + 3), (channel) =>
            channel.toString(16).padStart(2, "0")
          );
          colorsSeen.add(`#${hex.join("")}`);
        }
      }
      return [...colorsSeen];
    },
    [...grid]
  );
  expect(opaqueColors.length).toBeGreaterThan(0);
  expect(opaqueColors.filter((color) => !colors.includes(color))).toEqual([]);
}

async function createProjectPalette(s: Session) {
  const { page, projectFolder } = s;
  await s.pickPath(projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Ember");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
  await createPalette(page, paletteName, colors);
  await expectSelectedPalette(page, colors);
  const id = onlyPaletteId(projectFolder);
  const path = resolve(projectFolder, "palettes", `${id}.json`);
  expect(JSON.parse(readFileSync(path, "utf-8"))).toEqual({
    schemaVersion: 1,
    palette: { id, name: paletteName, colors },
  });
  s.note(
    `palettes/${id}.json recorded the named palette and all 16 colors in order.`
  );
  await s.capture("sixteen-color-palette-saved");
  return { id, path };
}

test("a saved palette survives reopening and its lock carries into the grid result", async () => {
  const s = await launchApp();
  try {
    const { page, projectFolder } = s;
    const { id: paletteId, path: palettePath } = await createProjectPalette(s);
    const paletteBytes = readFileSync(palettePath);
    const swatch = page
      .getByRole("list", { name: "Selected palette colors" })
      .getByRole("button")
      .first();
    await activate(swatch);
    await s.capture("saved-swatch-selected");
    await expect(
      page.getByText("Saved to project", { exact: true })
    ).toBeVisible();
    await activate(page.getByRole("button", { name: "Cancel", exact: true }));
    await activate(page.getByRole("button", { name: "Project switcher" }));
    await activate(page.getByRole("menuitem", { name: "Close Project" }));
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await s.pickPath(projectFolder);
    await activate(page.getByRole("button", { name: "Open Project" }));

    const fixture = resolve(fixtures, "pixel-grid-soft.png");
    await s.pickPath(fixture);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await activate(page.getByRole("button", { name: "Import and edit" }));
    const editor = page.getByRole("region", { name: "Image editor" });
    const dock = editor.getByRole("toolbar", { name: "Editor tools" });
    const active = editor.locator(".editor-tool-mount:not([hidden])");
    const panel = active.locator(".editor-inspector");
    await dock.getByRole("button", { name: "Palette", exact: true }).click();
    const assets = resolve(projectFolder, "assets");
    const [sourceId] = readdirSync(assets);
    if (!sourceId) {
      throw new Error("Imported Source directory is missing");
    }
    const select = panel.getByRole("combobox", { name: "Palette" });
    await select.selectOption({ label: "Ember 16 · 16 colors" });
    const swatches = panel
      .getByRole("list", { name: "Ember 16 colors" })
      .getByRole("listitem");
    await expect(swatches).toHaveCount(16);
    expect(
      await swatches.evaluateAll((items) =>
        items.map((item) => item.getAttribute("title"))
      )
    ).toEqual(colors.map((color) => color.toUpperCase()));
    const lock = panel.getByRole("switch", { name: /Palette Lock/u });
    await lock.click();
    await expect(lock).toBeChecked();
    await s.capture("saved-palette-selected-and-lock-enabled");
    await activate(panel.getByRole("button", { name: "Apply lock" }));
    await expect(
      active.getByText("Palette Lock · Ember 16 · saved")
    ).toBeVisible();
    await expect(lock).toBeChecked();
    const lockedId = await editor.getAttribute("data-result-id");
    if (lockedId === null || lockedId === "" || lockedId === sourceId) {
      throw new Error("Palette Lock did not publish a new Candidate");
    }
    const lockedPath = resolve(assets, lockedId, "result.png");
    const lockedBytes = readFileSync(lockedPath);
    expect(
      JSON.parse(
        readFileSync(
          resolve(assets, lockedId, "result.generation.json"),
          "utf-8"
        )
      )
    ).toMatchObject({
      kind: "local",
      local: {
        operation: "paletteLock",
        parameters: {
          inputResultId: sourceId,
          palette: { id: paletteId, name: paletteName, colors },
        },
      },
    });
    await expectOpaquePaletteColors(page, lockedBytes);
    expect(readFileSync(resolve(assets, sourceId, "source.png"))).toEqual(
      readFileSync(fixture)
    );
    expect(readFileSync(palettePath)).toEqual(paletteBytes);
    s.note(
      `Apply lock published assets/${lockedId}/result.png and its paletteLock sidecar separately from the Source. All opaque pixels used Ember 16. Source and palette bytes matched the originals.`
    );
    await s.capture("palette-lock-saved");

    await dock.getByRole("button", { name: "Grid", exact: true }).click();
    await expect(
      dock.getByRole("button", { name: "Grid", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(panel.getByLabel("Grid palette")).toBeVisible();
    await s.capture("grid-opened-from-locked-candidate");
    await expect(
      panel.getByLabel("Grid palette").locator("option:checked")
    ).toHaveText("Keep Ember 16 lock");
    await panel
      .getByRole("group", { name: "Target size" })
      .getByRole("button", { name: "32", exact: true })
      .click();
    await s.capture("grid-inherits-ember-lock");
    await activate(panel.getByRole("button", { name: "Apply grid" }));
    await expect(active.getByLabel("Lineage")).toContainText(
      /Grid 32×32 (?:· .*)?· saved/u
    );
    const gridId = await editor.getAttribute("data-result-id");
    if (
      gridId === null ||
      gridId === "" ||
      gridId === lockedId ||
      gridId === sourceId
    ) {
      throw new Error("Grid did not publish a separate Candidate");
    }
    const gridDir = resolve(assets, gridId);
    expect(
      JSON.parse(
        readFileSync(resolve(gridDir, "result.generation.json"), "utf-8")
      )
    ).toMatchObject({
      lineage: [lockedId],
      local: {
        operation: "pixelGrid",
        parameters: {
          inputResultId: lockedId,
          palette: { id: paletteId, name: paletteName, colors },
        },
      },
    });
    const grid = readFileSync(resolve(gridDir, "result.png"));
    await expectOpaquePaletteColors(page, grid);
    expect(readFileSync(resolve(assets, sourceId, "source.png"))).toEqual(
      readFileSync(fixture)
    );
    expect(readFileSync(lockedPath)).toEqual(lockedBytes);
    expect(readFileSync(palettePath)).toEqual(paletteBytes);
    s.note(
      `Grid sidecar in assets/${gridId}/ records the locked input and saved palette. Every opaque pixel decoded from its PNG used Ember 16. Source, locked PNG and palette were unchanged.`
    );
    await s.capture("grid-saved-with-locked-colors");
    await activate(active.getByRole("button", { name: /^Keep C-/u }));
    const approval = active.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Ember Knight");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await page
      .getByRole("button", { name: "Ember Knight", exact: true })
      .click();
    const output = resolve(s.root, "ember-locked-export.png");
    await s.saveTo(output);
    await activate(
      page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("button", { name: "Review export" })
    );
    const receipts = page.getByRole("region", { name: "PNG export" });
    await activate(
      receipts.getByRole("button", { name: "Export PNG", exact: true })
    );
    await expect(
      receipts.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    await expectOpaquePaletteColors(page, readFileSync(output));
    await s.capture("export-palette-lock");
  } finally {
    await s.close();
  }
});

async function addDamagedPalettes(s: Session) {
  const { page, projectFolder } = s;
  const files = [
    { path: `palettes/${randomUUID()}.json`, bytes: Buffer.from("{") },
    {
      path: `palettes/${randomUUID()}.json`,
      bytes: Buffer.from(
        JSON.stringify({ schemaVersion: 2, futureField: true })
      ),
    },
  ];
  await activate(page.getByRole("button", { name: "Project switcher" }));
  await activate(page.getByRole("menuitem", { name: "Close Project" }));
  await expect(
    page.getByRole("heading", { name: "Game Art Craft" })
  ).toBeVisible();
  for (const { path, bytes } of files) {
    writeFileSync(resolve(projectFolder, path), bytes);
  }
  await s.pickPath(projectFolder);
  await activate(page.getByRole("button", { name: "Open Project" }));
  await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
  const sidebar = page.getByRole("complementary", {
    name: "Art Direction records",
  });
  await resize(s.app, page, [850, 860]);
  const notice = sidebar.getByRole("status");
  await expect(notice).toContainText("2 palettes unavailable");
  await expect(notice).toContainText("Record file can't be read");
  await expect(notice).toContainText(
    "Saved by a newer version of GameArtCraft"
  );
  await expect(notice).toContainText("Files were left unchanged.");
  await Promise.all(
    files.map(async ({ path }) => {
      await expect(notice.getByText(path, { exact: true })).toBeVisible();
    })
  );
  expect(
    await sidebar.evaluate((node) => node.scrollWidth - node.clientWidth)
  ).toBe(0);
  await activate(sidebar.getByRole("button", { name: /No profile/u }));
  await activate(
    sidebar.getByRole("button", { name: /Select palette Ember 16/u })
  );
  await expectSelectedPalette(page, colors);
  await s.capture("damaged-palette-notice-and-healthy-selection");
  await resize(s.app, page, [1440, 860]);
  return files;
}

async function verifyGridWithSavedPalette(includeDamaged: boolean) {
  const s = await launchApp();
  try {
    const { page, projectFolder } = s;
    const { id: paletteId, path: palettePath } = await createProjectPalette(s);
    const paletteBytes = readFileSync(palettePath);
    const damagedFiles = includeDamaged ? await addDamagedPalettes(s) : [];
    const fixture = resolve(fixtures, "pixel-grid-soft.png");
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await s.pickPath(fixture);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "Custom" }).press("Enter");
    await page.getByRole("spinbutton", { name: "Sprite width" }).fill("32");
    await page.getByRole("spinbutton", { name: "Sprite height" }).fill("32");
    await activate(page.getByRole("button", { name: "Import and edit" }));
    const editor = page.getByRole("region", { name: "Image editor" });
    const active = editor.locator(".editor-tool-mount:not([hidden])");
    const panel = active.locator(".editor-inspector");
    const assets = resolve(projectFolder, "assets");
    const gridPalette = panel.getByLabel("Grid palette");
    await expect(gridPalette).toBeVisible();
    const sourceId = await editor.getAttribute("data-result-id");
    if (sourceId === null || sourceId === "") {
      throw new Error("Imported Source directory is missing");
    }
    await gridPalette.selectOption({ label: paletteName });
    await expect(gridPalette).toHaveValue(paletteId);
    await s.capture("saved-palette-selected-in-grid");
    await activate(panel.getByRole("button", { name: "Apply grid" }));
    await expect(active.getByLabel("Lineage")).toContainText(
      /Grid 32×32 (?:· .*)?· saved/u
    );
    const resultId = await editor.getAttribute("data-result-id");
    if (resultId === null || resultId === "" || resultId === sourceId) {
      throw new Error("Grid did not publish a separate Candidate");
    }
    const resultDir = resolve(assets, resultId);
    expect(
      JSON.parse(
        readFileSync(resolve(resultDir, "result.generation.json"), "utf-8")
      )
    ).toMatchObject({
      kind: "local",
      local: {
        operation: "pixelGrid",
        parameters: {
          inputResultId: sourceId,
          palette: { id: paletteId, name: paletteName, colors },
        },
      },
    });
    const grid = readFileSync(resolve(resultDir, "result.png"));
    await expectOpaquePaletteColors(page, grid);
    expect(readFileSync(resolve(assets, sourceId, "source.png"))).toEqual(
      readFileSync(fixture)
    );
    expect(readFileSync(palettePath)).toEqual(paletteBytes);
    s.note(
      `The 32 × 32 PNG in assets/${resultId}/ used Ember 16 for all opaque pixels. The grid sidecar recorded the saved palette and Source Candidate, and the Source and palette retained their bytes.`
    );
    for (const { path, bytes } of damagedFiles) {
      expect(readFileSync(resolve(projectFolder, path))).toEqual(bytes);
    }
    if (includeDamaged) {
      s.note(
        "The malformed and newer-version palette files retained their original bytes after Grid applied Ember 16."
      );
    }
    await s.capture("grid-saved-with-explicit-palette");
  } finally {
    await s.close();
  }
}

test("Grid applies a saved palette to the corrected PNG", async () => {
  await verifyGridWithSavedPalette(false);
});

test("Malformed and newer-version palettes leave a healthy palette selectable in Art Direction and Grid", async () => {
  await verifyGridWithSavedPalette(true);
});

test("a palette damaged after selection stops the editor instead of switching palettes", async () => {
  const s = await launchApp();
  try {
    const { page, projectFolder } = s;
    const { path: palettePath } = await createProjectPalette(s);
    const paletteBytes = readFileSync(palettePath);
    await createPalette(page, "Backup", ["#000000", "#FFFFFF"]);
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await s.pickPath(resolve(fixtures, "pixel-grid-soft.png"));
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await importAtSourceSize(page);
    const editor = page.getByRole("region", { name: "Image editor" });
    const dock = editor.getByRole("toolbar", { name: "Editor tools" });
    const panel = editor.locator(
      ".editor-tool-mount:not([hidden]) .editor-inspector"
    );
    const openTool = async (name: string) => {
      await dock.getByRole("button", { name, exact: true }).click();
    };
    const reopenWith = async (palette: Buffer | string, unapplied = false) => {
      await activate(page.getByRole("button", { name: "Project switcher" }));
      await activate(page.getByRole("menuitem", { name: "Close Project" }));
      if (unapplied) {
        await activate(
          page
            .getByRole("alertdialog", { name: "Leave without applying?" })
            .getByRole("button", { name: "Discard settings" })
        );
      }
      await expect(
        page.getByRole("heading", { name: "Game Art Craft" })
      ).toBeVisible();
      writeFileSync(palettePath, palette);
      await s.pickPath(projectFolder);
      await activate(page.getByRole("button", { name: "Open Project" }));
      await page.getByRole("tab", { name: "Library", exact: true }).click();
    };
    const select = panel.getByRole("combobox", { name: "Palette" });
    const alert = panel.getByRole("alert");
    const remap = panel.getByRole("button", { name: "Preview remap" });
    const ember = { label: "Ember 16 · 16 colors" };
    const backup = { label: "Backup · 2 colors" };
    await openTool("Palette");
    await select.selectOption(ember);
    await expect(remap).toBeEnabled();

    // Opening Grid reads the palettes again.
    writeFileSync(palettePath, "{");
    await openTool("Grid");
    await openTool("Palette");
    await expect(alert).toContainText("Selected Palette unavailable");
    await expect(
      editor.getByRole("status", { name: "Editor status" })
    ).toContainText("selected palette unavailable");
    await expect(select.locator("option:checked")).toHaveText(
      "Unavailable palette"
    );
    await expect(remap).toBeDisabled();
    await expect(
      panel.getByRole("button", { name: "Apply lock" })
    ).toBeDisabled();
    expect(readFileSync(palettePath, "utf-8")).toBe("{");
    await s.capture("selected-palette-damaged");
    await select.selectOption(backup);
    await expect(alert).toHaveCount(0);
    await expect(remap).toBeEnabled();

    // Damage between the choice and the preview stops the remap.
    await reopenWith(paletteBytes);
    await activate(page.getByRole("button", { name: "Open in Editor" }));
    await openTool("Palette");
    await select.selectOption(ember);
    await expect(remap).toBeEnabled();
    writeFileSync(palettePath, "{");
    await remap.click();
    const stageAlert = editor
      .getByRole("region", { name: "After image" })
      .getByRole("alert");
    await expect(stageAlert).toContainText("The saved palette is unavailable");
    await s.capture("palette-damaged-remap-stopped");
    await select.selectOption(backup);
    await expect(
      panel.getByRole("list", { name: "Backup colors" })
    ).toBeVisible();
    await expect(stageAlert).toHaveCount(0);

    // The Backup remap preview is not applied, so closing asks first.
    await expect(
      panel.getByRole("button", { name: "Apply remap" })
    ).toBeEnabled();

    // A result locked to the palette keeps naming it once its file is damaged.
    await reopenWith(paletteBytes, true);
    await activate(page.getByRole("button", { name: "Open in Editor" }));
    await openTool("Palette");
    await select.selectOption(ember);
    await panel.getByRole("switch", { name: /Palette Lock/u }).click();
    await panel.getByRole("button", { name: "Apply lock" }).click();
    await expect(
      editor
        .locator(".editor-tool-mount:not([hidden])")
        .getByText(/Palette Lock · Ember 16 · saved/u)
    ).toBeVisible();
    await activate(editor.getByRole("button", { name: /^Keep C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Locked gem");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await reopenWith("{");
    await page
      .getByRole("button", { name: "Locked gem", exact: true })
      .press("Space");
    await activate(
      page
        .getByRole("article")
        .filter({ hasText: "Active Revision" })
        .getByRole("button", { name: "Edit locally" })
    );
    await openTool("Palette");
    await expect(select.locator("option:checked")).toHaveText(ember.label);
    // Every color already matches, so there is nothing to remap.
    await expect(remap).toBeDisabled();
    await s.capture("locked-palette-damaged");
    // The damaged file is never used; another palette recovers the tool.
    await select.selectOption(backup);
    await expect(
      panel.getByRole("list", { name: "Backup colors" })
    ).toBeVisible();
    await expect(remap).toBeEnabled();
    await remap.click();
    await expect(
      panel.getByRole("button", { name: /^Apply/u }).first()
    ).toBeEnabled();
    expect(readFileSync(palettePath, "utf-8")).toBe("{");
    // An open preview would make quitting ask first.
    await panel.getByRole("button", { name: "Reset", exact: true }).click();
    s.note(
      "A damaged selected palette stopped lock and remap. Backup was used only after it was chosen."
    );
  } finally {
    await s.close();
  }
});

test("Alevli applies its art type and locked palette to one fake generation and Off omits the profile", async () => {
  const fakeImage = resolve(
    fixtures,
    "populated-project/assets/knight/source.png"
  );
  const s = await launchApp({ codex: "fake", fakeImage });
  try {
    const { page, projectFolder } = s;
    const { id: paletteId, path: palettePath } = await createProjectPalette(s);
    const paletteBytes = readFileSync(palettePath);
    const rules = "Warm outlines; strong silhouettes";
    await createProfile(page);
    await page.getByRole("textbox", { name: "Profile name" }).fill("Alevli");
    await page.getByRole("textbox", { name: "Style rules" }).fill(rules);
    await page.getByRole("button", { name: "Pixel art", exact: true }).click();
    await selectProfilePalette(page, paletteName);
    const lock = page.getByRole("switch", { name: "Profile Palette Lock" });
    await lock.press("Space");
    await expect(lock).toBeChecked();
    await activate(page.getByRole("button", { name: "Save profile" }));
    await expect(
      page.getByRole("button", { name: "Save profile" })
    ).toBeDisabled();
    const profilePath = resolve(projectFolder, "style-profile.json");
    await expect.poll(() => existsSync(profilePath)).toBe(true);
    const profileBytes = readFileSync(profilePath);
    expect(JSON.parse(profileBytes.toString("utf-8"))).toMatchObject({
      schemaVersion: 1,
      styleProfile: {
        name: "Alevli",
        rules,
        paletteId,
        paletteLock: true,
        artType: "pixelArt",
      },
    });
    s.note(
      "style-profile.json saved Alevli's rules, Pixel art selection and locked Ember 16 reference."
    );
    await s.capture("alevli-profile-saved");

    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    const choice = page.getByLabel("Style Profile for this job");
    const prompt = page.getByLabel("Prompt", { exact: true });
    const generate = page.getByRole("button", {
      name: /^Generate 1 candidate$/u,
    });
    await expect(choice).toHaveValue("");
    await page.getByRole("button", { name: "HD", exact: true }).click();
    await choice.selectOption({ label: "Alevli" });
    await expect(
      page.getByRole("button", { name: "Pixel art", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(lock).toBeChecked();
    await prompt.fill("Styled knight");
    await page.getByLabel("Candidate count (1–4)").fill("1");
    await s.capture("generation-with-alevli");
    await activate(generate);
    const jobs = page.getByRole("tab", { name: "Jobs", exact: true });
    await jobs.click();
    await page
      .getByRole("navigation", { name: "Generation jobs" })
      .getByRole("button", { name: /^All/u })
      .click();
    await expect(jobStatus(page, "Styled knight")).toHaveText("1 to review");
    await s.capture("styled-job-completed");
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await prompt.fill("Next HD scene");
    await choice.selectOption("");
    await page.getByRole("button", { name: "HD", exact: true }).click();
    await s.capture("previous-stage-and-new-hd-draft");
    await expect(page.getByLabel("Draft request")).toContainText(
      /HD.*Source size/u
    );
    // A saved style that stays off is said next to Generate.
    await expect(page.getByLabel("Draft request")).toContainText("Style off");
    await activate(
      page
        .getByLabel("Draft request")
        .getByRole("button", { name: "Use Alevli" })
    );
    await expect(page.getByLabel("Draft request")).toContainText(
      "Style Alevli"
    );
    await choice.selectOption("");
    await page.getByRole("button", { name: "HD", exact: true }).click();
    await expect(
      page.getByRole("region", { name: "Generation Jobs" })
    ).toContainText("Previous job");

    const assets = resolve(projectFolder, "assets");
    const [styledId] = readdirSync(assets);
    if (!styledId) {
      throw new Error("Styled Candidate directory is missing");
    }
    const styledDir = resolve(assets, styledId);
    const styledRecordPath = resolve(styledDir, "result.generation.json");
    const styledRecord = readFileSync(styledRecordPath);
    expect(JSON.parse(styledRecord.toString("utf-8"))).toMatchObject({
      generation: {
        paletteLockAlgorithmVersion: "1",
        requestedSettings: {
          artType: "pixelArt",
          candidateCount: 1,
          palette: { id: paletteId, colors },
          paletteLock: true,
          styleProfile: { name: "Alevli", rules },
        },
      },
    });
    expect(readFileSync(resolve(styledDir, "source.png"))).toEqual(
      readFileSync(fakeImage)
    );
    expect(readFileSync(resolve(styledDir, "result.png"))).not.toEqual(
      readFileSync(fakeImage)
    );
    s.note(
      `assets/${styledId}/ saved the fake Source byte-for-byte, a distinct locked result, and the profiled settings in result.generation.json.`
    );

    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await choice.selectOption("");
    await expect(choice).toHaveValue("");
    await expect(
      page.getByRole("button", { name: "HD", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await prompt.fill("Independent guardian");
    await s.capture("generation-with-profile-off");
    await activate(generate);
    await jobs.click();
    await page
      .getByRole("navigation", { name: "Generation jobs" })
      .getByRole("button", { name: /^All/u })
      .click();
    await expect(jobStatus(page, "Independent guardian")).toHaveText(
      "1 to review"
    );
    await expect(jobStatus(page, "Styled knight")).toHaveText("1 to review");
    const offId = readdirSync(assets).find((id) => id !== styledId);
    if (offId === undefined) {
      throw new Error("Off Candidate directory is missing");
    }
    const offDir = resolve(assets, offId);
    const offRecord: unknown = JSON.parse(
      readFileSync(resolve(offDir, "source.generation.json"), "utf-8")
    );
    expect(offRecord).toMatchObject({
      imagePath: `assets/${offId}/source.png`,
      generation: {
        sentReferences: [],
        requestedSettings: {
          artType: "hd",
          candidateCount: 1,
          grid: "none",
          targetSize: null,
          transparentBackground: true,
        },
      },
    });
    expect(offRecord).not.toHaveProperty(
      "generation.requestedSettings.styleProfile"
    );
    expect(offRecord).not.toHaveProperty(
      "generation.requestedSettings.palette"
    );
    expect(offRecord).not.toHaveProperty(
      "generation.requestedSettings.paletteLock"
    );
    expect(offRecord).not.toHaveProperty(
      "generation.paletteLockAlgorithmVersion"
    );
    expect(existsSync(resolve(offDir, "result.png"))).toBe(false);
    expect(readFileSync(resolve(offDir, "source.png"))).toEqual(
      readFileSync(fakeImage)
    );
    expect(readFileSync(styledRecordPath)).toEqual(styledRecord);
    expect(readFileSync(profilePath)).toEqual(profileBytes);
    expect(readFileSync(palettePath)).toEqual(paletteBytes);
    s.note(
      `assets/${offId}/source.generation.json recorded the independent HD settings without profile, palette or lock. Only the original fake PNG was published. The first job's record, profile and palette retained their bytes.`
    );
    await s.capture("both-generation-jobs-completed");
  } finally {
    await s.close();
  }
});

test("Generate keeps the selected reference readable at wide and narrow widths", async () => {
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    await createProjectPalette(s);
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    const approve = async (kind: string, size: number, name: string) => {
      await s.pickPath(
        resolve(
          fixtures,
          `background-transparency/real/${kind}/gradual-${size}.png`
        )
      );
      await activate(page.getByRole("button", { name: "Import PNG" }).first());
      await importAtSourceSize(page);
      const editor = page.getByRole("region", { name: "Image editor" });
      await activate(editor.getByRole("button", { name: /^Keep C-/u }));
      const dialog = page.getByRole("dialog", { name: "Approve new Asset" });
      await dialog.getByLabel("Asset name").fill(name);
      await activate(dialog.getByRole("button", { name: "Approve new Asset" }));
      const receipt = dialog.locator(".approval-receipt-revision");
      await expect(receipt).toBeVisible();
      const id = await receipt.getAttribute("title");
      if (id === null) {
        throw new Error("Missing approved Revision");
      }
      await activate(
        dialog.getByRole("button", { name: "Close", exact: true }).last()
      );
      await editor
        .getByRole("navigation", { name: "Editor location" })
        .getByRole("button", { name: "Library" })
        .click();
      return id;
    };
    await approve("knight", 32, "Forest Knight");
    const potionId = await approve("potion", 64, "Amber Potion");
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await createProfile(page);
    await page.getByRole("textbox", { name: "Profile name" }).fill("Woodland");
    await page
      .getByRole("textbox", { name: "Style rules" })
      .fill("Keep the silhouette readable");
    await activate(
      page.getByRole("button", { name: /Use Forest Knight.* as reference/u })
    );
    await activate(page.getByRole("button", { name: "Rename…", exact: true }));
    const rename = page.getByRole("dialog", { name: "Name this reference" });
    await expect(rename).toContainText("Done updates the draft");
    await rename
      .getByRole("textbox", { name: "Reference name" })
      .fill("Woodland Knight");
    await activate(rename.getByRole("button", { name: "Done", exact: true }));
    await expect(
      page.getByText("Unsaved changes", { exact: true })
    ).toBeVisible();
    await s.capture("reference-name-draft");
    await activate(page.getByRole("button", { name: "Save profile" }));
    await expect(
      page.getByRole("button", { name: "Save profile" })
    ).toBeDisabled();

    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page
      .getByRole("button", { name: "From reference", exact: true })
      .click();
    const profile = page.getByLabel("Style Profile for this job");
    const picker = page.getByLabel("Approved Revision Reference (optional)");
    const card = page.getByRole("region", { name: "Reference for this job" });
    const sent = page.getByRole("button", { name: "What's sent" });
    const prompt = page.getByRole("textbox", { name: "Prompt", exact: true });
    await prompt.fill("Paint a woodland prop");
    const tryReference = async (width: number) => {
      await resize(s.app, page, [width, 860]);
      await profile.selectOption({ label: "Woodland" });
      await picker.selectOption("");
      await expect(card.getByRole("strong")).toContainText("Woodland Knight");
      await expect(
        card.getByRole("img", { name: "Selected approved Revision" })
      ).toBeVisible();
      await s.capture(`profile-reference-${width}`);
      await picker.selectOption(potionId);
      await expect(page.getByText(/Choose one Reference/u)).toBeVisible();
      const submit = page.getByRole("button", {
        name: /^Generate \d+ candidates?$/u,
      });
      await expect(submit).toBeDisabled();
      await s.capture(`reference-conflict-${width}`);
      await expect(card.getByRole("strong")).toContainText("Amber Potion");
      await profile.selectOption("");
      await expect(submit).toBeEnabled();
      await expect(card.getByRole("strong")).toContainText(
        `Amber Potion · R-${potionId.slice(0, 4).toUpperCase()}`
      );
      await expect(
        card.getByText("Approved Revision · 64 × 64", { exact: true })
      ).toBeVisible();
      const bounds = await picker.boundingBox();
      expect(bounds?.width).toBeGreaterThanOrEqual(170);
      await activate(sent);
      await expect(
        page
          .getByText(`Amber Potion · R-${potionId.slice(0, 4).toUpperCase()}`, {
            exact: true,
          })
          .last()
      ).toBeVisible();
      await s.capture(`explicit-reference-sent-${width}`);
      await page.keyboard.press("Escape");
    };
    await tryReference(1440);
    await tryReference(774);

    await resize(s.app, page, [1440, 900]);
    const draft = page.getByLabel("Draft request");
    await expect(draft).toContainText("32 × 32 local");
    await activate(draft.getByRole("button", { name: "Use 64 × 64" }));
    await expect(draft).toContainText("64 × 64 local");
    await expect(draft.getByRole("button", { name: /^Use 64/u })).toHaveCount(
      0
    );
    await s.capture("size-of-the-reference");

    // The edited Revision is the one picture of an edit, so a profile with a
    // picture of its own still works there.
    await activate(page.getByRole("button", { name: "AI edit", exact: true }));
    await page
      .getByRole("combobox", { name: "Choose Source Revision" })
      .selectOption(potionId);
    await page
      .getByRole("textbox", { name: "Prompt", exact: true })
      .fill("Make the cork red");
    await expect(draft).toContainText("Style off");
    await activate(draft.getByRole("button", { name: "Use Woodland" }));
    await expect(draft).toContainText("Style Woodland, without its picture");
    await s.capture("edit-with-a-style");
    await activate(page.getByRole("button", { name: "Generate 1 edit" }));
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await page
      .getByRole("navigation", { name: "Generation jobs" })
      .getByRole("button", { name: /^All/u })
      .click();
    await expect(jobStatus(page, "Make the cork red")).toHaveText(
      "1 to review"
    );
    const assets = resolve(s.projectFolder, "assets");
    const edited = readdirSync(assets)
      .map((id) => resolve(assets, id, "source.generation.json"))
      .filter((path) => existsSync(path))
      .map((path) => readFileSync(path, "utf-8"))
      .find((record) => record.includes("Make the cork red"));
    expect(JSON.parse(edited ?? "{}")).toMatchObject({
      generation: {
        sentReferences: [{ revisionId: potionId }],
        requestedSettings: { styleProfile: { name: "Woodland" } },
      },
    });
  } finally {
    await s.close();
  }
});
