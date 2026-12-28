import { randomFillSync } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import { activate, launchApp, resize, test } from "../harness";

const fixture = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/populated-project/assets/knight/source.png"
);

const drawing = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/real-grid/clean-guided.png"
);

type Session = Awaited<ReturnType<typeof launchApp>>;

/** The same screen at both supported desktop sizes. */
async function captureSizes(s: Session, page: Page, label: string) {
  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one window, one size at a time
    await resize(s.app, page, [width, height]);
    // oxlint-disable-next-line eslint/no-await-in-loop -- one window, one size at a time
    await s.capture(`${label}-${width}`);
  }
}

test("offline PNG import preserves the original and reopens the project copy after it moves", async () => {
  const s = await launchApp();
  try {
    const { page, projectFolder } = s;
    const external = resolve(s.root, "fern.png");
    const moved = resolve(s.root, "fern-moved.png");
    const original = readFileSync(fixture);
    copyFileSync(fixture, external);
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);

    await s.pickPath(projectFolder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByRole("textbox", { name: "Project name" }).fill("Fern");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await expect(
      page.getByRole("tab", { name: "Library", exact: true })
    ).toBeVisible();

    const assets = resolve(projectFolder, "assets");
    await s.pickPath(external);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await expect(
      page.getByRole("img", { name: "Selected PNG preview" })
    ).toBeVisible();
    // The chip shortens long paths; the full path stays in its title.
    await expect(
      page.getByTitle(external, { exact: true }).first()
    ).toBeVisible();
    expect(existsSync(assets)).toBe(false);
    s.note(
      "PNG selection showed the external path (shortened, full path in its title) and preview without creating assets/."
    );
    await s.capture("external-png-preview");

    await activate(page.getByRole("button", { name: "Import and edit" }));
    const editor = page.getByRole("region", { name: "Image editor" });
    await expect(editor).toBeVisible();
    const entries = readdirSync(assets);
    expect(entries).toHaveLength(1);
    const [id] = entries;
    if (!id) {
      throw new Error("Imported Candidate directory is missing");
    }
    const source = resolve(assets, id, "source.png");
    const record = resolve(assets, id, "source.generation.json");
    const recordBytes = readFileSync(record);
    expect(JSON.parse(recordBytes.toString("utf-8"))).toMatchObject({
      kind: "import",
      fileName: "fern.png",
      sourcePath: `assets/${id}/source.png`,
      imagePath: `assets/${id}/source.png`,
    });
    expect(readFileSync(source)).toEqual(original);
    expect(readFileSync(external)).toEqual(original);
    s.note(
      `Confirmation wrote one byte-identical Source and an import sidecar in assets/${id}/. The external PNG bytes matched the original.`
    );
    await s.capture("import-open-in-editor");

    await activate(page.getByRole("button", { name: "Project switcher" }));
    await activate(page.getByRole("menuitem", { name: "Close Project" }));
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    renameSync(external, moved);
    expect(existsSync(external)).toBe(false);
    await page.reload();
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
    await s.pickPath(projectFolder);
    await activate(page.getByRole("button", { name: "Open Project" }));

    const selection = page.getByRole("complementary", {
      name: "Selected result",
    });
    await expect(page.getByTitle(/1 saved result recovered/u)).toBeVisible();
    await expect(
      selection.getByRole("heading", { name: "fern", exact: true })
    ).toBeVisible();
    await expect(selection.getByText("Approval pending")).toBeVisible();
    await expect(
      selection.getByRole("img", { name: "Saved Candidate preview" })
    ).toBeVisible();
    await s.capture("candidate-recovered-after-original-moved");
    await activate(selection.getByRole("button", { name: "Open in Editor" }));
    await expect(editor).toBeVisible();
    await expect(editor).toHaveAttribute("data-result-id", id);
    await expect(
      editor.getByRole("toolbar", { name: "Editor tools" })
    ).toBeVisible();
    await s.capture("recovered-source-open-in-editor");

    expect(readFileSync(moved)).toEqual(original);
    expect(readFileSync(source)).toEqual(original);
    expect(readFileSync(record)).toEqual(recordBytes);
    s.note(
      "After moving the external PNG and reopening offline, the same Candidate opened for editing. The moved file, internal Source and import sidecar retained their bytes."
    );
  } finally {
    await s.close();
  }
});

test("an import keeps its name and sprite size, folds its edits, and can be removed and restored", async () => {
  test.setTimeout(180_000);
  const s = await launchApp();
  try {
    const { page, projectFolder } = s;
    const external = resolve(s.root, "01-fener-bekcisi.png");
    copyFileSync(drawing, external);
    await s.pickPath(projectFolder);
    await activate(
      page.getByRole("button", { name: "Create project", exact: true })
    );
    await page.getByRole("textbox", { name: "Project name" }).fill("Lantern");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));

    const choose = async () => {
      await s.pickPath(external);
      const button = page.getByRole("button", { name: "Import PNG" }).first();
      await activate(button);
      await expect(
        page.getByRole("img", { name: "Selected PNG preview" })
      ).toBeVisible();
    };
    const editor = page.getByRole("region", { name: "Image editor" });
    const toLibrary = async () => {
      await activate(
        editor
          .getByRole("navigation", { name: "Editor location" })
          .getByRole("button", { name: "Library", exact: true })
      );
    };
    const selection = page.getByRole("complementary", {
      name: "Selected result",
    });

    await choose();
    await expect(
      page
        .getByRole("group", { name: "Sprite size" })
        .getByRole("button", { name: "64", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await captureSizes(s, page, "sprite-sizes");
    await activate(page.getByRole("button", { name: "Custom" }));
    await page.getByRole("spinbutton", { name: "Sprite width" }).fill("400");
    await expect(page.getByRole("alert")).toContainText("from 1 to 128 px");
    await captureSizes(s, page, "custom-size-refused");
    await activate(page.getByRole("button", { name: "64", exact: true }));
    await activate(page.getByRole("button", { name: "Import and edit" }));
    await expect(editor).toBeVisible();
    const opened = await editor.getAttribute("data-result-id");
    await activate(editor.getByRole("button", { name: /^Keep C-/u }));
    await activate(
      page.getByRole("button", { name: /^Keep C-.* without it$/u })
    );
    const blocked = page.getByRole("dialog");
    await expect(blocked.getByText("Prepare at 64×64 first")).toBeVisible();
    await captureSizes(s, page, "approval-names-the-size-step");
    await page.keyboard.press("Escape");
    await toLibrary();
    await expect(
      selection.getByRole("button", { name: "Prepare at 64×64" })
    ).toBeEnabled();
    await captureSizes(s, page, "library-asks-for-the-size");

    await choose();
    await expect(
      page.getByRole("region", { name: "Already in this project" })
    ).toBeVisible();
    await captureSizes(s, page, "already-in-this-project");
    await activate(
      page.getByRole("button", { name: /^Open C-\w{4} · 1254×1254$/u })
    );
    await expect(editor).toBeVisible();
    await toLibrary();
    const assets = resolve(projectFolder, "assets");
    expect(readdirSync(assets)).toHaveLength(1);

    await activate(selection.getByRole("button", { name: "Prepare at 64×64" }));
    await activate(page.getByRole("button", { name: "Apply grid" }));
    await expect
      .poll(async () => await editor.getAttribute("data-result-id"))
      .not.toBe(opened);
    await toLibrary();
    await activate(page.getByRole("button", { name: /^Candidates 1$/u }));
    const tile = page.getByRole("button", {
      name: /^01-fener-bekcisi · 64×64 grid/u,
    });
    await expect(tile).toBeVisible();
    await expect(
      selection.getByRole("region", { name: "Earlier steps" })
    ).toContainText("1254×1254 import");
    await captureSizes(s, page, "edits-share-one-card");

    await activate(page.getByRole("button", { name: /^Imported PNGs 1$/u }));
    await expect(
      selection.getByRole("button", { name: /^Open C-\w{4} · 64×64$/u })
    ).toBeVisible();
    await captureSizes(s, page, "import-knows-its-result");
    // The same grid on the original again finds the saved sprite.
    await activate(selection.getByRole("button", { name: "Edit original" }));
    await activate(
      editor
        .getByRole("toolbar", { name: "Editor tools" })
        .getByRole("button", { name: "Grid", exact: true })
    );
    await activate(
      editor.getByRole("button", { name: /^Go back to C-\w{4}$/u })
    );
    await toLibrary();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /^Candidates 1$/u })
    ).toBeVisible();
    expect(readdirSync(assets)).toHaveLength(2);
    await activate(page.getByRole("button", { name: /^Imported PNGs 1$/u }));
    await choose();
    await expect(
      page.getByText(/Its newest result is 64×64 grid\./u)
    ).toBeVisible();
    await captureSizes(s, page, "import-again-names-the-newest-result");
    await activate(page.getByRole("button", { name: "Cancel" }));
    await expect(
      page.getByRole("button", { name: "Import PNG" }).first()
    ).toBeFocused();
    await activate(
      selection.getByRole("button", { name: "Remove its result first" })
    );
    await expect(tile).toHaveAttribute("aria-pressed", "true");
    await expect(tile).toBeFocused();

    const files = () =>
      readdirSync(assets, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => {
          const path = resolve(entry.parentPath, entry.name);
          return [path, readFileSync(path).toString("base64")] as const;
        })
        .toSorted(([first], [second]) => first.localeCompare(second));
    const before = files();
    await activate(selection.getByRole("button", { name: "Remove…" }));
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("Remove 2 results?");
    await captureSizes(s, page, "remove-asks-for-two-results");
    await activate(confirm.getByRole("button", { name: "Remove 2 results" }));
    await expect(tile).toHaveCount(0);
    await s.capture("removed-with-undo");
    expect(files()).toEqual([]);
    await activate(page.getByRole("button", { name: "Undo", exact: true }));
    await expect(tile).toHaveAttribute("aria-pressed", "true");
    expect(files()).toEqual(before);
    s.note(
      `Remove moved ${before.length} files out of assets/. Undo returned every file with the same bytes.`
    );

    await activate(selection.getByRole("button", { name: "Review candidate" }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await expect(approval.getByLabel("Asset name")).toHaveValue(
      "fener bekcisi"
    );
    await captureSizes(s, page, "approval-name-from-the-file");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await activate(page.getByRole("button", { name: /^Candidates 0$/u }));
    await expect(page.getByText("Nothing is waiting")).toBeVisible();
    await captureSizes(s, page, "nothing-is-waiting");
    await activate(page.getByRole("button", { name: /^Imported PNGs 1$/u }));
    await expect(page.getByText("Used in fener bekcisi").first()).toBeVisible();
    await captureSizes(s, page, "import-used-in-an-asset");
    expect(readFileSync(external)).toEqual(readFileSync(drawing));
  } finally {
    await s.close();
  }
});

test("Close answers while a large PNG is imported and nothing is saved afterwards", async () => {
  const s = await launchApp();
  try {
    const { page, projectFolder } = s;
    const external = resolve(s.root, "large.png");
    const png = new PNG({ width: 5000, height: 5000 });
    // Noise does not compress, so the file stays close to 100 MB.
    randomFillSync(png.data);
    writeFileSync(external, PNG.sync.write(png, { deflateLevel: 1 }));

    await s.pickPath(projectFolder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByRole("textbox", { name: "Project name" }).fill("Large");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await s.pickPath(external);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await expect(
      page.getByRole("img", { name: "Selected PNG preview" })
    ).toBeVisible({
      timeout: 30_000,
    });
    await s.capture("large-png-preview");

    await activate(page.getByRole("button", { name: "Import and edit" }));
    const closing = performance.now();
    await activate(page.getByRole("button", { name: "Project switcher" }));
    await activate(page.getByRole("menuitem", { name: "Close Project" }));
    await expect(
      page.getByRole("heading", { name: "Game Art Craft" })
    ).toBeVisible();
    const closed = Math.round(performance.now() - closing);
    const assets = resolve(projectFolder, "assets");
    const saved = () => (existsSync(assets) ? readdirSync(assets) : []);
    const atClose = saved();
    await s.capture("closed-during-large-import");
    await expect
      .poll(() =>
        readdirSync(projectFolder).filter((name) => name.endsWith(".tmp"))
      )
      .toEqual([]);
    await page.waitForTimeout(2000);
    expect(saved()).toEqual(atClose);
    s.note(
      `Close finished ${closed} ms after the import started. Results at Close and two seconds later: ${atClose.length}.`
    );
  } finally {
    await s.close();
  }
});
