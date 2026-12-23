import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import { activate, launchApp, test } from "../harness";

const fixture = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/populated-project/assets/knight/source.png"
);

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
      selection.getByRole("heading", {
        name: new RegExp(` · C-${id.slice(0, 4).toUpperCase()}$`, "u"),
      })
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
