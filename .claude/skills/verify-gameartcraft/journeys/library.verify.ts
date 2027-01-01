import { createHash } from "node:crypto";
import { cpSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import {
  openJob,
  slotFacts,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import {
  activate,
  importAtSourceSize,
  launchApp,
  resize,
  test,
} from "../harness";

const fixture = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/populated-project"
);
const prompt = "A knight with a blue shield";
const assetName = "Blue Shield Knight";

test("find a candidate by its portable project path", async () => {
  const s = await launchApp();
  try {
    const { page, projectFolder } = s;
    cpSync(fixture, projectFolder, { recursive: true });
    await s.pickPath(projectFolder);
    await activate(page.getByRole("button", { name: "Open project…" }));
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await activate(page.getByRole("button", { name: /^Candidates \d+$/u }));
    const search = page.getByRole("textbox", { name: "Search assets" });
    const knight = page.getByRole("button", { name: "AI Candidate 33333333" });
    await expect(knight).toBeVisible();
    await search.fill("assets/knight/missing.png");
    await expect(knight).toBeHidden();
    await activate(page.getByRole("button", { name: "Clear search" }));
    await expect(knight).toBeVisible();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("");
    await search.fill("assets/knight/source.png");
    await expect(knight).toBeVisible();
    await s.capture("portable-candidate-path");
  } finally {
    await s.close();
  }
});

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
    await activate(
      page.getByRole("button", { name: "Review candidates", exact: true })
    );
    await expect(
      page.getByText("1 to review", { exact: true }).first()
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
      /Grid 32×32 (?:· .*)?· saved/u
    );

    await activate(editor.getByRole("button", { name: /^Keep C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill(assetName);
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await s.capture("knight-approved");
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    const published = readdirSync(resolve(projectFolder, "assets"));
    const receipt = approval.locator(".approval-receipt-asset");
    await activate(
      editor.getByRole("button", { name: "Approved", exact: true })
    );
    await expect(receipt).toContainText(assetName);
    await expect(
      approval.getByRole("button", { name: "Approve new Asset", exact: true })
    ).toHaveCount(0);
    expect(readdirSync(resolve(projectFolder, "assets"))).toEqual(published);
    await s.capture("reopened-approval-keeps-one-asset");
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Jobs" })
      .click();
    await openJob(page, prompt);
    await s.capture("job-source-after-derived-approval");
    await expect(slotFacts(page)).toContainText(assetName);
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
    await expect(tile.getByText("32 × 32 px", { exact: true })).toBeVisible();
    await expect(tile).toHaveAccessibleDescription("32 × 32 px");
    await expect(tile.locator("img")).toHaveCSS("width", "96px");
    await expect(tile.locator("img")).toHaveCSS("image-rendering", "pixelated");
    await expect(page.getByRole("button", { name: "All 1 ›" })).toHaveCount(0);
    await s.capture("approved-shelf-size");
    await tile.dblclick();
    await activate(detail.getByRole("button", { name: "Edit tags" }));
    const tags = page.getByRole("dialog", { name: "Edit Asset tags" });
    await tags.getByRole("textbox", { name: "New tag" }).fill("Characters");
    await activate(tags.getByRole("button", { name: "Save tags" }));
    await expect(
      detail.getByRole("region", { name: "Asset tags" }).getByText("Characters")
    ).toBeVisible();
    await s.capture("knight-tag-saved");
    const breadcrumb = detail.getByRole("navigation", { name: "Breadcrumb" });
    await activate(
      breadcrumb.getByRole("button", { name: "Characters", exact: true })
    );
    await expect(
      page.getByRole("heading", { name: "Characters", level: 1 })
    ).toBeFocused();
    await s.capture("characters-shelf");
    await activate(
      page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("button", { name: "Library", exact: true })
    );
    await expect(tile).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: "Selected result" })
    ).toContainText("AI generation");
    await tile.dblclick();
    const viewport = detail.getByRole("application", { name: /^Canvas/u });
    const canvas = viewport.locator("canvas").first();
    await expect(canvas).toBeInViewport({ ratio: 0.99 });
    await viewport.press("1");
    await expect
      .poll(
        async () =>
          await canvas.evaluate((el) =>
            Math.round(
              el.getBoundingClientRect().width * window.devicePixelRatio
            )
          )
      )
      .toBe(32);
    await viewport.press("0");
    await expect(canvas).toBeInViewport({ ratio: 0.99 });
    await expect
      .poll(
        async () =>
          await canvas.evaluate((el) => el.getBoundingClientRect().width)
      )
      .toBeGreaterThan(32);
    await s.capture("library-fit");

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
    const search = page.getByRole("textbox", { name: "Search assets" });
    await search.fill("unrelated dragon");
    await expect(
      page.getByRole("heading", { name: "No matching Assets" })
    ).toBeVisible();
    await search.fill("blue shield");
    await expect(tile).toBeVisible();
    const characters = page
      .getByRole("navigation", { name: "Shelves" })
      .getByRole("button", { name: "Characters 1" });
    await activate(characters);
    await expect(tile).toBeVisible();
    await s.capture("tagged-knight-in-search");
    // Coming back and changing the view keeps the keyboard on its row.
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await expect(tile).toBeVisible();
    await activate(allAssets);
    await expect(tile).toBeVisible();
    await expect(allAssets).toBeFocused();
    await activate(characters);
    await expect(tile).toBeVisible();
    await expect(characters).toBeFocused();

    await tile.dblclick();
    await activate(detail.getByRole("tab", { name: "Record", exact: true }));
    const record = detail.getByRole("tabpanel", { name: "Record" });
    await record.getByText("Show full prompt").click();
    await expect(record.getByText(prompt, { exact: true })).toBeVisible();
    await record.getByText("Sent instructions", { exact: true }).click();
    const instructions = record
      .locator("details")
      .filter({ hasText: "Sent instructions" })
      .locator("p");
    await expect(instructions).toContainText(prompt);
    const sent = await instructions.textContent();
    expect(sent).not.toBe(prompt);
    expect(
      JSON.parse(
        readFileSync(resolve(sourcePath, "../source.generation.json"), "utf-8")
      )
    ).toMatchObject({ generation: { prompt, sentSettings: { prompt: sent } } });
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
    await openJob(page, prompt);
    await page.getByRole("button", { name: /^Review C-/u }).click();
    await activate(page.getByRole("button", { name: "Open in Editor" }));
    await editor
      .getByRole("toolbar", { name: "Editor tools" })
      .getByRole("button", { name: "Grid", exact: true })
      .click();
    await inspector
      .getByRole("group", { name: "Target size" })
      .getByRole("button", { name: "64", exact: true })
      .click();
    await activate(inspector.getByRole("button", { name: "Apply grid" }));
    await expect(active.getByLabel("Lineage")).toContainText(
      /Grid 64×64 (?:· .*)?· saved/u
    );
    await activate(editor.getByRole("button", { name: /^Keep C-/u }));
    await approval.getByLabel("Asset name").fill("Knight alternate size");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Jobs" })
      .click();
    await openJob(page, prompt);
    await expect(slotFacts(page)).toContainText("Blue Shield Knight");
    await expect(slotFacts(page)).toContainText("Knight alternate size");
    await s.capture("both-approved-results-from-one-source");
  } finally {
    await s.close();
  }
});

test("an open Record shows the final turn status when the AI turn ends", async () => {
  const s = await launchApp({ codex: "fake" });
  try {
    const { page, projectFolder } = s;
    s.plan(1, "hold");
    await s.pickPath(projectFolder);
    await activate(
      page.getByRole("button", { name: "Create project", exact: true })
    );
    await page.getByRole("textbox", { name: "Project name" }).fill("Turn");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByLabel("Candidate count (1–4)").fill("1");
    await page.getByLabel("Prompt", { exact: true }).fill(prompt);
    await activate(page.getByRole("button", { name: "Generate 1 candidate" }));
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await activate(page.getByRole("button", { name: /^Candidates 1$/u }));
    await page.locator(".library-candidate-tile").dblclick();
    const detail = page.getByRole("region", {
      name: "Candidate detail",
      exact: true,
    });
    await activate(detail.getByRole("tab", { name: "Record", exact: true }));
    const record = detail.getByRole("tabpanel", { name: "Record" });
    const evidence = record.getByRole("complementary", {
      name: "Record inspector",
    });
    await expect(evidence).toContainText(/Turn\s*Unknown/u);
    await evidence.getByText("Turn", { exact: true }).scrollIntoViewIfNeeded();
    await s.capture("record-open-while-turn-runs");

    s.release(1);
    await expect(evidence).toContainText(/Turn\s*Completed/u);
    await s.capture("same-record-after-turn-ends");
    s.note("The open Record changed from Unknown to Completed by itself.");
    await openJob(page, prompt);
    await expect(
      page.getByText("1 to review", { exact: true }).first()
    ).toBeVisible();
    await s.capture("jobs-shows-the-same-result");
  } finally {
    await s.close();
  }
});

test("large Candidate fits on open and pans to the corners without scrollbars", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    await s.pickPath(s.projectFolder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByRole("textbox", { name: "Project name" }).fill("Canvas");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await s.pickPath(resolve(fixture, "../real-grid/character-a.png"));
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await page.getByRole("button", { name: "Custom" }).press("Enter");
    await page.getByRole("spinbutton", { name: "Sprite width" }).fill("32");
    await page.getByRole("spinbutton", { name: "Sprite height" }).fill("32");
    await activate(page.getByRole("button", { name: "Import and edit" }));
    await page
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library", exact: true })
      .click();
    await page.getByRole("button", { name: /^Candidates 1$/u }).click();
    const tile = page.locator(".library-candidate-tile").first();
    await tile.dblclick();
    const pane = page.getByRole("application", { name: /^Canvas/u });
    const canvas = pane.locator("canvas").first();
    await expect(canvas).toBeInViewport({ ratio: 0.99 });
    await expect(pane).toHaveCSS("overflow", "clip");
    await s.capture("large-candidate-fit");
    await pane.hover();
    await page.mouse.wheel(0, -100);
    await expect(
      page.getByRole("button", { name: "Fit", exact: true })
    ).toHaveAttribute("aria-pressed", "false");
    await pane.press("1");
    await expect
      .poll(
        async () =>
          await canvas.evaluate((el) =>
            Math.round(
              el.getBoundingClientRect().height * window.devicePixelRatio
            )
          )
      )
      .toBe(1374);
    await pane.press("+");
    await pane.press("+");
    const bounds = await pane.boundingBox();
    if (!bounds) {
      throw new Error("Missing viewport");
    }
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 2600, y + 3000, { steps: 4 });
    await page.mouse.up();
    const corner = async (end: boolean) => {
      const box = await canvas.boundingBox();
      if (!box) {
        return false;
      }
      return end
        ? box.x + box.width <= bounds.x + bounds.width &&
            box.y + box.height <= bounds.y + bounds.height
        : box.x >= bounds.x && box.y >= bounds.y;
    };
    await expect.poll(async () => await corner(false)).toBe(true);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 5000, y - 6000, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => await corner(true)).toBe(true);
    await pane.press("0");
    await expect(canvas).toBeInViewport({ ratio: 0.99 });

    await activate(
      page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("button", { name: "Library", exact: true })
    );
    await expect(pane).toHaveCount(0);
    await tile.dblclick();
    await expect(canvas).toBeInViewport({ ratio: 0.99 });
    await pane.press("1");
    await expect(
      page
        .getByRole("region", { name: "Candidate detail" })
        .getByRole("button", { name: "1:1", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await s.capture("large-candidate-actual-size-after-reopen");
  } finally {
    await s.close();
  }
});

test("keeps the selected Asset and tag actions reachable at three Library widths", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Create project", exact: true })
    );
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Narrow Library");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await s.pickPath(
      resolve(fixture, "../background-transparency/real/potion/gradual-64.png")
    );
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await importAtSourceSize(page);
    const editor = page.getByRole("region", { name: "Image editor" });
    await activate(editor.getByRole("button", { name: /^Keep C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Amber Potion");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await editor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" })
      .click();
    await page.getByRole("button", { name: /^All assets/u }).click();
    const tile = page.getByRole("button", {
      name: /^Amber Potion/u,
    });
    await tile.click();
    await resize(s.app, page, [1440, 880]);
    await expect(
      page.getByRole("complementary", { name: "Selected result" })
    ).toBeVisible();
    await s.capture("wide-selected-asset");
    await resize(s.app, page, [1037, 820]);
    const open = page.getByRole("button", { name: "Open Asset" });
    await expect(open).toBeVisible();
    const shelvesBounds = await open.boundingBox();
    expect(shelvesBounds).not.toBeNull();
    await s.capture("selected-asset-in-narrow-shelves");
    await page.getByRole("button", { name: "List", exact: true }).click();
    await s.capture("selected-asset-in-narrow-list");
    await expect(open).toBeVisible();
    const listBounds = await open.boundingBox();
    expect(listBounds?.x).toBe(shelvesBounds?.x);
    expect(listBounds?.y).toBe(shelvesBounds?.y);
    await resize(s.app, page, [774, 820]);
    await activate(open);
    const detail = page.getByRole("region", {
      name: "Asset detail",
      exact: true,
    });
    const preview = detail.getByRole("region", { name: "Image preview" });
    await expect(preview).toBeInViewport();
    await expect(detail.locator(".library-ai-notice")).toHaveCount(1);
    await s.capture("detail-at-774");
    await activate(detail.getByRole("button", { name: "Edit tags" }));
    const tags = page.getByRole("dialog", { name: "Edit Asset tags" });
    const draft = tags.getByRole("textbox", { name: "New tag" });
    const save = tags.getByRole("button", { name: "Save tags" });
    await draft.fill("Loot");
    const oldSave = await save.evaluate((button) =>
      button instanceof HTMLElement ? button.offsetTop : null
    );
    await draft.press("Enter");
    await expect(draft).toBeFocused();
    await expect
      .poll(
        async () =>
          await save.evaluate((button) =>
            button instanceof HTMLElement ? button.offsetTop : null
          )
      )
      .toBe(oldSave);
    await s.capture("tag-draft-keeps-save-position");
    await activate(save);
    await expect(
      detail.getByRole("region", { name: "Asset tags" }).getByText("Loot")
    ).toBeVisible();
    await activate(
      detail
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("button", { name: "Library" })
    );
    await expect(tile).toBeFocused();
    await expect(open).toBeVisible();
    await page.getByRole("button", { name: "Shelves", exact: true }).click();
    await expect(open).toBeVisible();
    await s.capture("after-detail-return");
  } finally {
    await s.close();
  }
});

test("opens a selected Candidate and Asset by mouse and keyboard at 1280 and 1440 px", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    await s.pickPath(s.projectFolder);
    await activate(
      page.getByRole("button", { name: "Create project", exact: true })
    );
    await page.getByRole("textbox", { name: "Project name" }).fill("Open");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await s.pickPath(
      resolve(fixture, "../background-transparency/real/potion/gradual-64.png")
    );
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await importAtSourceSize(page);
    const editor = page.getByRole("region", { name: "Image editor" });
    const toLibrary = async () => {
      await editor
        .getByRole("navigation", { name: "Editor location" })
        .getByRole("button", { name: "Library" })
        .click();
    };
    await toLibrary();
    const inspector = page.getByRole("complementary", {
      name: "Selected result",
    });
    const libraryTab = page.getByRole("tab", { name: "Library", exact: true });
    const proveOpen = async (
      tile: ReturnType<typeof page.getByRole>,
      detail: ReturnType<typeof page.getByRole>,
      action: "Open Asset" | "Double-click",
      width: number
    ) => {
      await tile.click();
      await expect(tile).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByText(/double-click to open/iu)).toHaveCount(0);
      await s.capture(`${width}-${action}-in-inspector`);
      // A Candidate's inspector keeps its buttons for review and editing.
      await (action === "Open Asset"
        ? activate(inspector.getByRole("button", { name: action, exact: true }))
        : tile.dblclick());
      await expect(detail).toBeVisible();
      await s.capture(`${width}-${action}-detail`);
      await page.keyboard.press("Escape");
      await expect(detail).toBeHidden();
      await expect(tile).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(detail).toBeVisible();
      await libraryTab.click();
      await expect(detail).toBeHidden();
      await expect(tile).toBeFocused();
      await expect(tile).toHaveAttribute("aria-pressed", "true");
      s.note(
        `${width} px: ${action} opened the detail, Escape and the Library tab returned focus to the selected card, Enter reopened it.`
      );
    };

    const candidates = page.getByRole("button", { name: /^Candidates 1$/u });
    const candidate = page.locator(".library-candidate-tile").first();
    const candidateDetail = page.getByRole("region", {
      name: "Candidate detail",
    });
    const candidateAt = async (width: number) => {
      await resize(s.app, page, [width, 880]);
      await candidates.click();
      await proveOpen(candidate, candidateDetail, "Double-click", width);
      await expect(candidates).toHaveAttribute("aria-pressed", "true");
    };
    await candidateAt(1440);
    await candidateAt(1280);

    await activate(inspector.getByRole("button", { name: "Open in Editor" }));
    await activate(editor.getByRole("button", { name: /^Keep C-/u }));
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByLabel("Asset name").fill("Amber Potion");
    await activate(approval.getByRole("button", { name: "Approve new Asset" }));
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await activate(
      approval.getByRole("button", { name: "Close", exact: true }).last()
    );
    await toLibrary();
    await page.getByRole("button", { name: /^All assets/u }).click();
    const asset = page.getByRole("button", { name: /^Amber Potion/u });
    const assetDetail = page.getByRole("region", {
      name: "Asset detail",
      exact: true,
    });
    const assetAt = async (width: number) => {
      await resize(s.app, page, [width, 880]);
      await proveOpen(asset, assetDetail, "Open Asset", width);
    };
    await assetAt(1440);
    await assetAt(1280);
  } finally {
    await s.close();
  }
});
