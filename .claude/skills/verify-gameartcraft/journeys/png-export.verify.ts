import { copyFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { activate, launchApp } from "../harness";

const repo = resolve(import.meta.dirname, "../../../..");
const sword = resolve(
  repo,
  "crates/core/tests/fixtures/target-review/sword-tip-kept.png"
);

/** Width and height from a PNG's IHDR chunk, or null if it is not a PNG. */
function pngSize(bytes: Buffer) {
  const signature = "89504e470d0a1a0a";
  if (bytes.subarray(0, 8).toString("hex") !== signature) {
    return null;
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test("a user creates a project, imports a PNG, approves it and exports a 32 × 32 PNG", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const source = resolve(s.root, "knight-source.png");
    const output = resolve(s.root, "knight-32.png");
    copyFileSync(sword, source);

    // Project
    await s.pickPath(s.projectFolder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByRole("textbox", { name: "Project name" }).fill("Knight");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await expect(
      page.getByRole("tab", { name: "Library", exact: true })
    ).toBeVisible();
    await s.capture("project-created");

    // Palette (the grid step needs one to lock colours)
    await page.getByRole("tab", { name: "Art Direction", exact: true }).click();
    await page
      .getByRole("complementary", { name: "Art Direction records" })
      .getByRole("button", { name: "New palette", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Palette name" })
      .fill("Knight palette");
    await page.getByRole("textbox", { name: "Hex" }).fill("#132B5B #FFD447");
    await page.getByRole("button", { name: "Save palette" }).press("Enter");
    await expect(page.getByText("Saved to project")).toBeVisible();
    const palettes = readdirSync(resolve(s.projectFolder, "palettes"));
    expect(palettes).toHaveLength(1);
    const paletteId = palettes[0]?.replace(/\.json$/u, "") ?? "";
    s.note(`palette file written: palettes/${palettes[0]}`);
    await s.capture("palette-saved");

    // Import into the editor at 32 × 32
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await s.pickPath(source);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("spinbutton", { name: "Target width" }).fill("32");
    await page.getByRole("spinbutton", { name: "Target height" }).fill("32");
    await activate(page.getByRole("button", { name: "Import and edit" }));
    const workspace = page.getByRole("region", { name: "Image editor" });
    await expect(workspace).toBeVisible();
    const panel = page.locator(
      ".editor-tool-mount:not([hidden]) .editor-inspector"
    );
    await panel.getByLabel("Grid palette").selectOption(paletteId);
    await activate(panel.getByRole("button", { name: "Apply grid" }));
    await expect(
      workspace
        .locator(".editor-tool-mount:not([hidden])")
        .getByLabel("Lineage")
    ).toContainText("grid 32×32 · saved");
    await s.capture("grid-applied");

    // Approve
    await activate(workspace.getByRole("button", { name: /^Approve C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Knight 32");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await s.capture("approved");
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );

    // Export from the Library
    await activate(
      workspace
        .getByRole("navigation", { name: "Editor location" })
        .getByRole("button", { name: "Library" })
    );
    await page.getByRole("button", { name: /^All assets/u }).click();
    await activate(page.getByRole("button", { name: "Knight 32" }));
    await activate(
      page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("article", { name: /^Revision /u })
        .getByRole("button", { name: /^Export PNG · R\d+…$/u })
    );
    const receipts = page.getByRole("region", { name: "PNG export" });
    await expect(receipts).toBeVisible();
    expect(existsSync(output)).toBe(false);
    await s.saveTo(output);
    await activate(
      receipts.getByRole("button", { name: "Export PNG", exact: true })
    );
    await expect(
      receipts.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    await expect(receipts.getByText("32 × 32 px · decoded")).toBeVisible();
    await s.capture("exported");

    // Side effect: the file on disk is a real 32 × 32 PNG.
    const size = pngSize(readFileSync(output));
    expect(size).toEqual({ width: 32, height: 32 });
    // The scratch root is removed on close, so keep a copy with the evidence.
    copyFileSync(output, test.info().outputPath("knight-32.png"));
    s.note(
      `export written and decoded as a ${size?.width} × ${size?.height} PNG (copy: knight-32.png)`
    );
  } finally {
    await s.close();
  }
});
