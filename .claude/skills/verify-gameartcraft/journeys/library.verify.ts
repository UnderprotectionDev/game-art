import { createHash } from "node:crypto";
import { cpSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { activate, launchApp } from "../harness";

const fixture = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/populated-project"
);
const prompt = "A knight with a blue shield";
const assetName = "Blue Shield Knight";

test("find a tagged approved knight after reopening and inspect its Generation Record", async () => {
  const s = await launchApp({ codex: "fake" });
  try {
    const { page, projectFolder } = s;
    cpSync(fixture, projectFolder, { recursive: true });
    const open = async () => {
      await s.pickPath(projectFolder);
      await activate(page.getByRole("button", { name: "Open project…" }));
      await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    };
    await open();

    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByLabel("Candidate count (1–4)").fill("1");
    await page.getByLabel("Prompt", { exact: true }).fill(prompt);
    await activate(page.getByRole("button", { name: "Generate 1 candidate" }));
    await activate(page.getByRole("button", { name: "Review candidates" }));
    await expect(
      page.getByText("1/1 done", { exact: true }).first()
    ).toBeVisible();
    await s.capture("knight-candidate-saved");
    await activate(
      page.getByRole("button", { name: "Open in Editor", exact: true })
    );

    const editor = page.getByRole("region", { name: "Image editor" });
    const active = editor.locator(".editor-tool-mount:not([hidden])");
    await editor
      .getByRole("toolbar", { name: "Editor tools" })
      .getByRole("button", { name: "Grid", exact: true })
      .click();
    const inspector = active.locator(".editor-inspector");
    await inspector
      .getByRole("group", { name: "Target size" })
      .getByRole("button", { name: "32", exact: true })
      .click();
    await activate(inspector.getByRole("button", { name: "Apply grid" }));
    await expect(active.getByLabel("Lineage")).toContainText(
      "grid 32×32 · saved"
    );

    await activate(editor.getByRole("button", { name: /^Approve C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill(assetName);
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await s.capture("knight-approved");
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await page.getByRole("tab", { name: "Library", exact: true }).click();

    const tile = page.getByRole("button", { name: assetName });
    const detail = page.getByRole("region", {
      name: "Asset detail",
      exact: true,
    });
    const allAssets = page.getByRole("button", {
      name: "All assets 1",
      exact: true,
    });
    await activate(allAssets);
    await tile.dblclick();
    await activate(detail.getByRole("button", { name: "Edit tags" }));
    const tags = page.getByRole("dialog", { name: "Edit Asset tags" });
    await tags.getByRole("textbox", { name: "New tag" }).fill("Characters");
    await activate(tags.getByRole("button", { name: "Save tags" }));
    await expect(
      detail.getByRole("region", { name: "Asset tags" }).getByText("Characters")
    ).toBeVisible();
    await s.capture("knight-tag-saved");

    const assets = resolve(projectFolder, "assets");
    const revision = readdirSync(assets).find((entry) =>
      entry.startsWith("revision-")
    );
    if (revision === undefined) {
      throw new Error("Approval did not publish a Revision");
    }
    const image = resolve(assets, revision, "result.png");
    const sidecar = resolve(assets, revision, "result.generation.json");
    const bytes = readFileSync(image);
    const recordBytes = readFileSync(sidecar);
    const saved: unknown = JSON.parse(recordBytes.toString());
    expect(saved).toMatchObject({
      schemaVersion: 1,
      imagePath: `assets/${revision}/result.png`,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    });
    if (
      typeof saved !== "object" ||
      saved === null ||
      !("sourcePath" in saved) ||
      typeof saved.sourcePath !== "string" ||
      !("sourceSha256" in saved) ||
      typeof saved.sourceSha256 !== "string"
    ) {
      throw new Error(
        "The Generation Record is missing its Source path or hash"
      );
    }
    const sourcePath = resolve(projectFolder, saved.sourcePath);
    const source = readFileSync(sourcePath);
    expect(createHash("sha256").update(source).digest("hex")).toBe(
      saved.sourceSha256
    );
    s.note(
      `assets/${revision}/result.png and its versioned result.generation.json agree on the image SHA-256. The Source SHA-256 also matches ${saved.sourcePath}.`
    );

    await activate(page.getByRole("button", { name: "Project switcher" }));
    await activate(page.getByRole("menuitem", { name: "Close Project" }));
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    await open();

    await activate(page.getByRole("button", { name: /^Candidates \d+$/u }));
    await expect(
      page.getByRole("button", { name: "AI Candidate 33333333" })
    ).toBeVisible();
    await expect(tile).toBeHidden();
    await s.capture("pending-candidates-after-reopen");
    await activate(allAssets);
    await expect(tile).toBeVisible();
    const search = page.getByRole("textbox", { name: "Filter library" });
    await search.fill("unrelated dragon");
    await expect(
      page.getByRole("heading", { name: "No matching Assets" })
    ).toBeVisible();
    await search.fill("blue shield");
    await expect(tile).toBeVisible();
    await activate(
      page
        .getByRole("navigation", { name: "Shelves" })
        .getByRole("button", { name: "Characters 1" })
    );
    await expect(tile).toBeVisible();
    await s.capture("tagged-knight-in-search");

    await tile.dblclick();
    await activate(detail.getByRole("tab", { name: "Record", exact: true }));
    const record = detail.getByRole("tabpanel", { name: "Record" });
    await record.getByText("Show full prompt").click();
    await expect(record.getByText(prompt, { exact: true })).toBeVisible();
    await expect(
      record
        .getByRole("table", { name: "Generation settings" })
        .getByRole("row", { name: /^Target size/iu })
    ).toContainText("32 × 32 px");
    const lineage = record.getByRole("region", { name: "Lineage" });
    await activate(
      lineage.getByRole("button", { name: /Original Source · preserved/u })
    );
    await expect(
      lineage.getByRole("img", { name: "Original Source preview" })
    ).toBeVisible();
    await s.capture("generation-record-and-source");
    expect(readFileSync(image)).toEqual(bytes);
    expect(readFileSync(sidecar)).toEqual(recordBytes);
    expect(readFileSync(sourcePath)).toEqual(source);
    s.note(
      "The approved PNG, Generation Record and original Source were byte-identical after reopening."
    );
  } finally {
    await s.close();
  }
});
