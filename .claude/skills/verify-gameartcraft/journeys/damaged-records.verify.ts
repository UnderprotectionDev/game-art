import { createHash } from "node:crypto";
import {
  copyFileSync,
  cpSync,
  readdirSync,
  readFileSync,
  statSync,
} from "node:fs";
import { relative, resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { activate, launchApp } from "../harness";

/**
 * A project folder with damaged records, for example a copy of a user's
 * project. The journey copies it again, so the given folder is never opened.
 */
const damagedProject = process.env.GAC_VERIFY_DAMAGED_PROJECT;

function hashes(root: string) {
  const files = new Map<string, string>();
  const walk = (directory: string) => {
    for (const name of readdirSync(directory)) {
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
  test.skip(
    damagedProject === undefined,
    "Set GAC_VERIFY_DAMAGED_PROJECT to a damaged project folder"
  );
  const s = await launchApp();
  try {
    const { page } = s;
    const folder = resolve(s.root, "damaged-project");
    cpSync(damagedProject ?? "", folder, { recursive: true });
    const before = hashes(folder);

    await s.pickPath(folder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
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
    await s.capture("damaged-records-listed");
    const example = (await rows.first().textContent()) ?? "";
    s.note(
      `Open succeeded with ${count} damaged records listed, for example: ${example}`
    );

    // A healthy approved Asset opens in the editor.
    await page.getByRole("button", { name: /^All assets/u }).click();
    const asset = page
      .getByRole("button", { name: /^Asset [0-9a-f]{8}$/u })
      .first();
    const label = await asset.textContent();
    const assetName = label?.trim() ?? "";
    await activate(asset);
    const active = page
      .getByRole("article")
      .filter({ hasText: "Active Revision" });
    await expect(active).toHaveCount(1);
    await activate(active.getByRole("button", { name: "Edit locally" }));
    const editor = page.getByRole("region", { name: "Image editor" });
    await expect(
      editor.getByRole("status", { name: "Editor status" })
    ).toContainText("Viewing approved Revision");
    await s.capture("healthy-asset-in-editor");

    // The same Asset exports a decoded PNG.
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library", exact: true })
      .click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    await activate(asset);
    await activate(
      page
        .getByRole("complementary", { name: "Selected result" })
        .getByRole("article", { name: /^Revision /u })
        .getByRole("button", { name: "Export PNG…" })
    );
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
