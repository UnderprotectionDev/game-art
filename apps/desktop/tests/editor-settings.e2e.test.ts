import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import {
  activate,
  launchApp,
} from "../../../.claude/skills/verify-gameartcraft/harness";
import type { Session } from "../../../.claude/skills/verify-gameartcraft/harness";
import { createPalette } from "./art-direction-helpers";
import { test } from "./close-app";
import { jobStatus, openJob, reviewSelected } from "./jobs-ui-helpers";

// The 4 × 2 source from the HD generation e2e test has gradated alpha.
const hdSource = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAYAAAB/qH1jAAAAFUlEQVR4nGNgYPjP8ExDpAGGGdAFAMO7C8t0G7T+AAAAAElFTkSuQmCC",
  "base64"
);

const tab = (page: Page, name: string) =>
  page.getByRole("tab", { name, exact: true });
const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
/** The visible tool; tools stay mounted (hidden) after a switch. */
const active = (page: Page) =>
  editor(page).locator(".editor-tool-mount:not([hidden])");
const leave = (page: Page) =>
  page.getByRole("alertdialog", {
    name: /^(?:Leave without saving|Save before switching tools)\?$/u,
  });

async function tool(page: Page, name: string) {
  await active(page)
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true })
    .click();
  await expect(leave(page)).toBeHidden();
}

async function createProject({ page, pickPath, projectFolder }: Session) {
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Project name" })
    .fill("Editor settings");
  await pickPath(projectFolder);
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
}

async function importAndEdit({ page, pickPath }: Session, path: string) {
  await tab(page, "Library").click();
  await pickPath(path);
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  await activate(page.getByRole("button", { name: "Import and edit" }));
}

/** A 64 × 64 square body on the given background. */
function writeSprite(
  { root }: Session,
  background: readonly [number, number, number, number]
) {
  const sprite = new PNG({ width: 64, height: 64 });
  for (let index = 0; index < 64 * 64; index += 1) {
    const x = index % 64;
    const y = Math.floor(index / 64);
    const inside = x >= 16 && x < 48 && y >= 16 && y < 48;
    // A soft top edge only where the background is transparent too.
    const alpha = y < 20 && background[3] === 0 ? 100 : 255;
    sprite.data.set(inside ? [80, 90, 100, alpha] : background, index * 4);
  }
  const path = resolve(root, "sprite.png");
  writeFileSync(path, PNG.sync.write(sprite));
  return path;
}

/** Erases one spot, given as a fraction of the canvas. */
async function erase(page: Page, x: number, y: number) {
  await tool(page, "Eraser");
  const canvas = active(page).getByRole("img", { name: "Eraser draft canvas" });
  await expect(canvas).toHaveAttribute("data-interactive", "true");
  const box = await canvas.boundingBox();
  if (box === null) {
    throw new Error("Missing eraser canvas");
  }
  await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
  await expect(
    active(page).getByText("1 stroke", { exact: true })
  ).toBeVisible();
}

async function eraseAndSave(page: Page, x: number, y: number) {
  const before = await editor(page).getAttribute("data-result-id");
  await erase(page, x, y);
  await active(page)
    .getByRole("button", { name: "Save as new Candidate" })
    .click();
  await expect(editor(page)).not.toHaveAttribute(
    "data-result-id",
    before ?? ""
  );
  // The saved stroke belongs to the earlier image.
  await expect(
    active(page).getByText("0 strokes", { exact: true })
  ).toBeVisible();
}

test("pixel tools keep their settings when another tool saves and reset only what the new image invalidates", async () => {
  test.setTimeout(90_000);

  const session = await launchApp();
  try {
    const { page } = session;
    await createProject(session);
    await tab(page, "Art Direction").click();
    await createPalette(page, "Ash", ["#000000", "#FFFFFF"]);
    await createPalette(page, "Ember", ["#FF0000", "#300000"]);

    const path = writeSprite(session, [10, 200, 40, 255]);
    await importAndEdit(session, path);

    const distance = active(page).getByRole("textbox", {
      name: "Color distance",
    });
    const color = active(page).getByRole("textbox", {
      name: "Background color (hex)",
    });
    await tool(page, "Cutout");
    await distance.fill("7");
    await color.fill("0CC82A");

    const palette = active(page).getByRole("combobox", { name: "Palette" });
    await tool(page, "Palette");
    await palette.selectOption({ label: "Ember · 2 colors" });
    await active(page).getByRole("button", { name: "Preview remap" }).click();

    const target = active(page)
      .getByRole("group", { name: "Target size" })
      .getByRole("button", { name: "16", exact: true });
    const pitch = active(page).getByRole("textbox", { name: "Grid pitch X" });
    await tool(page, "Grid");
    await target.click();
    await pitch.fill("4");
    await active(page).getByRole("textbox", { name: "Grid pitch Y" }).fill("4");

    await eraseAndSave(page, 0.5, 0.5);

    await tool(page, "Cutout");
    await expect(distance).toHaveValue("7");
    await expect(color).toHaveValue("0CC82A");
    await tool(page, "Palette");
    await expect(palette.locator("option:checked")).toHaveText(
      "Ember · 2 colors"
    );
    // The remap preview belonged to the earlier image.
    await expect(
      active(page).getByRole("button", { name: "Preview remap" })
    ).toBeVisible();
    await tool(page, "Grid");
    await expect(target).toHaveAttribute("aria-pressed", "true");
    await expect(pitch).toHaveValue("4");
    await expect(active(page).getByText(/Manual grid reset/u)).toBeHidden();
    await session.capture("settings-kept-after-eraser");

    await active(page).getByRole("button", { name: "Apply grid" }).click();
    await expect(active(page).getByLabel("Lineage")).toContainText(
      /Grid 16×16 (?:· .*)?· saved/u
    );
    await tool(page, "Scale");
    await active(page).getByRole("button", { name: "Increase factor" }).click();
    await expect(
      active(page).getByRole("button", { name: "Apply 3×" })
    ).toBeEnabled();

    await eraseAndSave(page, 0.6, 0.6);

    await tool(page, "Scale");
    await expect(
      active(page).getByRole("button", { name: "Apply 3×" })
    ).toBeEnabled();
    await session.capture("scale-kept-after-eraser");
    await tool(page, "Grid");
    await expect(target).toHaveAttribute("aria-pressed", "true");
    // A 16 px sprite holds no smaller sprite, so no pitch is detected.
    await expect(active(page).getByText(/Manual grid reset/u)).toBeVisible();
    await expect(
      active(page).getByText("detected", { exact: true })
    ).toBeHidden();
    await expect(pitch).toHaveValue("");
    await session.capture("manual-grid-reset");

    await tool(page, "Palette");
    await expect(palette.locator("option:checked")).toHaveText(
      "Ember · 2 colors"
    );
    await active(page).getByRole("button", { name: "Preview remap" }).click();
    await active(page).getByRole("button", { name: "Apply remap" }).click();
    await expect(active(page).getByLabel("Lineage")).toContainText(
      "Remap · Ember · saved"
    );
    await tool(page, "Cutout");
    await expect(distance).toHaveValue("7");
    await expect(
      active(page).getByText(/Background color reset/u)
    ).toBeVisible();
    await expect(color).not.toHaveValue("0CC82A");
    await session.capture("cutout-color-reset");

    // Changed, unapplied settings are named before they are lost.
    const back = editor(page)
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Library" });
    await back.click();
    const unapplied = page.getByRole("alertdialog", {
      name: "Leave without applying?",
    });
    await expect(unapplied).toContainText("Scale");
    await session.capture("leave-unapplied");
    await unapplied.getByRole("button", { name: "Keep editing" }).click();
    await expect(unapplied).toBeHidden();
    await expect(editor(page)).toBeVisible();
    await back.click();
    await unapplied.getByRole("button", { name: "Discard settings" }).click();
    await expect(editor(page)).toBeHidden();
    await expect(leave(page)).toBeHidden();
  } finally {
    await session.close();
  }
});

test("Alpha keeps its cutoff when an eraser draft is discarded and when the eraser saves", async () => {
  const session = await launchApp();
  try {
    const { page } = session;
    await createProject(session);
    await importAndEdit(session, writeSprite(session, [80, 90, 100, 0]));
    await tool(page, "Alpha");
    const cutoff = active(page).getByRole("textbox", {
      name: "Alpha cutoff (0–255)",
    });
    await cutoff.fill("90");
    await erase(page, 0.5, 0.5);
    await active(page)
      .getByRole("toolbar", { name: "Editor tools" })
      .getByRole("button", { name: "Inspect", exact: true })
      .click();
    await expect(leave(page)).toContainText("Save before switching tools?");
    await leave(page).getByRole("button", { name: "Discard draft" }).click();
    await tool(page, "Alpha");
    await expect(cutoff).toHaveValue("90");
    await expect(
      active(page).getByRole("button", { name: "Apply 90" })
    ).toBeEnabled();
    await session.capture("cutoff-kept-after-discard");

    await eraseAndSave(page, 0.5, 0.5);
    await tool(page, "Alpha");
    await expect(cutoff).toHaveValue("90");
    await expect(
      active(page).getByRole("button", { name: "Apply 90" })
    ).toBeEnabled();
    // Quitting would ask about the changed cutoff.
    await cutoff.fill("128");
  } finally {
    await session.close();
  }
});

test("HD size keeps its target and fit when the eraser saves", async () => {
  test.setTimeout(60_000);

  const session = await launchApp({ codex: "fake" });
  try {
    const { page } = session;
    const path = resolve(session.root, "hd.png");
    writeFileSync(path, hdSource);
    session.plan(1, "ok", path);
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await createProject(session);
    await tab(page, "Generate").click();
    await page.getByRole("button", { name: "HD", exact: true }).click();
    await page.getByLabel("Candidate count (1–4)").fill("1");
    await page.getByRole("button", { name: "4K", exact: true }).click();
    await page
      .getByRole("textbox", { name: "Prompt", exact: true })
      .fill("HD cape");
    await activate(
      page.getByRole("button", { name: "Generate 1 candidate", exact: true })
    );
    await openJob(page, "HD cape");
    await expect(jobStatus(page, "HD cape")).toHaveText("1 to review");
    await reviewSelected(page);
    await page.getByRole("button", { name: "Open in Editor" }).click();

    const size = active(page).getByRole("region", { name: "HD size" });
    const option = (name: string) =>
      size.getByRole("button", { name, exact: true });
    await tool(page, "HD size");
    await option("2K").click();
    await option("Cover").click();
    await eraseAndSave(page, 7 / 8, 1 / 4);
    await tool(page, "HD size");
    await expect(option("2K")).toHaveAttribute("aria-pressed", "true");
    await expect(option("Cover")).toHaveAttribute("aria-pressed", "true");
    await session.capture("hd-target-kept-after-eraser");
    await option("Reset").click();
    await expect(option("4K")).toHaveAttribute("aria-pressed", "true");
    await expect(option("Contain")).toHaveAttribute("aria-pressed", "true");
  } finally {
    await session.close();
  }
});
