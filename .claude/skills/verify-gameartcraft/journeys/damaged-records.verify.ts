import { createHash } from "node:crypto";
import {
  copyFileSync,
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from "node:fs";
import { relative, resolve, toNamespacedPath } from "node:path";

import { expect } from "@playwright/test";

import { activate, launchApp, resize, test } from "../harness";

// The default combines the two Revisions from the approval journey with
// populated-project's records and candidate, deliberately omitting source.png.
const supplied = process.env.GAC_VERIFY_DAMAGED_PROJECT;
const damagedProject =
  supplied ??
  resolve(
    import.meta.dirname,
    "../../../../crates/core/tests/fixtures/damaged-project"
  );
const healthyAsset =
  process.env.GAC_VERIFY_HEALTHY_ASSET ??
  (supplied === undefined ? "Amber knight R2" : /^Asset [0-9a-f]{8}$/u);

function hashes(root: string) {
  const files = new Map<string, string>();
  const walk = (directory: string) => {
    for (const name of readdirSync(directory)) {
      // The live writer holds an exclusive lock on Windows.
      if (directory === root && name === ".gameartcraft.lock") {
        continue;
      }
      const path = resolve(directory, name);
      if (statSync(path).isDirectory()) {
        walk(path);
      } else {
        files.set(
          relative(root, path),
          createHash("sha256").update(readFileSync(path)).digest("hex")
        );
      }
    }
  };
  walk(root);
  return files;
}

test("a project with damaged records opens, lists them and still edits and exports a healthy Asset", async () => {
  const s = await launchApp();
  try {
    const { app, page } = s;
    const folder = resolve(s.root, "damaged-project");
    cpSync(damagedProject, folder, { recursive: true });
    const before = hashes(folder);

    await s.pickPath(folder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await resize(app, page, [774, 820]);
    const notice = page
      .getByRole("status")
      .filter({ hasText: "couldn't be read" });
    await expect(notice).toBeVisible();
    const title = (await notice.textContent()) ?? "";
    const count = Number(/(?<count>\d+) records?/u.exec(title)?.groups?.count);
    await s.capture("damaged-records-notice");
    await activate(notice.getByRole("button", { name: "Show files" }));
    // Files are grouped under their reason, one nested list per reason.
    const rows = page
      .getByRole("list", { name: "Damaged records" })
      .getByRole("list")
      .getByRole("listitem");
    await expect(rows).toHaveCount(count);
    const missing = notice.getByRole("list", { name: "Image file is missing" });
    const dependent = notice.getByRole("list", {
      name: "Built from a damaged record",
    });
    const missingCount = await missing.getByRole("listitem").count();
    if (supplied === undefined) {
      expect(count).toBe(2);
      expect(missingCount).toBe(1);
      await expect(dependent.getByRole("listitem")).toHaveCount(1);
    }
    if (missingCount > 0) {
      await expect(
        notice.getByText("Restore the missing PNGs", { exact: false })
      ).toBeVisible();
      const paths = await missing
        .getByRole("listitem")
        .evaluateAll((items) =>
          items.map((row) => row.querySelector("code")?.textContent ?? "")
        );
      for (const path of paths) {
        expect(path).toMatch(/\.png$/u);
        expect(existsSync(resolve(folder, path))).toBe(false);
      }
      const marker = test.info().outputPath("revealed-folder.txt");
      await app.evaluate(({ shell }, markerPath) => {
        shell.openPath = async (currentFolder) => {
          const fs = process.getBuiltinModule("node:fs");
          if (fs === undefined) {
            throw new Error("Missing filesystem module");
          }
          fs.writeFileSync(markerPath, currentFolder);
          return await Promise.resolve("");
        };
      }, marker);
      const reveal = page.getByRole("button", {
        name: /^Show project in (?:Finder|File Explorer)$/u,
        exact: true,
      });
      await expect(reveal).toBeInViewport();
      await activate(reveal);
      await expect.poll(() => existsSync(marker)).toBe(true);
      expect(
        toNamespacedPath(realpathSync(readFileSync(marker, "utf-8")))
      ).toBe(toNamespacedPath(realpathSync(folder)));
    }
    s.note(
      `${missingCount} missing PNGs and ${await dependent.getByRole("listitem").count()} dependent records.`
    );
    await s.capture("damaged-records-listed");
    await resize(app, page, [1440, 900]);
    const example = (await rows.first().textContent()) ?? "";
    s.note(
      `Open succeeded with ${count} damaged records listed, for example: ${example}`
    );

    await activate(
      page.getByRole("button", { name: "AI Connection", exact: true })
    );
    const connection = page.getByRole("region", {
      name: "AI Connection",
      exact: true,
    });
    const enable = connection.getByRole("switch", { name: "Enable Codex" });
    if ((await enable.getAttribute("aria-checked")) === "true") {
      await activate(enable);
      await expect(enable).toHaveAttribute("aria-checked", "false");
    }
    await activate(connection.getByRole("button", { name: "Back to Library" }));
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await expect(
      page
        .getByText("Codex is off. Enable it in AI Connection.", { exact: true })
        .filter({ visible: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Open AI Connection", exact: true })
    ).toBeVisible();
    await s.capture("generate-codex-off");
    await page.getByRole("tab", { name: "Library", exact: true }).click();

    // A healthy approved Asset opens in the editor.
    await page.getByRole("button", { name: /^All assets/u }).click();
    const asset = page.getByRole("button", { name: healthyAsset }).first();
    const assetName =
      (await asset.getAttribute("aria-label")) ?? "Healthy Asset";
    await asset.press("Space");
    const active = page
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    await expect(active).toHaveCount(1);
    const aiEdit = active.getByRole("button", { name: "AI edit…" });
    await expect(aiEdit).toBeDisabled();
    await expect(aiEdit).toHaveAttribute(
      "title",
      "Codex is off. Enable it in AI Connection."
    );
    await asset.dblclick();
    const detail = page.getByRole("region", {
      name: "Asset detail",
      exact: true,
    });
    await expect(
      detail.getByRole("button", { name: "AI Edit" })
    ).toBeDisabled();
    await expect(
      detail.getByText("Codex is off. Enable it in AI Connection.")
    ).toBeVisible();
    await s.capture("healthy-asset-codex-off");
    await activate(
      page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("button", { name: "Library", exact: true })
    );
    await asset.press("Space");
    await activate(active.getByRole("button", { name: "Edit locally" }));
    const editor = page.getByRole("region", { name: "Image editor" });
    await expect(
      editor.getByRole("status", { name: "Editor status" })
    ).toContainText("Editing from Revision");
    await s.capture("healthy-asset-in-editor");

    // The same Asset exports a decoded PNG.
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library", exact: true })
      .click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await asset.press("Space");
    await activate(active.getByRole("button", { name: "Review export" }));
    const receipts = page.getByRole("region", { name: "PNG export" });
    await expect(receipts).toBeVisible();
    const output = resolve(s.root, "healthy-export.png");
    await s.saveTo(output);
    await activate(
      receipts.getByRole("button", { name: "Export PNG", exact: true })
    );
    await expect(
      receipts.getByRole("heading", { name: "Decoded from disk" })
    ).toBeVisible();
    await s.capture("healthy-asset-exported");
    const png = readFileSync(output);
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    if (supplied === undefined) {
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([64, 64]);
    }
    copyFileSync(output, test.info().outputPath("healthy-export.png"));
    s.note(
      `${assetName} exported as a ${png.readUInt32BE(16)} × ${png.readUInt32BE(20)} PNG (copy: healthy-export.png).`
    );

    // Every file that existed before the open is unchanged and still there.
    const after = hashes(folder);
    for (const [path, hash] of before) {
      expect(after.get(path), path).toBe(hash);
    }
    const added = [...after.keys()].filter((path) => !before.has(path));
    s.note(
      `${before.size} existing files are byte-identical after open, edit and export. New files: ${added.join(", ") || "none"}.`
    );
  } finally {
    await s.close();
  }
});

test("Library summarizes Previous revisions and Imported PNGs in their own search scopes", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const folder = resolve(s.root, "library-scope");
    cpSync(damagedProject, folder, { recursive: true });
    await s.pickPath(folder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    const toolbar = page.locator(".library-toolbar");
    const views = page.getByRole("navigation", { name: "Library views" });
    const previous = views.getByRole("button", {
      name: /^Previous revisions/u,
    });
    await activate(previous);
    const previousCount = (await previous.locator("small").textContent()) ?? "";
    const revisionNoun =
      previousCount === "1" ? "previous revision" : "previous revisions";
    expect(Number(previousCount)).toBeGreaterThan(0);
    await s.capture("previous-revisions-count");
    await expect(
      toolbar.getByText(`${previousCount} ${revisionNoun}`, { exact: false })
    ).toBeVisible();

    const search = page.getByRole("textbox", { name: "Search assets" });
    await search.fill("no-such-asset-00000");
    await expect(
      toolbar.getByText(`0 of ${previousCount} ${revisionNoun}`, {
        exact: true,
      })
    ).toBeVisible();
    await s.capture("no-previous-revisions-match");
    await search.fill("");
    const imported = views.getByRole("button", { name: /^Imported PNGs/u });
    await activate(imported);
    const importCount = (await imported.locator("small").textContent()) ?? "";
    expect(Number(importCount)).toBeGreaterThan(0);
    const importedNoun = importCount === "1" ? "imported PNG" : "imported PNGs";
    await s.capture("imported-pngs-count");
    await expect(
      toolbar.getByText(`${importCount} ${importedNoun}`, { exact: false })
    ).toBeVisible();
    await search.fill("no-such-asset-00000");
    await expect(
      toolbar.getByText(`0 of ${importCount} ${importedNoun}`, { exact: true })
    ).toBeVisible();
    await s.capture("no-imports-match");
    s.note(
      `Reopened project has ${previousCount} ${revisionNoun} and ${importCount} ${importedNoun}.`
    );
  } finally {
    await s.close();
  }
});
