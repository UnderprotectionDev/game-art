import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  createPalette,
  createProfile,
  expectSelectedPalette,
  onlyPaletteId,
  selectProfilePalette,
} from "../../../../apps/desktop/tests/art-direction-helpers";
import { jobStatus } from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp } from "../harness";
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
  // Known product gap: Grid rejects an unapproved Palette Lock Candidate
  // (grid_input_record in crates/core/src/storage/project_files/records.rs).
  // Expected to fail until that is fixed; Playwright flags it once it passes.
  test.fail();
  const s = await launchApp();
  try {
    const { page, projectFolder } = s;
    const { id: paletteId, path: palettePath } = await createProjectPalette(s);
    const paletteBytes = readFileSync(palettePath);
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
    await expect
      .poll(async () => {
        const ready = await panel.getByLabel("Grid palette").isVisible();
        const unavailable = await active
          .getByRole("button", { name: "Retry grid detection" })
          .isVisible();
        return ready || unavailable;
      })
      .toBe(true);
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
      "grid 32×32 · saved"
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
  } finally {
    await s.close();
  }
});

test("Grid applies a saved palette to the corrected PNG", async () => {
  const s = await launchApp();
  try {
    const { page, projectFolder } = s;
    const { id: paletteId, path: palettePath } = await createProjectPalette(s);
    const paletteBytes = readFileSync(palettePath);
    const fixture = resolve(fixtures, "pixel-grid-soft.png");
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await s.pickPath(fixture);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("spinbutton", { name: "Target width" }).fill("32");
    await page.getByRole("spinbutton", { name: "Target height" }).fill("32");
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
      "grid 32×32 · saved"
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
    await s.capture("grid-saved-with-explicit-palette");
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
    await expect(jobStatus(page, "Styled knight")).toHaveText("1/1 done");
    await s.capture("styled-job-completed");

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
    await expect(jobStatus(page, "Independent guardian")).toHaveText(
      "1/1 done"
    );
    await expect(jobStatus(page, "Styled knight")).toHaveText("1/1 done");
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
