import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { expect, _electron as electron } from "@playwright/test";
import type { Page } from "@playwright/test";

import { captureApproval } from "./approval-evidence";
import { createPalette } from "./art-direction-helpers";
import { closeApp, test } from "./close-app";
import { fakeCodexProvider } from "./fake-codex";
import { openJob } from "./jobs-ui-helpers";

/*
 * Paper 06 · Image Editor states produced by the real Electron app at
 * 1440 × 900. Images are the Paper artboard assets, so captures compare
 * against the Paper exports one to one.
 */
const paper = process.env.GAC_PAPER_EVIDENCE_DIR;
const fixtures = resolve(import.meta.dirname, "fixtures/editor");
const images = {
  /** Paper's prepared C-101: transparent, 5 soft sword-tip pixels. */
  knight: resolve(fixtures, "knight-transparent.png"),
  /** Paper's opaque SRC-101 with a separated gem for 06.4. */
  greenKnight: resolve(fixtures, "knight-source.png"),
  guardian: resolve(fixtures, "forest-guardian-hd.png"),
  potion: resolve(fixtures, "red-potion.png"),
  uncertain: resolve(
    import.meta.dirname,
    "../../../crates/core/tests/fixtures/real-grid/uncertain-draft.png"
  ),
};

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One horizontal brush stroke; coordinates are fractions of the canvas box. */
const dragStroke = async (
  page: Page,
  box: Box,
  [x0, y0, x1]: readonly [number, number, number]
) => {
  await page.mouse.move(box.x + box.width * x0, box.y + box.height * y0);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * x1, box.y + box.height * y0, {
    steps: 6,
  });
  await page.mouse.up();
  await page.waitForTimeout(400);
};

const shot = async (page: Page, name: string) => {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.waitForTimeout(250);
  await page.mouse.move(0, 899);
  await page.screenshot({
    path: resolve(paper ?? test.info().outputDir, `${name}.app.png`),
    animations: "disabled",
    caret: "hide",
    scale: "css",
  });
};
const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
const tool = async (page: Page, name: string) => {
  await editor(page)
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true })
    .click();
};
const inspector = (page: Page) =>
  page.locator(".editor-tool-mount:not([hidden]) .editor-inspector");
const generate = async (page: Page, prompt: string, hd = false) => {
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  if (hd) {
    await page.getByRole("button", { name: "HD", exact: true }).click();
  }
  await page.getByLabel("Prompt", { exact: true }).fill(prompt);
  await page.getByLabel("Candidate count (1–4)").fill("1");
  await page
    .getByRole("button", { name: /^Generate [1-4] candidates?$/u })
    .click();
  await page.getByRole("tab", { name: "Jobs", exact: true }).click();
};

test("Image Editor Paper states in a real 1440 × 900 Electron project", async () => {
  test.setTimeout(400_000);

  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron unavailable");
  }
  const home = test.info().outputPath("provider");
  const bin = test.info().outputPath("codex-bin");
  const root = test.info().outputPath("project");
  for (const directory of [home, bin, resolve(root, "assets")]) {
    mkdirSync(directory, { recursive: true });
  }
  writeFileSync(
    resolve(root, "gameartcraft.json"),
    JSON.stringify({
      schemaVersion: 1,
      id: randomUUID(),
      name: "Ormancı Platformer",
    })
  );
  writeFileSync(resolve(bin, "codex"), fakeCodexProvider(home, images.knight), {
    mode: 0o755,
  });
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
  const userData = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const app = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
          args: [userData],
        }
      : { env, executablePath: electronPath, args: [desktop, userData] }
  );
  const plan = (n: number, png: string) => {
    writeFileSync(resolve(home, `plan-${n}`), "ok");
    writeFileSync(resolve(home, `png-${n}`), png);
  };
  try {
    const page = await app.firstWindow();
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, root);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await createPalette(page, "Ember 16", [
      "#1B1E2B",
      "#3B2A24",
      "#6B3E26",
      "#A8642F",
      "#D9A066",
      "#F2D5A0",
      "#3E5E2C",
      "#5E8C31",
      "#8DB842",
      "#2B3F5C",
      "#4A73B5",
      "#8FB8E8",
      "#8C1E28",
      "#D8453A",
      "#F0B53C",
      "#F4EDE0",
    ]);

    // J-1 · Kılıçlı şövalye: a 1024 Source with a 32 × 32 target.
    plan(1, images.knight);
    await generate(page, "Kılıçlı şövalye");
    await openJob(page, "Kılıçlı şövalye");
    const open = page.getByRole("button", { name: "Open in Editor" }).first();
    await expect(open).toBeEnabled({ timeout: 30_000 });
    await open.click();
    await expect(editor(page)).toBeVisible();

    // 06.2 · Grid: the 1024 Source needs the 32 × 32 target first.
    await expect(inspector(page).getByText(/matches target/u)).toBeVisible({
      timeout: 20_000,
    });
    await shot(page, "06.2-grid-automatic");
    await inspector(page).getByRole("button", { name: "W×H" }).click();
    await inspector(page).getByLabel("Target height").fill("24");
    await expect(
      inspector(page).getByRole("heading", { name: "FRAMING", exact: true })
    ).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page, "06.2-grid-pad-crop");
    await inspector(page).getByRole("button", { name: "Reset" }).click();
    await inspector(page).getByLabel("Grid pitch X").fill("31.5");
    await page.waitForTimeout(500);
    await shot(page, "06.2-grid-manual-pitch");
    await inspector(page).getByRole("button", { name: "Reset" }).click();
    await expect(inspector(page).getByText(/matches target/u)).toBeVisible({
      timeout: 20_000,
    });
    await inspector(page).getByRole("button", { name: "Apply grid" }).click();

    // 06.1 · Inspect the prepared Candidate.
    await tool(page, "Inspect");
    await expect(inspector(page).getByText("CHECKS")).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page, "06.1-inspect-candidate");
    await editor(page).getByRole("button", { name: "1:1" }).click();
    await shot(page, "06.1-actual-size");
    await editor(page).getByRole("button", { name: "Fit" }).first().click();

    // 06.2 · Integer scale.
    await tool(page, "Scale");
    await page.waitForTimeout(500);
    await shot(page, "06.2-integer-scale");

    // 06.5 · Palette check (nothing applied).
    await tool(page, "Palette");
    await inspector(page)
      .getByRole("combobox", { name: "Palette" })
      .selectOption({ index: 0 });
    await page.waitForTimeout(800);
    await shot(page, "06.5-palette-lock");

    // 06.4 · Native alpha, then a threshold from the preserved input.
    await tool(page, "Alpha");
    await expect(
      inspector(page).getByText("Native alpha detected")
    ).toBeVisible({
      timeout: 20_000,
    });
    await page.waitForTimeout(500);
    await shot(page, "06.4-alpha");
    await inspector(page)
      .getByRole("button", { name: "Set threshold" })
      .click();
    const cutoff = inspector(page).getByRole("textbox", {
      name: "Alpha cutoff (0–255)",
    });
    await expect(cutoff).toBeVisible({ timeout: 20_000 });
    await cutoff.fill("168");
    // The grid-prepared input already has binary alpha (#131), so no
    // cutoff clears a pixel.
    await expect(
      page.getByRole("status", { name: "Editor status" })
    ).toContainText("Previewing alpha 168 · 0 px cleared", { timeout: 20_000 });
    await page.waitForTimeout(800);
    await shot(page, "06.4-alpha-168");
    await cutoff.fill("128");
    await page.waitForTimeout(1200);
    await shot(page, "06.4-alpha-128");

    // 06.6 · Eraser draft, undo, offline.
    await tool(page, "Eraser");
    const canvas = editor(page).getByRole("img", {
      name: "Eraser draft canvas",
    });
    await expect(canvas).toBeVisible({ timeout: 20_000 });
    const box = await canvas.boundingBox();
    if (box !== null) {
      // Paper's three strokes: feet, left fringe and the sword.
      await dragStroke(page, box, [0.1, 0.92, 0.16]);
      await dragStroke(page, box, [0.08, 0.7, 0.1]);
      await dragStroke(page, box, [0.72, 0.31, 0.8]);
    }
    await page.waitForTimeout(800);
    await shot(page, "06.6-eraser-draft");
    await editor(page).getByRole("button", { name: /^Undo/u }).click();
    await page.waitForTimeout(800);
    await shot(page, "06.6-eraser-undo");
    await page.context().setOffline(true);
    await page.waitForTimeout(500);
    await shot(page, "06.6-offline");
    await page.context().setOffline(false);
    await editor(page).getByRole("button", { name: "Discard draft" }).click();

    // Approve the prepared Candidate, then open its Revision from the Library.
    await tool(page, "Inspect");
    await editor(page)
      .getByRole("button", { name: /^Keep C-/u })
      .click();
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Asset test");
    await approval.getByRole("button", { name: "Approve new Asset" }).click();
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await page
      .getByRole("region", { name: /^Approved assets/u })
      .getByRole("button", { name: /^Asset /u })
      .first()
      .click();
    await page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("button", { name: "Edit locally" })
      .click();
    await expect(editor(page)).toBeVisible();
    await page.waitForTimeout(800);
    await shot(page, "06.1-revision-read-only");
    await editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();

    // J-2 · 06.4 Cutout on Paper's opaque green Source with a separated gem.
    plan(2, images.greenKnight);
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(editor(page)).toBeVisible();
    await editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Jobs" })
      .click();
    await expect(editor(page)).toBeHidden();
    await generate(page, "Kılıçlı şövalye yeşil");
    await openJob(page, "Kılıçlı şövalye yeşil");
    const openGreen = page
      .getByRole("button", { name: "Open in Editor" })
      .first();
    await expect(openGreen).toBeEnabled({ timeout: 30_000 });
    await openGreen.click();
    await expect(editor(page)).toBeVisible();
    await tool(page, "Cutout");
    const before = editor(page).locator(
      ".editor-tool-mount:not([hidden]) .editor-pane[data-role='Before'] canvas"
    );
    await expect(before).toBeVisible({ timeout: 20_000 });
    const area = await before.boundingBox();
    if (area !== null) {
      await page.mouse.click(area.x + 6, area.y + 6);
    }
    await inspector(page).getByLabel("Color distance").fill("42");
    await expect(
      inspector(page).getByText("Review background separation")
    ).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      inspector(page).getByRole("button", { name: "Apply cutout" })
    ).toBeDisabled();
    await shot(page, "06.4-cutout-ambiguous");

    // 06.3 · HD Candidate.
    plan(3, images.guardian);
    await editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Jobs" })
      .click();
    await generate(page, "Forest guardian", true);
    await openJob(page, "Forest guardian");
    const openHd = page.getByRole("button", { name: "Open in Editor" }).first();
    await expect(openHd).toBeEnabled({ timeout: 30_000 });
    await openHd.click();
    await expect(editor(page)).toBeVisible();
    await page.waitForTimeout(800);
    await shot(page, "06.1-inspect-hd");
    await tool(page, "HD size");
    await page.waitForTimeout(500);
    await shot(page, "06.3-hd-source-size");

    // 06.5 · Palette remap preview on an imported PNG.
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [filePath] });
    }, images.potion);
    await page.getByRole("button", { name: "Import PNG" }).first().click();
    await page.getByRole("spinbutton", { name: "Target width" }).fill("32");
    await page.getByRole("spinbutton", { name: "Target height" }).fill("32");
    await page.getByRole("button", { name: "Import and edit" }).click();
    await expect(editor(page)).toBeVisible();
    await tool(page, "Palette");
    await inspector(page)
      .getByRole("combobox", { name: "Palette" })
      .selectOption({ index: 0 });
    await inspector(page)
      .getByRole("button", { name: "Preview remap" })
      .click();
    await page.waitForTimeout(1500);
    await editor(page).getByRole("button", { name: "Split" }).click();
    await page.waitForTimeout(500);
    await shot(page, "06.5-palette-remap");
    await inspector(page).getByRole("button", { name: "Reset" }).click();

    // 06.5 · Approve the potion, then map three reds to blues on its Revision.
    await tool(page, "Inspect");
    await editor(page)
      .getByRole("button", { name: /^Keep C-/u })
      .click();
    const potionApproval = page.getByRole("dialog", {
      name: "Approve new Asset",
    });
    await potionApproval.getByLabel("Asset name").fill("Asset test");
    await potionApproval
      .getByRole("button", { name: "Approve new Asset" })
      .click();
    await expect(
      potionApproval.getByText("Approved", { exact: true })
    ).toBeVisible({
      timeout: 20_000,
    });
    await page.keyboard.press("Escape");
    await editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    const assets = page
      .getByRole("region", { name: /^Approved assets/u })
      .getByRole("button", { name: /^Asset /u });
    await expect(assets).toHaveCount(2, { timeout: 20_000 });
    // The newest Asset, the potion, leads the shelf.
    await assets.first().click();
    await page
      .getByRole("complementary", { name: "Selected result" })
      .getByRole("button", { name: "Edit locally" })
      .click();
    await expect(editor(page)).toBeVisible();
    await tool(page, "Variant");
    const draftCanvas = editor(page).getByRole("img", {
      name: "Variant draft · pick colors to map",
    });
    await expect(draftCanvas).toHaveAttribute("data-interactive", "true");
    await shot(page, "06.5-variant-empty");

    // The After canvas is replaced while each mapping's preview is computed.
    await editor(page)
      .getByRole("button", { name: "Before", exact: true })
      .click();
    const variantCanvas = editor(page)
      .getByRole("region", { name: "Before image" })
      .getByRole("img", { name: /pick colors to map$/u });
    await expect(variantCanvas).toHaveAttribute("data-interactive", "true");
    const targetColor = (row: number, color: string) =>
      inspector(page).getByRole("button", {
        name: `Target color ${row}, ${color}`,
        exact: true,
      });
    const pickAndMap = async (
      row: number,
      [x, y]: readonly [number, number],
      source: string,
      target: string
    ) => {
      const picked = targetColor(row, source);
      // Source pixels decode separately from the displayed frame. Clicking
      // the same color again is safe because mappings are unique by source.
      await expect(async () => {
        if (await picked.isVisible()) {
          return;
        }
        const potionBounds = await variantCanvas.boundingBox();
        if (potionBounds === null) {
          throw new Error("Variant canvas is not laid out");
        }
        await variantCanvas.click({
          position: {
            x: (potionBounds.width * (x + 0.5)) / 32,
            y: (potionBounds.height * (y + 0.5)) / 32,
          },
        });
        expect(await picked.isVisible()).toBe(true);
      }).toPass({ timeout: 5000 });
      await picked.click();
      const field = page.getByRole("textbox", { name: "Hex" });
      await field.fill(target);
      await field.press("Enter");
      await page.keyboard.press("Escape");
      await expect(targetColor(row, target)).toBeVisible();
    };
    await pickAndMap(1, [9, 18], "#DF0B26", "#2F5BEA");
    await pickAndMap(2, [22, 20], "#900116", "#1E3A9E");
    await pickAndMap(3, [18, 4], "#500110", "#14205E");
    await editor(page)
      .getByRole("button", { name: "After", exact: true })
      .click();
    await expect(
      editor(page).getByRole("img", {
        name: "Color variant preview · pick colors to map",
      })
    ).toHaveAttribute("data-interactive", "true");
    await shot(page, "06.5-variant-mapping");
    await page.context().setOffline(true);
    await editor(page)
      .getByRole("button", { name: "Save as variant Candidate" })
      .click();
    await editor(page)
      .getByRole("button", { name: "After", exact: true })
      .click();
    await editor(page)
      .getByRole("button", { name: /^Keep C-/u })
      .click();
    const variantApproval = page.getByRole("dialog", {
      name: "Approve separate Asset",
    });
    await expect(
      variantApproval.getByText("Separate Asset · Revision 1")
    ).toBeVisible();
    await captureApproval(page, "offline-variant");
    await variantApproval.getByLabel("Asset name").fill("Asset test");
    await variantApproval
      .getByRole("button", { name: "Approve separate Asset" })
      .click();
    await expect(
      variantApproval.getByText("Approved", { exact: true })
    ).toBeVisible();
  } finally {
    await closeApp(app);
  }
});
