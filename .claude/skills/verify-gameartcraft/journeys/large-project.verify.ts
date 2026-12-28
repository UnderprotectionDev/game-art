import { createHash, randomUUID } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import { activate, launchApp, test } from "../harness";

const sprite = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/pixel-grid-soft.png"
);
const assetCount = 300;

/** Approved Assets, each one a Revision of its own imported Candidate. */
function seedApprovedAssets(folder: string) {
  const bytes = readFileSync(sprite);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const image = {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    // Color types 4 and 6 carry an alpha channel.
    hasAlpha: [4, 6].includes(bytes.readUInt8(25)),
    sha256,
    targetSize: null,
  };
  writeFileSync(
    resolve(folder, "gameartcraft.json"),
    JSON.stringify({ schemaVersion: 1, id: randomUUID(), name: "Large" })
  );
  for (let index = 0; index < assetCount; index += 1) {
    const candidateId = randomUUID();
    const revisionResultId = randomUUID();
    const source = `assets/${candidateId}`;
    const revision = `assets/revision-${revisionResultId}`;
    const shared = {
      ...image,
      schemaVersion: 1,
      sourceId: candidateId,
      sourcePath: `${source}/source.png`,
      sourceSha256: sha256,
      linkedSources: [],
      generation: null,
    };
    mkdirSync(resolve(folder, source), { recursive: true });
    copyFileSync(sprite, resolve(folder, source, "source.png"));
    writeFileSync(
      resolve(folder, source, "source.generation.json"),
      JSON.stringify({
        ...shared,
        resultId: candidateId,
        assetId: null,
        revisionId: null,
        lineage: [],
        imagePath: `${source}/source.png`,
        kind: "import",
        local: null,
      })
    );
    mkdirSync(resolve(folder, revision));
    copyFileSync(sprite, resolve(folder, revision, "result.png"));
    writeFileSync(
      resolve(folder, revision, "result.generation.json"),
      JSON.stringify({
        ...shared,
        resultId: revisionResultId,
        assetId: randomUUID(),
        revisionId: randomUUID(),
        assetName: `Seeded ${index}`,
        lineage: [candidateId],
        imagePath: `${revision}/result.png`,
        kind: "local",
        local: {
          selectionId: null,
          selectionSha256: null,
          operation: "approveCandidate",
          parameters: {},
          localSeed: null,
          algorithmVersion: "1",
        },
      })
    );
  }
}

test("a project with 300 approved Assets still imports, approves, exports and inspects a PNG", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const source = resolve(s.root, "new-knight.png");
    const output = resolve(s.root, "new-knight-32.png");
    copyFileSync(sprite, source);
    seedApprovedAssets(s.projectFolder);
    const revisions = () =>
      readdirSync(resolve(s.projectFolder, "assets")).filter((name) =>
        name.startsWith("revision-")
      ).length;
    const timed = async (label: string, run: () => Promise<void>) => {
      const started = performance.now();
      await run();
      s.note(`${label}: ${Math.round(performance.now() - started)} ms`);
    };

    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    await expect(page.getByText("Writable", { exact: true })).toBeVisible({
      timeout: 60_000,
    });
    await expect(
      page.getByRole("button", { name: /^All assets/u })
    ).toContainText(String(assetCount));
    await s.capture("project-with-300-assets");

    await s.pickPath(source);
    const importAndEdit = page.getByRole("button", { name: "Import and edit" });
    await timed("Import PNG until the preview is ready", async () => {
      await activate(page.getByRole("button", { name: "Import PNG" }).first());
      // The seeded Assets were made from the same image.
      await activate(page.getByRole("button", { name: "Import again" }));
      await expect(importAndEdit).toBeEnabled({ timeout: 15_000 });
    });
    await s.capture("png-selected");
    await page.getByRole("button", { name: "Custom" }).press("Enter");
    await page.getByRole("spinbutton", { name: "Sprite width" }).fill("32");
    await page.getByRole("spinbutton", { name: "Sprite height" }).fill("32");
    const workspace = page.getByRole("region", { name: "Image editor" });
    await timed("Import and edit until the editor opens", async () => {
      await activate(importAndEdit);
      await expect(workspace).toBeVisible({ timeout: 15_000 });
    });
    const tool = workspace.locator(".editor-tool-mount:not([hidden])");
    await activate(tool.getByRole("button", { name: "Apply grid" }));
    await expect(tool.getByLabel("Lineage")).toContainText(
      /Grid 32×32 (?:· .*)?· saved/u,
      { timeout: 15_000 }
    );

    await activate(workspace.getByRole("button", { name: /^Keep C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("New knight");
    await timed("Approve new Asset until Approved", async () => {
      await activate(
        approval.getByRole("button", { name: "Approve new Asset" })
      );
      await expect(approval.getByText("Approved", { exact: true })).toBeVisible(
        { timeout: 15_000 }
      );
    });
    expect(revisions()).toBe(assetCount + 1);
    await s.capture("approved");
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );

    await activate(
      workspace
        .getByRole("navigation", { name: "Editor location" })
        .getByRole("button", { name: "Library" })
    );
    await page.getByRole("button", { name: /^All assets/u }).click();
    const search = page.getByRole("textbox", {
      name: "Search assets",
      exact: true,
    });
    await search.fill("New knight");
    await search.press("Enter");
    await page
      .getByRole("button", { name: "New knight", exact: true })
      .press("Space");
    await s.saveTo(output);
    await timed("Export PNG… until verified", async () => {
      await activate(
        page
          .getByRole("complementary", { name: "Selected result" })
          .getByRole("article", { name: /^Revision /u })
          .getByRole("button", { name: "Export PNG…" })
      );
      await expect(
        page
          .getByRole("region", { name: /^Notifications/u })
          .getByText("new-knight-32.png · 32 × 32 px · verified")
      ).toBeVisible({ timeout: 15_000 });
    });
    const exported = readFileSync(output);
    expect([exported.readUInt32BE(16), exported.readUInt32BE(20)]).toEqual([
      32, 32,
    ]);
    await s.capture("exported");

    await activate(
      page.getByRole("button", { name: "Inspect PNG", exact: true })
    );
    await s.pickPath(output);
    await activate(page.getByRole("button", { name: "Open exported PNG" }));
    await expect(
      page.getByText("Decoded Size: 32 × 32 px", { exact: true })
    ).toBeVisible({ timeout: 15_000 });
    await s.capture("inspected");
  } finally {
    await s.close();
  }
});
