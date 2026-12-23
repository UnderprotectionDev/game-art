import {
  copyFileSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import { activate, launchApp, test } from "../harness";

const fixture = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/populated-project/assets/knight/source.png"
);

test("create in a chosen folder, preserve project files and hand off the single writer", async () => {
  const s = await launchApp();
  try {
    const { page, projectFolder } = s;
    const marker = resolve(projectFolder, "existing.txt");
    const manifest = resolve(projectFolder, "gameartcraft.json");
    writeFileSync(marker, "An existing file in the chosen folder.");

    await activate(
      page.getByRole("button", { name: "Create project", exact: true })
    );
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Ormancı Platformer");
    await s.pickPath(projectFolder);
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await s.capture("chosen-project-folder");
    await activate(page.getByRole("button", { name: "Create Project" }));
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    const manifestBytes = readFileSync(manifest);
    expect(JSON.parse(manifestBytes.toString())).toMatchObject({
      schemaVersion: 1,
      name: "Ormancı Platformer",
    });
    expect(readFileSync(marker, "utf-8")).toBe(
      "An existing file in the chosen folder."
    );
    s.note(
      "gameartcraft.json was created in the chosen folder beside the untouched existing.txt."
    );
    await s.capture("project-created");

    const original = resolve(s.root, "knight.png");
    copyFileSync(fixture, original);
    await s.pickPath(original);
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "HD", exact: true }).click();
    await activate(page.getByRole("button", { name: "Import and edit" }));
    await expect(
      page.getByRole("region", { name: "Image editor" })
    ).toBeVisible();
    const entries = readdirSync(resolve(projectFolder, "assets"));
    expect(entries).toHaveLength(1);
    const directory = resolve(projectFolder, "assets", entries[0] ?? "");
    const source = resolve(directory, "source.png");
    const record = resolve(directory, "source.generation.json");
    const sourceBytes = readFileSync(source);
    const recordBytes = readFileSync(record);
    expect(sourceBytes).toEqual(readFileSync(original));
    await s.capture("project-populated");

    const contender = await launchApp();
    try {
      await contender.pickPath(projectFolder);
      await activate(
        contender.page.getByRole("button", {
          name: "Open project…",
          exact: true,
        })
      );
      await expect(contender.page.getByRole("alert")).toContainText(
        "Another Game Art Craft window owns this folder"
      );
      await contender.capture("second-writer-blocked");
      expect(readFileSync(manifest)).toEqual(manifestBytes);
      expect(readFileSync(source)).toEqual(sourceBytes);
      expect(readFileSync(record)).toEqual(recordBytes);

      await activate(page.getByRole("button", { name: "Project switcher" }));
      await activate(page.getByRole("menuitem", { name: "Close Project" }));
      await expect(
        page.getByRole("heading", { name: "Game Art Craft" })
      ).toBeVisible();
      await s.capture("project-closed");

      await activate(
        contender.page.getByRole("button", { name: "Retry", exact: true })
      );
      await expect(
        contender.page.getByText("Writable", { exact: true })
      ).toBeVisible();
      await expect(
        contender.page.getByText("Ormancı Platformer", { exact: true })
      ).toBeVisible();
      await expect(
        contender.page.getByTitle(/1 saved results? recovered/u)
      ).toBeVisible();
      await activate(
        contender.page.getByRole("button", {
          name: "Candidates 1",
          exact: true,
        })
      );
      await expect(
        contender.page
          .getByRole("region", { name: "Awaiting approval 1" })
          .getByRole("button", { name: /Import · 2×2 Approval pending/u })
      ).toBeVisible();
      await expect(
        contender.page.getByRole("img", { name: "Saved Candidate preview" })
      ).toBeVisible();
      await contender.capture("project-reopened-by-second-instance");
      expect(readFileSync(manifest)).toEqual(manifestBytes);
      expect(readFileSync(source)).toEqual(sourceBytes);
      expect(readFileSync(record)).toEqual(recordBytes);
      s.note(
        `Manifest, assets/${entries[0]}/source.png and source.generation.json were byte-identical before contention and after reopen.`
      );
    } finally {
      await contender.close();
    }
  } finally {
    await s.close();
  }
});
