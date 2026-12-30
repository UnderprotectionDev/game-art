import { readFileSync, writeFileSync } from "node:fs";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

import { activate } from "../harness";
import type { Session } from "../harness";
import { library } from "./mvp-journey-helpers";

export const setsNav = (page: Page) =>
  page.getByRole("navigation", { name: "Reference Sets" });

/** What a provider returns: the sprite drawn four times larger. */
export function enlargedReference(source: string, path: string) {
  const sprite = PNG.sync.read(readFileSync(source));
  const image = new PNG({ width: sprite.width * 4, height: sprite.height * 4 });
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const from = (Math.floor(y / 4) * sprite.width + Math.floor(x / 4)) * 4;
      sprite.data.copy(image.data, (y * image.width + x) * 4, from, from + 4);
    }
  }
  writeFileSync(path, PNG.sync.write(image));
  return path;
}

export async function createReferenceSet(s: Session, name: string) {
  await library(s.page).click();
  await activate(s.page.getByRole("button", { name: "New Reference Set" }));
  await setsNav(s.page).getByRole("textbox").fill(name);
  await activate(s.page.getByRole("button", { name: "Create", exact: true }));
  await expect(
    s.page.getByRole("heading", { name, level: 1, exact: true })
  ).toBeVisible();
}
