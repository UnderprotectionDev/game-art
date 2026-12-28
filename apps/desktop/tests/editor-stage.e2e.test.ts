import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import {
  activate,
  launchApp,
} from "../../../.claude/skills/verify-gameartcraft/harness";
import type { Session } from "../../../.claude/skills/verify-gameartcraft/harness";
import { test } from "./close-app";

test.describe.configure({ timeout: 120_000 });

const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
/** The visible tool; tools stay mounted (hidden) after a switch. */
const active = (page: Page) =>
  editor(page).locator(".editor-tool-mount:not([hidden])");
const button = (page: Page, name: string | RegExp) =>
  active(page).getByRole("button", { name, exact: typeof name === "string" });
const toolButton = (page: Page, name: string) =>
  active(page)
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true });
const pane = (page: Page) => active(page).locator(".editor-pane").last();
const resultId = async (page: Page) =>
  (await editor(page).getAttribute("data-result-id")) ?? "";

async function saved(page: Page, name: string) {
  const before = await resultId(page);
  await expect(button(page, name)).toBeEnabled({ timeout: 20_000 });
  await button(page, name).click();
  await expect(editor(page)).not.toHaveAttribute("data-result-id", before, {
    timeout: 20_000,
  });
  return await resultId(page);
}

/** A round 320 × 320 blob of 40 px colour areas, without a pixel grid. */
async function openBlob({ page, pickPath, projectFolder, root }: Session) {
  const size = 320;
  const sprite = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const rim = 130 - Math.hypot(x - size / 2, y - size / 2);
      sprite.data.set(
        [
          60 + Math.floor(x / 40) * 20,
          90,
          60 + Math.floor(y / 40) * 20,
          Math.max(0, Math.min(255, Math.round(rim * 20))),
        ],
        (y * size + x) * 4
      );
    }
  }
  const path = resolve(root, "blob.png");
  writeFileSync(path, PNG.sync.write(sprite));
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Stage");
  await pickPath(projectFolder);
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  await pickPath(path);
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  await page
    .getByRole("group", { name: "Sprite size" })
    .getByRole("button", { name: "64", exact: true })
    .click();
  await activate(page.getByRole("button", { name: "Import and edit" }));
  await expect(editor(page)).toBeVisible();
}

test("a zoomed image moves by drag, zooms by wheel and keeps its place across tools", async () => {
  const session = await launchApp();
  const { page } = session;
  try {
    await openBlob(session);
    await toolButton(page, "Inspect").click();
    await expect(pane(page)).toHaveAttribute("data-overflows", "false");
    const zoomIn = button(page, "Zoom in");
    await expect(async () => {
      await zoomIn.click();
      await expect(pane(page)).toHaveAttribute("data-overflows", "true", {
        timeout: 500,
      });
    }).toPass();
    await zoomIn.click();

    /** The image point in the middle of the pane, as fractions. */
    const middle = async () =>
      await pane(page).evaluate((scroller) => {
        const image = scroller.querySelector(".editor-image");
        if (image === null) {
          throw new Error("No image");
        }
        const outer = scroller.getBoundingClientRect();
        const inner = image.getBoundingClientRect();
        return [
          (outer.left + outer.width / 2 - inner.left) / inner.width,
          (outer.top + outer.height / 2 - inner.top) / inner.height,
        ].map((value) => Math.round(value * 50) / 50);
      });
    // Zooming keeps the middle of the art in view, not a corner.
    await expect.poll(middle).toEqual([0.5, 0.5]);

    const box = await pane(page).boundingBox();
    if (box === null) {
      throw new Error("No stage pane");
    }
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 80, { steps: 4 });
    await page.mouse.up();
    const [, dragged = 0] = await middle();
    expect(dragged).toBeLessThan(0.5);
    const width = async () => {
      const image = await active(page)
        .locator(".editor-image")
        .last()
        .boundingBox();
      return image?.width ?? 0;
    };
    const wide = await width();
    await page.mouse.wheel(0, -200);
    await expect.poll(width).toBeGreaterThan(wide);
    await session.capture("panned");

    const place = await middle();
    await toolButton(page, "Eraser").click();
    await expect(
      active(page).getByRole("img", { name: "Eraser draft canvas" })
    ).toHaveAttribute("data-interactive", "true");
    await expect.poll(middle).toEqual(place);
    await button(page, "Fit").click();
    await expect(pane(page)).toHaveAttribute("data-overflows", "false");
  } finally {
    await session.close();
  }
});

test("Prepare opens Grid, and Keep asks again about a preview left behind", async () => {
  const session = await launchApp();
  const { page } = session;
  try {
    await openBlob(session);
    const opened = await resultId(page);
    await toolButton(page, "Inspect").click();
    const keep = button(page, /^Keep C-/u);
    await keep.click();
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await approval.getByRole("button", { name: "Prepare at 64×64" }).click();
    // The panel leaves, so Grid is not covered.
    await expect(approval).toBeHidden();
    await expect(toolButton(page, "Grid")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    const prepared = await saved(page, "Apply grid");

    await button(page, "32").click();
    const question = page.getByRole("dialog", {
      name: "This preview isn’t applied yet",
    });
    await expect(button(page, "Apply grid")).toBeEnabled({ timeout: 20_000 });
    await keep.click();
    await question.getByRole("button", { name: /without it$/u }).click();
    await expect(approval).toBeVisible();
    // What gets approved is on screen, not the preview.
    await expect(toolButton(page, "Inspect")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(await resultId(page)).toBe(prepared);
    await session.capture("keep-without-preview");
    await approval.getByRole("button", { name: "Cancel" }).click();
    await toolButton(page, "Grid").click();
    await keep.click();
    await expect(question).toBeVisible();
    await page.keyboard.press("Escape");

    // The untouched import finds the sprite it already has.
    await button(page, /^Undo/u).click();
    await expect(editor(page)).toHaveAttribute("data-result-id", opened);
    await button(page, "64").click();
    await button(page, /^Go back to C-/u).click();
    await expect(editor(page)).toHaveAttribute("data-result-id", prepared);
    expect(readdirSync(resolve(session.projectFolder, "assets"))).toHaveLength(
      2
    );
  } finally {
    await session.close();
  }
});

test("the eraser removes whole sprite pixels from a scaled sprite", async () => {
  const session = await launchApp();
  const { page } = session;
  try {
    await openBlob(session);
    await toolButton(page, "Grid").click();
    await saved(page, "Apply grid");
    await toolButton(page, "Scale").click();
    await button(page, "Increase factor").click();
    const scaled = await saved(page, "Apply 3×");
    await toolButton(page, "Eraser").click();
    const canvas = active(page).getByRole("img", {
      name: "Eraser draft canvas",
    });
    await expect(canvas).toHaveAttribute("data-interactive", "true");
    const box = await canvas.boundingBox();
    if (box === null) {
      throw new Error("No canvas");
    }
    // A slanted drag, off every sprite pixel's centre.
    await page.mouse.move(box.x + box.width * 0.402, box.y + box.height * 0.43);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.57, box.y + box.height * 0.51, {
      steps: 6,
    });
    await page.mouse.up();
    await expect(
      active(page).getByText("1 stroke", { exact: true })
    ).toBeVisible();
    await session.capture("scaled-stroke");
    const erased = await saved(page, "Save as new Candidate");

    const pixels = (id: string) =>
      PNG.sync.read(
        readFileSync(
          resolve(
            session.projectFolder,
            "assets",
            readdirSync(resolve(session.projectFolder, "assets")).find((name) =>
              name.includes(id)
            ) ?? id,
            "result.png"
          )
        )
      );
    const before = pixels(scaled);
    const after = pixels(erased);
    const blocks = new Map<string, number>();
    for (let y = 0; y < after.height; y += 1) {
      for (let x = 0; x < after.width; x += 1) {
        const alpha = (y * after.width + x) * 4 + 3;
        if (before.data[alpha] !== after.data[alpha]) {
          const block = `${Math.floor(x / 3)},${Math.floor(y / 3)}`;
          blocks.set(block, (blocks.get(block) ?? 0) + 1);
        }
      }
    }
    expect(blocks.size).toBeGreaterThan(5);
    expect(new Set(blocks.values())).toEqual(new Set([9]));
  } finally {
    await session.close();
  }
});
