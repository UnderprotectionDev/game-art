import { readFileSync, readdirSync, renameSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { z } from "zod";

import {
  createPalette,
  onlyPaletteId,
} from "../../../../apps/desktop/tests/art-direction-helpers";
import { activate, launchApp, test } from "../harness";

const fixture = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/pixel-grid-soft.png"
);
const inspector = (page: Page) =>
  page.locator(".editor-tool-mount:not([hidden]) .editor-inspector");
const revisionRecord = z.object({
  assetId: z.uuid(),
  revisionId: z.uuid(),
  sourceId: z.uuid(),
  width: z.number(),
  height: z.number(),
});

async function applyGrid(
  page: Page,
  size: "32" | "64",
  grid: { pitchX: string; pitchY: string; phaseX: string; phaseY: string }
) {
  const editor = page.getByRole("region", { name: "Image editor" });
  await editor
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name: "Grid", exact: true })
    .click();
  const panel = inspector(page);
  await panel.getByRole("button", { name: "W×H" }).click();
  await panel.getByLabel("Target width").fill(size);
  await panel.getByLabel("Target height").fill(size);
  await panel.getByLabel("Grid pitch X").fill(grid.pitchX);
  await panel.getByLabel("Grid pitch Y").fill(grid.pitchY);
  await panel.getByLabel("Grid phase X").fill(grid.phaseX);
  await panel.getByLabel("Grid phase Y").fill(grid.phaseY);
}

async function saveGrid(page: Page, size: string) {
  await activate(inspector(page).getByRole("button", { name: /^Apply /u }));
  await expect(
    page.locator(".editor-tool-mount:not([hidden])").getByLabel("Lineage")
  ).toContainText(new RegExp(`Grid ${size}×${size} (?:· .*)?· saved`, "u"));
}

test("approves a new Asset and adds a correction Revision while preserving the Source and first Revision", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const assets = resolve(s.projectFolder, "assets");
    const revisions = () =>
      readdirSync(assets).filter((dir) => dir.startsWith("revision-"));
    await s.pickPath(s.projectFolder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByRole("textbox", { name: "Project name" }).fill("Knight");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));

    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await createPalette(page, "Knight palette", ["#102030", "#FFA040"]);
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await s.pickPath(fixture);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "Custom" }).press("Enter");
    await page.getByRole("spinbutton", { name: "Sprite width" }).fill("32");
    await page.getByRole("spinbutton", { name: "Sprite height" }).fill("32");
    await activate(page.getByRole("button", { name: "Import and edit" }));
    const editor = page.getByRole("region", { name: "Image editor" });
    await expect(editor).toBeVisible();
    const [sourceDir] = readdirSync(assets);
    const sourcePath = resolve(assets, sourceDir ?? "", "source.png");
    const sourceRecord = resolve(
      assets,
      sourceDir ?? "",
      "source.generation.json"
    );
    const sourceBytes = readFileSync(sourcePath);
    const sourceRecordBytes = readFileSync(sourceRecord);
    expect(sourceBytes).toEqual(readFileSync(fixture));
    await applyGrid(page, "32", {
      pitchX: "4",
      pitchY: "5",
      phaseX: "0.5",
      phaseY: "1",
    });
    await inspector(page)
      .getByLabel("Grid palette")
      .selectOption(onlyPaletteId(s.projectFolder));
    await saveGrid(page, "32");
    expect(revisions()).toEqual([]);

    const approve = editor.getByRole("button", { name: /^Keep C-/u });
    const initial = page.getByRole("dialog", { name: "Approve new Asset" });
    await activate(editor.getByRole("button", { name: "Before", exact: true }));
    await activate(approve);
    const candidatePreview = initial.getByRole("img", {
      name: "Candidate to approve",
    });
    await expect(candidatePreview).toBeVisible();
    const previewPng = await candidatePreview.getAttribute("src");
    await s.capture("approval-from-before");
    await activate(
      initial.getByRole("button", { name: "Cancel", exact: true })
    );
    await activate(editor.getByRole("button", { name: "After", exact: true }));
    await activate(
      inspector(page).getByRole("button", { name: "64", exact: true })
    );
    await expect(
      editor.getByRole("status", { name: "Editor status" })
    ).toContainText("Preview · not applied");
    await activate(approve);
    await s.capture("unapplied-grid-keep-choice");
    await activate(
      page.getByRole("button", { name: /^Keep C-.* without it$/u })
    );
    // The canvas shows the saved image, so the panel does not repeat it.
    await expect(
      editor.locator(".editor-tool-mount:not([hidden])").getByRole("region", {
        name: "After image",
      })
    ).toContainText("32×32");
    await expect(candidatePreview).toHaveCount(0);
    await initial.getByLabel("Asset name").fill("Amber knight");
    await s.capture("new-asset-approval");
    await activate(initial.getByRole("button", { name: "Approve new Asset" }));
    await expect(initial.getByText("Approved", { exact: true })).toBeVisible();
    await s.capture("first-revision-approved");
    expect(revisions()).toHaveLength(1);

    const firstDirectory = revisions()[0] ?? "";
    const firstPath = resolve(assets, firstDirectory, "result.png");
    const firstRecord = resolve(
      assets,
      firstDirectory,
      "result.generation.json"
    );
    const firstPng = readFileSync(firstPath);
    expect(previewPng).toBe(
      `data:image/png;base64,${firstPng.toString("base64")}`
    );
    const firstRecordBytes = readFileSync(firstRecord);
    const first = revisionRecord.parse(
      JSON.parse(firstRecordBytes.toString("utf-8"))
    );
    expect(first).toMatchObject({
      width: 32,
      height: 32,
    });
    expect([firstPng.readUInt32BE(16), firstPng.readUInt32BE(20)]).toEqual([
      32, 32,
    ]);
    s.note(
      "Before approval there were no Revision directories. First approval wrote one assets/revision-<id>/result.png at 32 × 32 and result.generation.json with Asset, Revision and Source IDs."
    );
    await activate(
      initial.getByRole("button", { name: "Close", exact: true }).last()
    );

    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library", exact: true })
      .click();
    // Keep already chose the image without the 64 × 64 preview.
    await expect(
      page.getByRole("alertdialog", { name: "Leave without applying?" })
    ).toHaveCount(0);
    await page.getByRole("button", { name: /^All assets/u }).click();
    const asset = page.getByRole("button", {
      name: "Amber knight",
      exact: true,
    });
    await asset.press("Space");
    const active = page
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    await expect(active).toHaveCount(1);
    const unavailablePng = `${firstPath}.away`;
    renameSync(firstPath, unavailablePng);
    await activate(active.getByRole("button", { name: "Edit locally" }));
    await expect(
      editor.getByRole("status", { name: "Editor status" })
    ).toContainText(/R1 · file missing or damaged/u);
    const unavailable = editor.getByRole("alert").filter({
      hasText: "Couldn’t read R1",
    });
    await expect(unavailable).toBeVisible();
    renameSync(unavailablePng, firstPath);

    await applyGrid(page, "64", {
      pitchX: "4",
      pitchY: "4",
      phaseX: "0",
      phaseY: "0",
    });
    await saveGrid(page, "64");
    expect(revisions()).toEqual([firstDirectory]);
    await expect(approve).toBeDisabled();
    await s.capture("correction-preview-unavailable");
    await activate(unavailable.getByRole("button", { name: "Retry R1" }));
    await expect(unavailable).toBeHidden();
    await expect(approve).toBeEnabled();
    await activate(approve);
    const correction = page.getByRole("dialog", {
      name: "Approve new Revision",
    });
    await expect(
      correction.getByRole("img", { name: "Previous approved Revision" })
    ).toBeVisible();
    await expect(correction.getByText("64 × 64 px")).toBeVisible();
    await s.capture("correction-before-approval");
    await activate(
      correction.getByRole("button", { name: "Approve new Revision" })
    );
    await expect(
      correction.getByText("Approved", { exact: true })
    ).toBeVisible();
    await s.capture("correction-approved");

    expect(revisions()).toHaveLength(2);
    const nextDirectory =
      revisions().find((dir) => dir !== firstDirectory) ?? "";
    const next = revisionRecord.parse(
      JSON.parse(
        readFileSync(
          resolve(assets, nextDirectory, "result.generation.json"),
          "utf-8"
        )
      )
    );
    const nextPng = readFileSync(resolve(assets, nextDirectory, "result.png"));
    expect(next).toMatchObject({
      assetId: first.assetId,
      sourceId: first.sourceId,
      width: 64,
      height: 64,
    });
    expect(next.revisionId).not.toBe(first.revisionId);
    expect([nextPng.readUInt32BE(16), nextPng.readUInt32BE(20)]).toEqual([
      64, 64,
    ]);
    expect(readFileSync(firstPath)).toEqual(firstPng);
    expect(readFileSync(firstRecord)).toEqual(firstRecordBytes);
    expect(readFileSync(sourcePath)).toEqual(sourceBytes);
    expect(readFileSync(sourceRecord)).toEqual(sourceRecordBytes);
    s.note(
      "Correction wrote a distinct 64 × 64 Revision PNG and sidecar for the same Asset and Source. The Source PNG, first Revision PNG, and both original sidecars remained byte-for-byte unchanged."
    );

    await page.keyboard.press("Escape");
    const replaced = editor.getByRole("status").filter({
      hasText: "R2 replaced R1",
    });
    await expect(replaced).toBeVisible();
    await s.capture("replaced-revision");
    await activate(replaced.getByRole("button", { name: "Open R2" }));
    await expect(editor.getByLabel("Lineage")).toContainText("/ R2");
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library", exact: true })
      .click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await expect(
      page.getByRole("button", { name: "Amber knight R2", exact: true })
    ).toBeVisible();
    await expect(active).toHaveCount(1);
    await expect(active).toHaveAttribute(
      "aria-label",
      `Revision ${next.revisionId}`
    );
    await expect(active.getByText(/64\s*×\s*64/u)).toBeVisible();
    await s.capture("same-asset-with-active-correction");
  } finally {
    await s.close();
  }
});
