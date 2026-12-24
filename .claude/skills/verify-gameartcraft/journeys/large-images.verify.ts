import { readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import { activate, launchApp, test } from "../harness";
import type { Session } from "../harness";

const active = (page: Page) =>
  page
    .getByRole("region", { name: "Image editor" })
    .locator(".editor-tool-mount:not([hidden])");
const openTool = async (page: Page, name: string) => {
  await page
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true })
    .click();
};
const status = (page: Page) =>
  active(page).getByRole("status", { name: "Editor status" });

/** A flat green background with a centered block, optionally half transparent. */
function largePng(width: number, height: number, blockAlpha: number) {
  const png = new PNG({ width, height });
  for (let index = 0; index < width * height; index += 1) {
    const x = index % width;
    const y = Math.floor(index / width);
    const block =
      Math.abs(x * 2 - width) < width / 2 &&
      Math.abs(y * 2 - height) < height / 2;
    png.data.set(
      block ? [200, 60, 90, blockAlpha] : [30, 210, 80, 255],
      index * 4
    );
  }
  return PNG.sync.write(png, { deflateLevel: 1 });
}

async function importLarge(s: Session, image: Buffer, hd: boolean) {
  const { page } = s;
  const path = resolve(s.root, "large.png");
  writeFileSync(path, image);
  await s.pickPath(s.projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Large");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await s.pickPath(path);
  await activate(page.getByRole("button", { name: "Import PNG" }).first());
  if (hd) {
    await page.getByRole("button", { name: "HD", exact: true }).click();
  }
  await activate(page.getByRole("button", { name: "Import and edit" }));
  await expect(active(page)).toBeVisible({ timeout: 60_000 });
  return resolve(s.projectFolder, "assets");
}

test("Cutout announces an image above the separation limit when it opens", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const assets = await importLarge(s, largePng(4097, 4096, 255), false);
    const saved = readdirSync(assets);
    await openTool(page, "Cutout");
    await expect(status(page)).toContainText("Image too large", {
      timeout: 60_000,
    });
    await expect(active(page)).toContainText("up to 16,777,216 pixels");
    await expect(
      active(page).getByRole("button", { name: "Apply cutout" })
    ).toHaveCount(0);
    await s.capture("cutout-too-large");
    expect(readdirSync(assets)).toEqual(saved);
  } finally {
    await s.close();
  }
});

test("a 4096 × 2304 HD image keeps its alpha and becomes a 4K delivery", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const assets = await importLarge(s, largePng(4096, 2304, 128), true);
    await openTool(page, "Alpha");
    await activate(
      active(page).getByRole("button", { name: "Preserve native alpha" })
    );
    await expect
      .poll(() => readdirSync(assets).length, { timeout: 60_000 })
      .toBe(2);
    await s.capture("alpha-preserved");

    await openTool(page, "HD size");
    await active(page).getByRole("button", { name: "4K", exact: true }).click();
    await activate(
      active(page).getByRole("button", { name: "Prepare HD delivery" })
    );
    await expect(status(page)).toContainText("current 3840×2160", {
      timeout: 60_000,
    });
    expect(readdirSync(assets)).toHaveLength(3);
    await s.capture("uhd-delivery");
  } finally {
    await s.close();
  }
});

test("HD size announces a combination above the processing budget", async () => {
  const s = await launchApp();
  try {
    const { page } = s;
    const assets = await importLarge(s, largePng(8192, 4096, 128), true);
    const saved = readdirSync(assets);
    await openTool(page, "HD size");
    const prepare = active(page).getByRole("button", {
      name: "Prepare HD delivery",
    });
    await expect(prepare).toBeDisabled();
    await active(page)
      .getByRole("button", { name: "Custom", exact: true })
      .click();
    await active(page).getByLabel("HD Target width").fill("5792");
    await active(page).getByLabel("HD Target height").fill("2896");
    await expect(active(page).getByRole("alert")).toContainText(
      "Too large to prepare"
    );
    await expect(prepare).toBeDisabled();
    await s.capture("hd-combination-too-large");

    await active(page).getByRole("button", { name: "2K", exact: true }).click();
    await expect(prepare).toBeEnabled();
    expect(readdirSync(assets)).toEqual(saved);
  } finally {
    await s.close();
  }
});
