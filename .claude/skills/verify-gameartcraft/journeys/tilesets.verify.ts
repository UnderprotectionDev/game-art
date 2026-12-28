import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import { activate, launchApp, test } from "../harness";
import type { Session } from "../harness";

const strategy = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/tileset-strategy"
);
const sheet = (name: string) => resolve(strategy, `${name}.png`);

async function openTilesets(s: Session) {
  const { page } = s;
  await s.pickPath(s.projectFolder);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Project name" }).fill("Ormanci");
  await activate(page.getByRole("button", { name: "Choose folder" }));
  await activate(page.getByRole("button", { name: "Create Project" }));
  await page.getByRole("tab", { name: "Tilesets", exact: true }).click();
}

/** Width and height of the one approved PNG in the project folder. */
function approvedSize({ projectFolder }: Session) {
  const assets = resolve(projectFolder, "assets");
  const revisions = readdirSync(assets).filter((id) =>
    id.startsWith("revision-")
  );
  expect(revisions).toHaveLength(1);
  const png = readFileSync(resolve(assets, revisions[0] ?? "", "result.png"));
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

test("make a platform tileset, inspect its tiles and approve it", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  await openTilesets(s);
  await s.capture("empty");
  s.plan(1, "complete", sheet("platform-guide-7x7"));
  s.plan(2, "hold", sheet("platform-snow-even"));
  await page.getByLabel("Surface").fill("Short mossy grass, hanging roots");
  await page.getByLabel("Inside").fill("Brown soil with small stones");
  await page
    .getByRole("group", { name: "Candidates" })
    .getByText("2", { exact: true })
    .click();
  await s.capture("form");
  await activate(page.getByRole("button", { name: /^Generate 2/u }));
  await expect(page.getByText("Ready to review").first()).toBeVisible();
  await s.capture("making");
  s.release(2);
  await expect(page.getByText("Ready to review")).toHaveCount(2);
  await activate(page.getByRole("button", { name: /^Review C-/u }));
  await expect(page.getByText("144 of 144")).toBeVisible();
  await s.capture("set-check");
  await activate(page.getByRole("button", { name: /^Approve C-/u }));
  await s.capture("name");
  await activate(page.getByRole("button", { name: "Approve new Asset" }));
  await expect(page.getByText("Approved set")).toBeVisible();
  await s.capture("approved");
  expect(approvedSize(s)).toEqual([768, 128]);
  await page.getByRole("tab", { name: "Library", exact: true }).click();
  await s.capture("library");
  await page.getByRole("tab", { name: /^Jobs/u }).click();
  await s.capture("jobs");
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await s.capture("generate");
  await s.close();
});

test("make a seamless texture and approve the prepared tile", async () => {
  const s = await launchApp({ codex: "fake" });
  const { page } = s;
  await openTilesets(s);
  s.plan(1, "complete", sheet("texture-dirt"));
  await page
    .getByRole("group", { name: "Kind of tileset" })
    .getByText("Texture", { exact: true })
    .click();
  await page.getByLabel("Describe the ground").fill("Dry dirt with pebbles");
  await page
    .getByRole("group", { name: "Candidates" })
    .getByText("1", { exact: true })
    .click();
  await activate(page.getByRole("button", { name: /^Generate 1/u }));
  await activate(page.getByRole("button", { name: /^Review C-/u }));
  await expect(
    page.getByText("The prepared tile repeats cleanly")
  ).toBeVisible();
  await s.capture("texture-seams");
  await activate(page.getByRole("button", { name: /^Approve prepared C-/u }));
  await activate(page.getByRole("button", { name: "Approve new Asset" }));
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await s.capture("texture-approved");
  expect(approvedSize(s)).toEqual([64, 64]);
  await s.close();
});
