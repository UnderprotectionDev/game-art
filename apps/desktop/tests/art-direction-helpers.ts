import { readdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

export async function createPalette(
  page: Page,
  name: string,
  colors: string[]
) {
  await page
    .getByRole("complementary", { name: "Art Direction records" })
    .getByRole("button", { name: "New palette", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Palette name" }).fill(name);
  await page.getByRole("textbox", { name: "Hex" }).fill(colors.join(" "));
  const save = page.getByRole("button", { name: "Save palette" });
  await expect(save).toBeEnabled();
  await save.press("Enter");
  await expect(page.getByText("Saved to project")).toBeVisible();
}

export function onlyPaletteId(folder: string) {
  const files = readdirSync(resolve(folder, "palettes"));
  expect(files).toHaveLength(1);
  const [file] = files;
  if (!file) {
    throw new Error("Missing saved palette");
  }
  return file.replace(/\.json$/u, "");
}

export async function expectSelectedPalette(page: Page, colors: string[]) {
  await expect(
    page
      .getByRole("list", { name: "Selected palette colors" })
      .getByRole("button")
  ).toHaveCount(colors.length);
  await Promise.all(
    colors.map(async (hex, index) => {
      await expect(
        page.getByRole("button", {
          name: `Colour ${index + 1}: ${hex.toUpperCase()}`,
        })
      ).toBeVisible();
    })
  );
}

export async function createProfile(page: Page) {
  await page
    .getByRole("complementary", { name: "Art Direction records" })
    .getByRole("button", { name: /No profile/u })
    .click();
  await page.getByRole("button", { name: "Create profile" }).click();
}

export async function selectProfilePalette(page: Page, name: string) {
  await page.getByRole("combobox", { name: "Profile palette" }).click();
  await page.getByRole("option", { name }).click();
}
