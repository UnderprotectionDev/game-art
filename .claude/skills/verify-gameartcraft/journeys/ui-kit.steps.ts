import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { activate, resize } from "../harness";
import type { Session } from "../harness";

const pictures = resolve(import.meta.dirname, "fixtures/ui-kit");
export const art = (name: string) => resolve(pictures, `${name}.png`);
export const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });

export async function createKitProject(s: Session) {
  await resize(s.app, s.page, [1440, 900]);
  await s.pickPath(s.projectFolder);
  await button(s.page, "Create project").click();
  await s.page
    .getByRole("textbox", { name: "Project name" })
    .fill("Ormancı Platformer");
  await activate(button(s.page, "Choose folder"));
  await activate(button(s.page, "Create project"));
  await s.page.getByRole("tab", { name: "Generate", exact: true }).click();
  await s.page.getByText("UI kit", { exact: true }).click();
  await s.page
    .getByLabel("Describe the look")
    .fill(
      "Worn brass edges with round corner studs, dark plum leather inside. Forest fantasy."
    );
  await s.page.getByLabel("Kit name").fill("Brass UI");
}

export function pngHash(png: Buffer) {
  return createHash("sha256").update(png).digest("hex");
}

function pngSize(png: Buffer) {
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

export function approvedPngs(s: Session) {
  const assets = resolve(s.projectFolder, "assets");
  return readdirSync(assets)
    .filter((name) => name.startsWith("revision-"))
    .map((name) => pngHash(readFileSync(resolve(assets, name, "result.png"))));
}

export async function approveCurrent(
  page: Page,
  size: [width: number, height: number],
  capture?: () => Promise<string>
) {
  await activate(button(page, /^Keep C-/u));
  const dialog = page.getByRole("dialog", { name: "Approve new Asset" });
  await expect(dialog).toBeVisible();
  const picture = dialog.getByRole("img", { name: "Candidate to approve" });
  await expect(picture).toBeVisible();
  const png = await picture.getAttribute("src");
  expect(png).toMatch(/^data:image\/png;base64,/u);
  const bytes = Buffer.from(png?.split(",")[1] ?? "", "base64");
  expect(pngSize(bytes)).toEqual(size);
  await capture?.();
  await activate(
    dialog.getByRole("button", { name: "Approve new Asset", exact: true })
  );
  return pngHash(bytes);
}
