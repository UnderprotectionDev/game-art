import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import {
  activate,
  launchApp,
  resize,
} from "../../../.claude/skills/verify-gameartcraft/harness";
import type { Session } from "../../../.claude/skills/verify-gameartcraft/harness";
import { test } from "./close-app";

test.describe.configure({ timeout: 120_000 });

const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
/** The visible tool; tools stay mounted (hidden) after a switch. */
const active = (page: Page) =>
  editor(page).locator(".editor-tool-mount:not([hidden])");
const lineage = (page: Page) => active(page).getByLabel("Lineage");
const status = (page: Page) =>
  active(page).getByRole("status", { name: "Editor status" });
const button = (page: Page, name: string | RegExp) =>
  active(page).getByRole("button", { name, exact: typeof name === "string" });

async function tool(page: Page, name: string) {
  await active(page)
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true })
    .click();
}

const resultId = async (page: Page) =>
  (await editor(page).getAttribute("data-result-id")) ?? "";

/** Runs one save and returns the result the editor then shows. */
async function step(page: Page, save: () => Promise<void>) {
  const before = await resultId(page);
  await save();
  await expect(editor(page)).not.toHaveAttribute("data-result-id", before, {
    timeout: 20_000,
  });
  return await resultId(page);
}

/** A round 320 × 320 blob with a soft rim and faint, separate specks. */
function writeSoftSprite({ root }: Session) {
  const size = 320;
  const sprite = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const rim = 130 - Math.hypot(x - size / 2, y - size / 2);
      const alpha = Math.max(0, Math.min(255, Math.round(rim * 20)));
      const speck = x % 80 === 3 && y % 80 === 3 ? 2 : 0;
      sprite.data.set(
        [60 + Math.floor(x / 40) * 20, 90, 60 + Math.floor(y / 40) * 20],
        (y * size + x) * 4
      );
      sprite.data[(y * size + x) * 4 + 3] = Math.max(alpha, speck);
    }
  }
  const path = resolve(root, "soft-blob.png");
  writeFileSync(path, PNG.sync.write(sprite));
  return path;
}

async function openSprite(session: Session) {
  const { page, pickPath, projectFolder } = session;
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill("History");
  await pickPath(projectFolder);
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  await pickPath(writeSoftSprite(session));
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  await page
    .getByRole("group", { name: "Sprite size" })
    .getByRole("button", { name: "64", exact: true })
    .click();
  await activate(page.getByRole("button", { name: "Import and edit" }));
  await expect(editor(page)).toBeVisible();
}

async function erase(page: Page) {
  await tool(page, "Eraser");
  const canvas = active(page).getByRole("img", { name: "Eraser draft canvas" });
  await expect(canvas).toHaveAttribute("data-interactive", "true");
  await canvas.click();
  await expect(
    active(page).getByText("1 stroke", { exact: true })
  ).toBeVisible();
}

for (const [width, height] of [
  [1280, 800],
  [1440, 900],
] as const) {
  test(`every tool continues from any step, and Undo and Redo walk them all, at ${width} × ${height}`, async () => {
    const session = await launchApp();
    const { page, app, capture } = session;
    try {
      await resize(app, page, [width, height]);
      await openSprite(session);
      const opened = await resultId(page);
      await tool(page, "Inspect");
      await expect(
        active(page).getByRole("list", { name: "Checks" })
      ).toContainText(/Soft edges · Grid cleans them/u);
      await capture("inspect-input");
      await expect(button(page, "Undo")).toBeDisabled();

      // The soft rim of the raw image gets its own cutoff.
      await tool(page, "Alpha");
      const cutoff = active(page).getByRole("textbox", {
        name: "Alpha cutoff (0–255)",
      });
      await expect(button(page, "Apply 128")).toBeEnabled({ timeout: 20_000 });
      await capture("alpha-preview");
      await cutoff.fill("90");
      await expect(button(page, "Apply 90")).toBeEnabled({ timeout: 20_000 });

      // Keep asks about the changed preview instead of approving C-….
      await button(page, /^Keep C-/u).click();
      await expect(
        page.getByText("This preview isn’t applied yet")
      ).toBeVisible();
      await capture("keep-unapplied");
      await page.keyboard.press("Escape");
      const ids = [
        opened,
        await step(page, async () => {
          await button(page, "Apply 90").click();
        }),
      ];
      await expect(status(page)).toContainText("Alpha 90 · saved");
      await capture("alpha-saved");

      // Grid 64 × 64, with nothing measured in the image.
      await tool(page, "Grid");
      await expect(active(page).getByLabel("Grid pitch X")).toHaveValue("");
      await expect(active(page).getByLabel("Grid phase X")).toBeDisabled();
      await expect(
        active(page).getByText(/≈5 source px per sprite pixel/u)
      ).toBeVisible();
      await expect(button(page, "Reset")).toBeDisabled();
      await expect(button(page, "Apply grid")).toBeEnabled({ timeout: 20_000 });
      await capture("grid-automatic");
      await active(page).getByLabel("Grid pitch X").fill("10");
      await button(page, "Use 32×32").click();
      await expect(button(page, "Apply grid")).toBeEnabled({ timeout: 20_000 });
      await capture("grid-manual");
      await button(page, "Back to automatic").click();
      await button(page, "Reset").click();
      await expect(button(page, "Apply grid")).toBeEnabled({ timeout: 20_000 });
      ids.push(
        await step(page, async () => {
          // A double click saves once.
          await button(page, "Apply grid").dblclick();
        })
      );
      await expect(status(page)).toContainText("64×64 · saved");
      await expect(button(page, "Apply grid")).toBeDisabled();
      await capture("grid-saved");

      // Scale 3 ×, always from the unscaled sprite.
      await tool(page, "Scale");
      await button(page, "Increase factor").click();
      await capture("scale-preview");
      ids.push(
        await step(page, async () => {
          await button(page, "Apply 3×").click();
        })
      );
      const sizes = active(page).getByLabel("Size", { exact: true });
      await expect(sizes).toContainText("64×64");
      await expect(sizes).toContainText("192×192");
      await expect(button(page, "Apply 3×")).toBeDisabled();
      await capture("scale-saved");

      // Grid again, on the scaled result, starts from its own settings.
      await tool(page, "Grid");
      await expect(button(page, "64")).toHaveAttribute("aria-pressed", "true");
      // The saved 64×64 sprite is one click away from its scaled copy.
      await button(page, /^Go back to C-/u).click();
      await expect(editor(page)).toHaveAttribute(
        "data-result-id",
        ids[2] ?? ""
      );
      await button(page, /^Redo/u).click();
      await expect(editor(page)).toHaveAttribute(
        "data-result-id",
        ids[3] ?? ""
      );
      await button(page, "32").click();
      await expect(button(page, "Apply grid")).toBeEnabled({ timeout: 20_000 });
      ids.push(
        await step(page, async () => {
          await button(page, "Apply grid").click();
        })
      );

      // Grid leaves no soft edge, so Alpha has nothing left to cut.
      await tool(page, "Alpha");
      await expect(
        active(page).getByText("Edges are already clean", { exact: true })
      ).toBeVisible();
      await expect(active(page).getByRole("slider")).toHaveCount(0);
      await capture("alpha-clean");

      // Strokes come first in Undo.
      await erase(page);
      await capture("eraser-draft");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(
        active(page).getByText("0 strokes", { exact: true })
      ).toBeVisible();
      expect(await resultId(page)).toBe(ids.at(-1));
      await page.keyboard.press("ControlOrMeta+Shift+z");
      await expect(
        active(page).getByText("1 stroke", { exact: true })
      ).toBeVisible();
      ids.push(
        await step(page, async () => {
          await button(page, "Save as new Candidate").click();
        })
      );
      expect(new Set(ids).size).toBe(6);

      // Then every saved step, by keyboard and by button.
      for (const [index, id] of ids.toReversed().slice(1).entries()) {
        // oxlint-disable-next-line no-await-in-loop -- Each Undo starts from the previous step.
        await (index % 2 === 0
          ? page.keyboard.press("ControlOrMeta+z")
          : button(page, /^Undo/u).click());
        // oxlint-disable-next-line no-await-in-loop -- The step has to be on screen first.
        await expect(editor(page)).toHaveAttribute("data-result-id", id);
      }
      await expect(button(page, "Undo")).toBeDisabled();
      await expect(lineage(page)).toContainText("5 steps undone");
      await tool(page, "Inspect");
      await capture("all-undone");
      for (const id of ids.slice(1)) {
        // oxlint-disable-next-line no-await-in-loop -- Each Redo starts from the previous step.
        await button(page, /^Redo/u).click();
        // oxlint-disable-next-line no-await-in-loop -- The step has to be on screen first.
        await expect(editor(page)).toHaveAttribute("data-result-id", id);
      }
      await expect(button(page, "Redo")).toBeDisabled();

      // The step list reaches any step; Source shows the original.
      await lineage(page)
        .getByRole("button", { name: /5 steps/u })
        .click();
      await capture("step-list");
      await page.getByRole("menuitemradio", { name: /Scale 3×/u }).click();
      await expect(editor(page)).toHaveAttribute(
        "data-result-id",
        ids[3] ?? ""
      );
      await tool(page, "Scale");
      await button(page, "Remove scale").click();
      await expect(editor(page)).toHaveAttribute(
        "data-result-id",
        ids[2] ?? ""
      );
      await lineage(page).getByRole("button", { name: /^SRC-/u }).click();
      await expect(button(page, "Before")).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      await capture("source-view");
      await lineage(page).getByRole("button", { name: /^SRC-/u }).click();
      await active(page)
        .getByRole("group", { name: "Image background" })
        .getByRole("button", { name: "Grass" })
        .click();
      await capture("grass-background");

      // Undo brings the removed scale back. Approve the scaled sprite.
      await button(page, /^Undo/u).click();
      await expect(editor(page)).toHaveAttribute(
        "data-result-id",
        ids[3] ?? ""
      );
      await button(page, /^Keep C-/u).click();
      const approval = page.getByRole("dialog", { name: "Approve new Asset" });
      await approval.getByLabel("Asset name").fill("Blob");
      await capture("approval");
      await approval.getByRole("button", { name: "Approve new Asset" }).click();
      await expect(approval.getByText("Approved", { exact: true })).toBeVisible(
        { timeout: 20_000 }
      );
    } finally {
      await session.close();
    }
  });
}

test("Apply and keep saves the preview once and opens its approval", async () => {
  const session = await launchApp();
  const { page } = session;
  try {
    await openSprite(session);
    await tool(page, "Grid");
    const before = await resultId(page);
    await button(page, /^Keep C-/u).click();
    await page.getByRole("button", { name: "Apply and keep" }).click();
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await expect(approval).toBeVisible({ timeout: 20_000 });
    await expect(editor(page)).not.toHaveAttribute("data-result-id", before);
    await expect(lineage(page)).toContainText(/Grid 64×64 (?:· .*)?· saved/u);
    await expect(lineage(page)).toContainText("1 step");
  } finally {
    await session.close();
  }
});

/** A 32 × 32 sprite whose pixels are already sprite pixels. */
function writeNativeSprite({ root }: Session) {
  const size = 32;
  const sprite = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const inside = Math.hypot(x - 15.5, y - 15.5) < 12;
      const light = (x * 7 + y * 3) % 5 < 2;
      sprite.data.set(
        inside ? [light ? 230 : 160, 120, light ? 60 : 40, 255] : [0, 0, 0, 0],
        (y * size + x) * 4
      );
    }
  }
  const path = resolve(root, "native-coin.png");
  writeFileSync(path, PNG.sync.write(sprite));
  return path;
}

test("Grid leads a scaled native sprite back to it, and Edit locally opens the tools", async () => {
  const session = await launchApp();
  const { page, pickPath, projectFolder } = session;
  try {
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByRole("textbox", { name: "Project name" }).fill("Native");
    await pickPath(projectFolder);
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await page.getByRole("tab", { name: "Library", exact: true }).click();
    await pickPath(writeNativeSprite(session));
    await activate(page.getByRole("button", { name: "Import PNG" }).first());
    await activate(page.getByRole("button", { name: "Import and edit" }));
    await expect(editor(page)).toBeVisible();
    const opened = await resultId(page);

    await tool(page, "Scale");
    await step(page, async () => {
      await button(page, "Apply 2×").click();
    });
    await tool(page, "Grid");
    const back = button(page, /^Go back to C-/u);
    await expect(back).toBeVisible({ timeout: 20_000 });
    await expect(button(page, "Apply grid")).toHaveCount(0);
    await back.click();
    await expect(editor(page)).toHaveAttribute("data-result-id", opened);

    // The keyboard stays on the chosen tool while it opens.
    const chooseByKeyboard = async (name: string) => {
      const choice = active(page)
        .getByRole("toolbar", { name: "Editor tools" })
        .getByRole("button", { name, exact: true });
      await choice.press("Enter");
      await expect(choice).toHaveAttribute("aria-pressed", "true");
      await expect(choice).toBeFocused();
    };
    await chooseByKeyboard("Alpha");
    await chooseByKeyboard("Eraser");
    await chooseByKeyboard("Inspect");

    await button(page, /^Keep C-/u).click();
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval
      .getByRole("button", { name: "Approve new Asset" })
      .press("Enter");
    await approval.getByRole("button", { name: "Edit locally" }).click();
    await expect(status(page)).toContainText("Editing from Revision R1");
    await tool(page, "Scale");
    await expect(button(page, "Apply 2×")).toBeEnabled({ timeout: 20_000 });
  } finally {
    await session.close();
  }
});
