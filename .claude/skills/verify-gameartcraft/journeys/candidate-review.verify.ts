import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

import {
  drawnScale,
  openJob,
  jobStatus,
  reviewSelected,
  tabTo,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp } from "../harness";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures"
);

async function pixels(image: Locator) {
  return await image.evaluate(async (element) => {
    if (element instanceof HTMLCanvasElement) {
      const context = element.getContext("2d");
      if (context === null) {
        throw new Error("Missing 2D preview context");
      }
      return [
        ...context.getImageData(0, 0, element.width, element.height).data,
      ];
    }
    if (!(element instanceof HTMLImageElement)) {
      throw new TypeError("Expected a preview image");
    }
    await element.decode();
    const canvas = document.createElement("canvas");
    canvas.width = element.naturalWidth;
    canvas.height = element.naturalHeight;
    const context = canvas.getContext("2d");
    if (context === null) {
      throw new Error("Missing 2D canvas context");
    }
    context.drawImage(element, 0, 0);
    return [...context.getImageData(0, 0, canvas.width, canvas.height).data];
  });
}

test("compares four Candidates at 32 × 32 and adjusts only the uncertain grid locally", async () => {
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    const prompt = "Knight with a readable sword tip";
    s.plan(1, "ok", resolve(fixtures, "target-review/sword-tip-kept.png"));
    s.plan(2, "ok", resolve(fixtures, "target-review/sword-tip-lost.png"));
    s.plan(3, "ok", resolve(fixtures, "real-grid/uncertain-draft.png"));
    s.plan(4, "ok", resolve(fixtures, "real-grid/clean-guided.png"));

    await s.pickPath(s.projectFolder);
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page.getByRole("textbox", { name: "Project name" }).fill("Knight");
    await activate(page.getByRole("button", { name: "Choose folder" }));
    await activate(page.getByRole("button", { name: "Create Project" }));
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByLabel("Prompt", { exact: true }).fill(prompt);
    await page
      .getByRole("group", { name: "Target Size" })
      .getByRole("button", { name: "32", exact: true })
      .click();
    await page.getByLabel("Candidate count (1–4)").fill("4");
    await activate(page.getByRole("button", { name: "Generate 4 candidates" }));
    await openJob(page, prompt);
    await expect(jobStatus(page, prompt)).toHaveText("4/4 done");

    const assets = resolve(s.projectFolder, "assets");
    const snapshot = () =>
      readdirSync(assets, { withFileTypes: true, recursive: true })
        .filter((entry) => entry.isFile())
        .map((entry) => {
          const path = resolve(entry.parentPath, entry.name);
          return [path, readFileSync(path)];
        });
    const beforeFiles = snapshot();
    const count = resolve(s.root, "codex-home/count");
    expect(readFileSync(count, "utf-8")).toBe("4");

    await reviewSelected(page);
    await activate(page.getByRole("button", { name: "Compare", exact: true }));
    const compare = page.getByRole("region", { name: "Source / Prepared" });
    const cards = compare.locator(".jobs-compare-card");
    const actual = (index: number) =>
      cards.nth(index).getByRole("img", { name: "Prepared preview at 1:1" });
    const cardPixels = async () =>
      await Promise.all(
        [0, 1, 2, 3].map(async (index) => await pixels(actual(index)))
      );
    await expect(
      compare.getByRole("img", { name: "Source", exact: true })
    ).toHaveCount(4);
    await expect(
      compare.getByRole("img", { name: "Prepared preview at 1:1" })
    ).toHaveCount(4);
    await expect(
      compare.getByRole("img", { name: "Prepared preview", exact: true })
    ).toHaveCount(4);
    const enlarged = cards
      .first()
      .getByRole("img", { name: "Prepared preview", exact: true });
    await expect(actual(0)).toHaveAttribute("width", "32");
    await expect(actual(0)).toHaveAttribute("height", "32");
    const enlargedScale = await drawnScale(enlarged, 32);
    expect(enlargedScale).toBeCloseTo(Math.round(enlargedScale), 2);
    expect(enlargedScale).toBeGreaterThan(1);
    await expect(enlarged).toHaveCSS("image-rendering", "pixelated");
    expect(
      await actual(0).evaluate(
        (image) =>
          Number(getComputedStyle(image).width.replace("px", "")) *
          window.devicePixelRatio
      )
    ).toBeCloseTo(32);
    const before = await cardPixels();
    expect(before.map((data) => data.length)).toEqual([4096, 4096, 4096, 4096]);
    for (const rgba of before) {
      expect(
        rgba.every((value, i) => i % 4 !== 3 || value === 0 || value === 255)
      ).toBe(true);
    }
    expect(await pixels(enlarged)).toEqual(before[0]);
    const tip = (5 * 32 + 25) * 4;
    expect(before[0]?.slice(tip, tip + 4)).toEqual([255, 240, 0, 255]);
    expect(before[1]?.slice(tip, tip + 4)).toEqual([0, 0, 0, 0]);
    await expect(cards.nth(2)).toContainText("Grid uncertain");
    await s.capture("original-and-prepared-comparison");

    await tabTo(page, cards.nth(2));
    await page.keyboard.press("Enter");
    await expect(cards.nth(2)).toHaveAttribute("aria-pressed", "true");
    await activate(
      page.getByRole("button", { name: "Adjust grid", exact: true })
    );
    const grid = page.getByRole("region", { name: "Pixel grid" });
    await expect(page.getByText("Estimated", { exact: true })).toHaveAttribute(
      "data-tone",
      "warning"
    );
    await expect(
      page.getByText(/Pitch is estimated from the target size/u)
    ).toBeVisible();
    await expect(grid.getByLabel("Pitch X", { exact: true })).toHaveValue(
      "39.25"
    );
    await expect(grid.getByLabel("Pitch Y", { exact: true })).toHaveValue(
      "39.25"
    );
    await s.capture("estimated-square-pitch");
    await grid.getByLabel("Pitch X", { exact: true }).fill("19");
    await grid.getByLabel("Pitch Y", { exact: true }).fill("20");
    await grid.getByLabel("Phase X", { exact: true }).fill("0.5");
    await grid.getByLabel("Phase Y", { exact: true }).fill("9.5");
    await expect(grid.getByText("4 values changed")).toBeVisible();
    await grid.getByRole("button", { name: "Crop", exact: true }).click();
    const prepared = page.getByRole("region", { name: "Prepared" });
    await expect(prepared.locator("output")).toHaveText("up to date");
    const adjustedPreview = prepared.getByRole("img", {
      name: "Prepared preview at 1:1",
    });
    await expect
      .poll(async () => {
        const rgba = await pixels(adjustedPreview);
        return (
          rgba.length === 4096 &&
          rgba.some((value, i) => value !== before[2]?.[i])
        );
      })
      .toBe(true);
    const adjusted = await pixels(adjustedPreview);
    expect(adjusted).toHaveLength(4096);
    expect(
      adjusted.every((value, i) => i % 4 !== 3 || value === 0 || value === 255)
    ).toBe(true);
    expect(adjusted).not.toEqual(before[2]);
    await s.capture("manual-grid-preview");
    await activate(page.getByRole("button", { name: "Compare", exact: true }));
    await expect
      .poll(cardPixels)
      .toEqual([before[0], before[1], adjusted, before[3]]);
    await s.capture("only-selected-preview-changed");

    await activate(page.getByRole("button", { name: "Single", exact: true }));
    await activate(
      page.getByRole("button", { name: /^Approve C-.* with this grid$/u })
    );
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await expect(approval).toBeVisible();
    expect(
      await pixels(approval.getByRole("img", { name: "Candidate to approve" }))
    ).toEqual(adjusted);
    await s.capture("approval-receives-adjusted-preview");
    expect(snapshot()).toEqual(beforeFiles);
    expect(readFileSync(count, "utf-8")).toBe("4");
    s.note(
      "Compared four 32 × 32 previews with binary alpha and confirmed the sword-tip pixel is visible in only the first of the two sword fixtures. Slot 3 displayed an Estimated badge and matching 39.25 px pitches. Manual pitch and phase produced different pixels only for Slot 3 and retained binary alpha. Approval received those exact pixels. All Source PNGs and sidecars stayed byte-for-byte unchanged and fake Codex remained at four requests."
    );
  } finally {
    await s.close();
  }
});
