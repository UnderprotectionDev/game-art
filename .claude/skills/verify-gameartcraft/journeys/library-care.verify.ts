import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { z } from "zod";

import { activate, launchApp, test } from "../harness";
import type { Session } from "../harness";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);
const knight = resolve(fixtures, "populated-project/assets/knight/source.png");

const asideSchema = z.object({
  schemaVersion: z.literal(1),
  resultId: z.string(),
});
const nameSchema = z.object({
  schemaVersion: z.literal(1),
  assetId: z.string(),
  name: z.string(),
});

function notes<Note>(folder: string, kind: string, schema: z.ZodType<Note>) {
  const directory = resolve(folder, kind);
  return existsSync(directory)
    ? readdirSync(directory).map((file) =>
        schema.parse(
          JSON.parse(readFileSync(resolve(directory, file), "utf-8"))
        )
      )
    : [];
}

async function openProject(s: Session, name: string) {
  const { page } = s;
  await s.pickPath(s.projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill(name);
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await expect(page.getByText("Writable", { exact: true })).toBeVisible();
}

const tab = (page: Page, name: string) =>
  page.getByRole("tab", { name, exact: true });
const views = (page: Page) =>
  page.getByRole("navigation", { name: "Library views" });
const inspector = (page: Page) =>
  page.getByRole("complementary", { name: "Selected result" });

test("keep one Candidate, set the rest aside and bring one back", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page, projectFolder } = s;
  const { root } = s;
  try {
    for (const [index, image] of [
      "target-review/sword-tip-kept.png",
      "target-review/sword-tip-lost.png",
      "real-grid/uncertain-draft.png",
      "real-grid/clean-guided.png",
    ].entries()) {
      s.plan(index + 1, "ok", resolve(fixtures, image));
    }
    await openProject(s, "Tidy");
    await tab(page, "Generate").click();
    await page.getByLabel("Prompt", { exact: true }).fill("Short sword");
    await page
      .getByRole("group", { name: "Target Size" })
      .getByRole("button", { name: "32", exact: true })
      .click();
    await page.getByLabel("Candidate count (1–4)").fill("4");
    await activate(page.getByRole("button", { name: "Generate 4 candidates" }));
    const jobs = tab(page, "Jobs");
    await expect(jobs).toHaveAttribute("aria-description", "4 to review", {
      timeout: 20_000,
    });
    // With results in, reviewing leads and sending again says what it costs.
    await expect(
      page.getByText(
        "These candidates are ready to review. Pressing again sends 4 more requests."
      )
    ).toBeVisible();
    await activate(
      page.getByRole("button", { name: "Review candidates", exact: true })
    );

    await page.getByRole("button", { name: /^Keep C-/u }).click();
    const panel = page.getByRole("dialog", { name: "Approve new Asset" });
    await panel
      .getByRole("button", { name: "Approve", exact: false })
      .last()
      .click();
    await expect(jobs).toHaveAttribute("aria-description", "3 to review");
    await page.keyboard.press("Escape");

    const rest = page.getByRole("button", { name: "Set aside the other 3" });
    await rest.click();
    await expect(jobs).not.toHaveAttribute("aria-description", /to review/u);
    // The button leaves with its work; the keyboard stays on the chosen slot.
    await expect(
      page.getByRole("region", { name: "Slots" }).locator("[aria-pressed=true]")
    ).toBeFocused();
    await expect
      .poll(() => notes(projectFolder, "set-aside", asideSchema).length)
      .toBe(3);
    await s.capture("three-set-aside");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(jobs).toHaveAttribute("aria-description", "3 to review");
    expect(notes(projectFolder, "set-aside", asideSchema)).toHaveLength(0);
    await rest.click();
    await expect(jobs).not.toHaveAttribute("aria-description", /to review/u);

    await tab(page, "Library").click();
    await expect(
      views(page).getByRole("button", { name: /^Candidates 0/u })
    ).toBeVisible();
    await views(page)
      .getByRole("button", { name: /^Set aside 3/u })
      .click();
    await s.capture("library-set-aside-view");
    const tiles = page.locator(".library-tile");
    await tiles.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(tiles.nth(1)).toBeFocused();
    await expect(tiles.nth(1)).toHaveAttribute("aria-pressed", "true");
    // The shelves are one Tab stop, so Tab leaves for the inspector.
    await page.keyboard.press("Tab");
    await expect(page.locator(".library-tile:focus")).toHaveCount(0);
    await inspector(page).getByRole("button", { name: "Bring back" }).click();
    await expect(
      views(page).getByRole("button", { name: /^Set aside 2/u })
    ).toBeVisible();
    await expect(jobs).toHaveAttribute("aria-description", "1 to review");
  } finally {
    await s.close({ keepRoot: true });
  }

  const again = await launchApp({ codex: "fake", root });
  try {
    await activate(
      again.page
        .getByRole("region", { name: "Recent projects" })
        .getByRole("button", { name: /^Tidy/u })
        .first()
    );
    await expect(
      views(again.page).getByRole("button", { name: /^Set aside 2/u })
    ).toBeVisible();
    await expect(tab(again.page, "Jobs")).toHaveAttribute(
      "aria-description",
      "1 to review"
    );
    await again.capture("set-aside-survives-a-relaunch");
  } finally {
    await again.close();
  }
});

test("drop a PNG, then rename, sort and reuse it from the tile menu", async () => {
  const s = await launchApp();
  const { page, projectFolder } = s;
  try {
    await openProject(s, "Care");
    const browser = await page.context().newCDPSession(page);
    const drop = async (files: string[]) => {
      const data = { items: [], files, dragOperationsMask: 1 };
      for (const type of ["dragEnter", "dragOver"] as const) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Drag events must arrive in order
        await browser.send("Input.dispatchDragEvent", {
          type,
          x: 600,
          y: 400,
          data,
        });
      }
      await expect(page.getByText("Drop to import")).toBeVisible();
      await browser.send("Input.dispatchDragEvent", {
        type: "drop",
        x: 600,
        y: 400,
        data,
      });
      await expect(page.getByText("Drop to import")).toBeHidden();
    };
    // From another view, the way a file arrives while something else is open.
    await tab(page, "Art Direction").click();
    await drop([resolve(projectFolder, "project.json")]);
    await expect(
      page.getByText("Only PNG files can be imported.")
    ).toBeVisible();
    await drop([knight]);
    await expect(
      page.getByRole("heading", { name: /^Import source\.png/u })
    ).toBeVisible();
    await s.capture("dropped-png");
    await activate(page.getByRole("button", { name: "Import and edit" }));
    await page.getByRole("button", { name: /^Keep/u }).click();
    const panel = page.getByRole("dialog", { name: "Approve new Asset" });
    await panel.getByLabel("Asset name").fill("Knite");
    await panel
      .getByRole("button", { name: /^Approve/u })
      .last()
      .click();
    await activate(page.getByRole("button", { name: "Open Asset" }));

    const tile = page.locator(".library-tile");
    await expect(tile).toHaveCount(1);
    await tile.click({ button: "right" });
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem")).toHaveText([
      "Open Asset",
      "Edit locally",
      "AI edit…",
      "Use as reference…",
      "Export PNG…",
      "Deliver to Godot…",
      "Rename…",
      "Open Record",
    ]);
    await s.capture("tile-menu");
    await menu.getByRole("menuitem", { name: "Rename…" }).click();
    const rename = page.getByRole("dialog", { name: "Rename Asset" });
    const field = rename.getByLabel("Asset name");
    await expect(field).toBeFocused();
    await field.fill(" ");
    await expect(
      rename.getByRole("button", { name: "Rename", exact: true })
    ).toBeDisabled();
    await field.fill("Knight");
    await field.press("Enter");
    await expect(rename).toBeHidden();
    await expect(
      inspector(page).getByRole("heading", { name: /^Knight · A-/u })
    ).toBeVisible();
    expect(
      notes(projectFolder, "asset-names", nameSchema).map(({ name }) => name)
    ).toStrictEqual(["Knight"]);

    const search = page.getByRole("textbox", { name: "Search assets" });
    await search.fill("knight");
    await expect(
      page.getByRole("heading", { name: "Search results" })
    ).toBeVisible();
    await expect(tile).toHaveCount(1);
    await search.fill("");

    const sort = page.getByRole("combobox", { name: "Sort Library" });
    await sort.click();
    await page.getByRole("option", { name: "Name" }).click();
    await expect(sort).toContainText("Name");

    await tile.dblclick();
    await page.getByRole("button", { name: "New palette…" }).click();
    await expect(tab(page, "Art Direction")).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await expect(page.getByLabel("Palette name")).toHaveValue("Knight");
    await s.capture("palette-from-image");
    await activate(page.getByRole("button", { name: "Save palette" }));
    await expect(
      page.getByRole("form", { name: "Saved palette" })
    ).toBeVisible();
  } finally {
    await s.close();
  }
});

test("reuse a finished request after reopening the project", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page, projectFolder } = s;
  const { root } = s;
  const compose = page.getByLabel("Prompt", { exact: true });
  try {
    s.plan(1, "ok", resolve(fixtures, "real-grid/clean-guided.png"));
    s.plan(2, "fail");
    await openProject(s, "Again");
    await tab(page, "Generate").click();
    await compose.fill("Mossy stone golem");
    await page
      .getByRole("group", { name: "Target Size" })
      .getByRole("button", { name: "32", exact: true })
      .click();
    await page.getByLabel("Candidate count (1–4)").fill("2");
    await activate(page.getByRole("button", { name: "Generate 2 candidates" }));
    await expect(tab(page, "Jobs")).toHaveAttribute(
      "aria-description",
      "1 to review",
      { timeout: 20_000 }
    );
  } finally {
    await s.close({ keepRoot: true });
  }

  const again = await launchApp({ codex: "fake", root });
  try {
    await activate(
      again.page
        .getByRole("region", { name: "Recent projects" })
        .getByRole("button", { name: /^Again/u })
        .first()
    );
    const draft = again.page.getByLabel("Prompt", { exact: true });
    await tab(again.page, "Generate").click();
    await expect(draft).toHaveValue("");
    await draft.fill("A half-written idea");
    await tab(again.page, "Jobs").click();
    await activate(
      again.page.getByRole("button", { name: /Mossy stone golem/u }).first()
    );
    await again.capture("job-with-reuse");
    await activate(
      again.page.getByRole("button", { name: "Reuse request", exact: true })
    );
    await expect(draft).toHaveValue("Mossy stone golem");
    await expect(again.page.getByLabel("Candidate count (1–4)")).toHaveValue(
      "2"
    );
    await expect(
      again.page
        .getByRole("group", { name: "Target Size" })
        .getByRole("button", { name: "32", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    // Every section keeps the panel's side padding.
    const panel = await again.page.locator(".composer-panel").boundingBox();
    for (const title of await again.page
      .locator(".composer-section > h3")
      .all()) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One measurement per heading
      const box = await title.boundingBox();
      expect((box?.x ?? 0) - (panel?.x ?? 0)).toBeGreaterThanOrEqual(16);
    }
    await again.capture("request-in-the-draft");
    await again.page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(draft).toHaveValue("A half-written idea");

    // Same prompt, other settings: still a replaced draft, still undoable.
    const count = again.page.getByLabel("Candidate count (1–4)");
    const undo = again.page.getByRole("button", { name: "Undo", exact: true });
    const reuse = async () => {
      await tab(again.page, "Jobs").click();
      await activate(
        again.page.getByRole("button", { name: "Reuse request", exact: true })
      );
    };
    await expect(undo).toBeHidden();
    await draft.fill("Mossy stone golem");
    await count.fill("3");
    await reuse();
    await expect(count).toHaveValue("2");
    await undo.click();
    await expect(count).toHaveValue("3");
    await expect(undo).toBeHidden();
    // A newer draft is never overwritten by an older Undo.
    await reuse();
    await expect(undo).toBeVisible();
    await draft.fill("Mossy stone golem with a crown");
    await expect(undo).toBeHidden();
    await expect(draft).toHaveValue("Mossy stone golem with a crown");

    expect(readFileSync(resolve(root, "codex-home/count"), "utf-8")).toContain(
      "2"
    );
    expect(existsSync(projectFolder)).toBe(true);
  } finally {
    await again.close();
  }
});
