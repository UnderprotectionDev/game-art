import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { PNG } from "pngjs";

import { activate } from "../harness";
import type { Session } from "../harness";

export const knight = "Swordsman";
export const editPrompt = "Kılıcı mavi yap";

export const sha256 = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
export const assetPath = (s: Session, id: string, filename: string) =>
  resolve(s.projectFolder, "assets", id, filename);
export const requests = (s: Session) =>
  readFileSync(resolve(s.root, "codex-home/count"), "utf-8");
export const editor = (page: Page) =>
  page.getByRole("region", { name: "Image editor" });
export const activeTool = (page: Page) =>
  editor(page).locator(".editor-tool-mount:not([hidden])");
export const inspector = (page: Page) =>
  activeTool(page).locator(".editor-inspector");
export const library = (page: Page) =>
  page.getByRole("tab", { name: "Library", exact: true });
export const tile = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
export const pixel = (png: PNG, x: number, y: number) => [
  ...png.data.subarray((y * png.width + x) * 4, (y * png.width + x) * 4 + 4),
];

export async function requiredAttribute(locator: Locator, attribute: string) {
  const value = await locator.getAttribute(attribute);
  if (value === null || value === "") {
    throw new Error(`Missing ${attribute} on ${locator.toString()}`);
  }
  return value;
}

export async function selectTool(page: Page, name: string) {
  await editor(page)
    .getByRole("toolbar", { name: "Editor tools" })
    .getByRole("button", { name, exact: true })
    .click();
}

export async function approve(
  s: Session,
  trigger: Locator,
  name?: string,
  dialogName = name === undefined
    ? "Approve new Revision"
    : "Approve new Asset",
  action = dialogName
) {
  await activate(trigger);
  const dialog = s.page.getByRole("dialog", { name: dialogName });
  if (name !== undefined) {
    await dialog.getByLabel("Asset name").fill(name);
  }
  await activate(dialog.getByRole("button", { name: action, exact: true }));
  await expect(dialog.getByText("Approved", { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  const assetId = await requiredAttribute(
    dialog.locator(".approval-receipt-asset"),
    "title"
  );
  const revisionId = await requiredAttribute(
    dialog.locator(".approval-receipt-revision"),
    "title"
  );
  const directory = readdirSync(resolve(s.projectFolder, "assets")).find(
    (id) => {
      if (!id.startsWith("revision-")) {
        return false;
      }
      const saved: unknown = JSON.parse(
        readFileSync(assetPath(s, id, "result.generation.json"), "utf-8")
      );
      return (
        typeof saved === "object" &&
        saved !== null &&
        "revisionId" in saved &&
        saved.revisionId === revisionId
      );
    }
  );
  if (directory === undefined) {
    throw new Error(`No saved PNG and sidecar for Revision ${revisionId}`);
  }
  const path = assetPath(s, directory, "result.png");
  const recordPath = assetPath(s, directory, "result.generation.json");
  const bytes = readFileSync(path);
  const record = readFileSync(recordPath);
  expect(JSON.parse(record.toString())).toMatchObject({
    assetId,
    revisionId,
    sha256: sha256(bytes),
  });
  await activate(
    dialog.getByRole("button", { name: "Close", exact: true }).last()
  );
  return { assetId, revisionId, path, recordPath, bytes, record };
}

export async function selectAsset(page: Page, name: string) {
  await library(page).click();
  // Clicking the active Library tab restores card focus on the next frame. Enter can
  // land on that card and reopen its detail instead of selecting the shelf.
  await page.getByRole("button", { name: /^All assets \d+$/u }).click();
  await tile(page, name).press("Space");
  return page
    .getByRole("complementary", { name: "Selected result" })
    .getByRole("article", { name: /^Revision /u });
}

export async function exportPng(
  s: Session,
  revision: Locator,
  name: string,
  width: number,
  height: number
) {
  const path = test.info().outputPath(name);
  await s.saveTo(path);
  await activate(revision.getByRole("button", { name: "Review export" }));
  const panel = s.page.getByRole("region", { name: "PNG export" });
  await activate(
    panel.getByRole("button", { name: "Export PNG", exact: true })
  );
  await expect(
    panel.getByRole("heading", { name: "Decoded from disk" })
  ).toBeVisible({ timeout: 20_000 });
  await expect(
    panel.getByText(`${width} × ${height} px · decoded`)
  ).toBeVisible();
  await s.capture(name.replace(/\.png$/u, "-delivered"));
  const bytes = readFileSync(path);
  const png = PNG.sync.read(bytes);
  expect([png.width, png.height]).toEqual([width, height]);
  await activate(panel.getByRole("button", { name: "Library", exact: true }));
  return { path, bytes, png };
}

export function sources(s: Session) {
  return readdirSync(resolve(s.projectFolder, "assets"))
    .filter((id) => existsSync(assetPath(s, id, "source.png")))
    .map((id) => {
      const sourceRecord = assetPath(s, id, "source.generation.json");
      return {
        id,
        png: readFileSync(assetPath(s, id, "source.png")),
        record: readFileSync(
          existsSync(sourceRecord)
            ? sourceRecord
            : assetPath(s, id, "result.generation.json")
        ),
      };
    });
}
