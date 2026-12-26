import { cpSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import { activate, launchApp, scratchRoot, test } from "../harness";
import type { Session } from "../harness";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);
const sheet = resolve(fixtures, "animation-strategy/sheet.png");
const knight = resolve(fixtures, "approved-knight");
const revisionId = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83";

async function reviewClip(s: Session, mode: string, title: string) {
  const { page } = s;
  await activate(page.getByRole("button", { name: "Generate clip" }));
  const review = page.getByRole("region", {
    name: "Clip candidate review",
    exact: true,
  });
  await expect(
    review.getByRole("heading", { name: title, exact: true })
  ).toBeVisible();
  await expect(
    review.getByText("4 source poses · 8 playback cells")
  ).toBeVisible();
  await expect(
    review.getByRole("img", { name: "Approved character Revision" })
  ).toBeVisible();
  await expect(
    review.getByRole("img", {
      name: "Source sheet with four cell boundaries",
    })
  ).toBeVisible();
  await activate(review.getByRole("button", { name: "Inspect pose 3" }));
  const pose = review.getByRole("img", { name: "Playback pose 3" });
  await expect(pose).toBeVisible();
  await expect(review.getByRole("button", { name: "Play clip" })).toBeVisible();
  const src = await pose.getAttribute("src");
  const png = Buffer.from(src?.split(",")[1] ?? "", "base64");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([64, 64]);
  writeFileSync(test.info().outputPath(`${mode}-pose-3.png`), png);
  const loop = review.getByText("Compare loop transition");
  await loop.focus();
  await loop.press("Enter");
  await expect(review.getByRole("img", { name: "Last pose" })).toBeVisible();
  await expect(review.getByRole("img", { name: "First pose" })).toBeVisible();
  if (process.platform !== "win32") {
    await s.capture(`${mode}-review`);
  }
  s.note(
    `${title}: four 64 × 64 source poses, eight playback cells, ordered keyboard inspection and loop comparison.`
  );
}

test("an approved knight yields a Walk and a separately described clip", async () => {
  const root = scratchRoot();
  const projectFolder = resolve(root, "project");
  cpSync(knight, projectFolder, { recursive: true });
  const revision = resolve(projectFolder, "assets/knight/revision.png");
  const approvedBytes = readFileSync(revision);
  const s = await launchApp({ root, codex: "fake", fakeImage: sheet });
  try {
    const { page } = s;
    await s.pickPath(projectFolder);
    await activate(
      page.getByRole("button", { name: "Open project…", exact: true })
    );
    const generate = page.getByRole("tab", { name: "Generate", exact: true });
    await activate(generate);
    await activate(page.getByRole("button", { name: "Motion", exact: true }));
    await expect(
      page.getByRole("button", { name: "Generate clip" })
    ).toBeDisabled();
    await page
      .getByRole("combobox", { name: "Choose Reference" })
      .selectOption(revisionId);
    await expect(
      page.getByText("64 × 64 px per pose · Transparent · One sheet")
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Walk", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    if (process.platform !== "win32") {
      await s.capture("walk-composer");
    }

    await reviewClip(s, "walk", "Walk");

    await activate(generate);
    await activate(page.getByRole("button", { name: "Custom motion" }));
    await expect(
      page.getByRole("button", { name: "Generate clip" })
    ).toBeDisabled();
    const custom = "Raise the shield and return to guard";
    await page
      .getByRole("textbox", { name: "Motion description" })
      .fill(custom);
    await reviewClip(s, "custom", custom);

    const sources = readdirSync(resolve(projectFolder, "assets")).filter(
      (name) => name !== "knight"
    );
    expect(sources).toHaveLength(2);
    for (const name of sources) {
      const directory = resolve(projectFolder, "assets", name);
      expect(readFileSync(resolve(directory, "source.png"))).toEqual(
        readFileSync(sheet)
      );
      const record = readFileSync(resolve(directory, "source.generation.json"));
      writeFileSync(test.info().outputPath(`${name}.json`), record);
    }
    expect(readFileSync(revision)).toEqual(approvedBytes);
    expect(readFileSync(resolve(root, "codex-home", "count"), "utf-8")).toBe(
      "2"
    );
    s.note(
      "Two separate Source records and two fake provider requests. The approved Revision PNG stayed byte-identical."
    );
    if (process.platform === "win32") {
      s.note(
        "Hidden Windows Electron screenshots timed out at baseline. This run retains UI assertions, decoded pose PNGs and the on-disk Source records."
      );
    }
  } finally {
    await s.close();
  }
});
