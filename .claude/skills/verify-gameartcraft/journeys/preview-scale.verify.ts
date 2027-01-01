import { resolve } from "node:path";

import { expect } from "@playwright/test";
import type { Locator } from "@playwright/test";

import {
  drawnScale,
  jobStatus,
  openJob,
  reviewSelected,
} from "../../../../apps/desktop/tests/jobs-ui-helpers";
import { activate, launchApp, test } from "../harness";

const fixtures = resolve(
  import.meta.dirname,
  "../../../../crates/core/tests/fixtures/real-grid"
);

async function expectWholeScale(image: Locator, label: Locator, size: number) {
  let scale = 0;
  // After a window resize the drawing and its label settle together.
  await expect(async () => {
    scale = await drawnScale(image, size);
    expect(scale).toBeCloseTo(Math.round(scale), 2);
    await expect(label).toContainText(`${Math.round(scale)}×`, {
      timeout: 200,
    });
  }).toPass({ timeout: 5000 });
  return Math.round(scale);
}

async function expectApart(first: Locator, second: Locator) {
  const [a, b] = await Promise.all([first.boundingBox(), second.boundingBox()]);
  if (a === null || b === null) {
    throw new Error("Expected both previews to be laid out");
  }
  expect(
    a.x + a.width <= b.x ||
      b.x + b.width <= a.x ||
      a.y + a.height <= b.y ||
      b.y + b.height <= a.y
  ).toBe(true);
}

test("draws the prepared Candidate at the labelled whole scale in Generate and Jobs", async () => {
  const s = await launchApp({
    codex: "fake",
    fakeImage: resolve(fixtures, "clean-guided.png"),
  });
  try {
    const { page } = s;
    const prompt = "Knight with equal pixels";
    await page.setViewportSize({ width: 1440, height: 900 });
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
      .getByRole("button", { name: "64", exact: true })
      .click();
    await page.getByLabel("Candidate count (1–4)").fill("2");
    await activate(page.getByRole("button", { name: "Generate 2 candidates" }));

    const generate = page.getByRole("region", { name: "Generation Jobs" });
    const tools = page.getByRole("toolbar", {
      name: "Candidate preview tools",
    });
    const image = generate.getByRole("img", {
      name: "Prepared candidate",
      exact: true,
    });
    await expect(image).toBeVisible({ timeout: 20_000 });
    await s.capture("generate-fit");
    const fit = tools.getByRole("button", { name: /^Fit/u });
    await activate(fit);
    await expectWholeScale(image, fit, 64);

    const twelve = tools.getByRole("button", { name: "12×", exact: true });
    await activate(twelve);
    expect(await expectWholeScale(image, twelve, 64)).toBe(12);
    await s.capture("generate-12x");
    await activate(fit);

    const actual = generate.getByRole("img", {
      name: "Prepared preview at 1:1",
    });
    expect(await drawnScale(actual, 64)).toBeCloseTo(1, 2);
    await expectApart(image, actual);
    const facts =
      /^Prepared 64 × 64 · Source \d+ × \d+ · (?:Transparent|Opaque)$/u;
    const generateFacts = await generate.getByText(facts).textContent();

    await openJob(page, prompt);
    await expect(jobStatus(page, prompt)).toHaveText("2 to review", {
      timeout: 20_000,
    });
    const detail = page.getByRole("region", { name: "Job detail" });
    const jobImage = detail.getByRole("img", {
      name: "Prepared candidate",
      exact: true,
    });
    const jobFit = page
      .getByRole("toolbar", { name: "Stage zoom" })
      .getByRole("button", { name: /^Fit/u });
    await expect(jobImage).toBeVisible();
    const large = await expectWholeScale(jobImage, jobFit, 64);
    const jobActual = detail.getByRole("img", {
      name: "Prepared preview at 1:1",
    });
    expect(await drawnScale(jobActual, 64)).toBeCloseTo(1, 2);
    await expectApart(jobImage, jobActual);
    await expect(detail.getByText(generateFacts ?? "missing")).toBeVisible();
    await s.capture("jobs-fit");

    await page.setViewportSize({ width: 1900, height: 1200 });
    await expect
      .poll(async () => await drawnScale(jobImage, 64))
      .toBeGreaterThan(large);
    await expectWholeScale(jobImage, jobFit, 64);
    await s.capture("jobs-fit-large-window");

    await reviewSelected(page);
    await activate(page.getByRole("button", { name: "Compare", exact: true }));
    const compare = page.getByRole("region", { name: "Source / Prepared" });
    const compared = compare
      .getByRole("img", { name: "Prepared preview", exact: true })
      .first();
    const header = compare.getByText(/^All targets/u);
    await expect(compared).toBeVisible();
    await expectWholeScale(compared, header, 64);
    await s.capture("compare");
    await page.setViewportSize({ width: 1440, height: 760 });
    await expectWholeScale(compared, header, 64);
    await s.capture("compare-short-window");
    // Two cards to a page set the Source beside the result.
    await page.setViewportSize({ width: 1100, height: 700 });
    await expectApart(
      compare.getByRole("img", { name: "Source", exact: true }).first(),
      compared
    );
    expect(await expectWholeScale(compared, header, 64)).toBeGreaterThan(1);
    await s.capture("compare-narrow-window");
    await page.setViewportSize({ width: 1440, height: 760 });

    await activate(
      page.getByRole("button", { name: "Adjust grid", exact: true })
    );
    const grid = page.getByRole("region", { name: "Pixel grid" });
    await grid.getByRole("button", { name: "Crop", exact: true }).click();
    await expect(
      page.getByRole("region", { name: "Prepared" }).locator("output")
    ).toHaveText("up to date");
    const reviewed = await page
      .getByRole("region", { name: "Prepared" })
      .getByRole("img", { name: "Prepared preview at 1:1" })
      .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await expect
      .poll(
        async () =>
          await actual.evaluate((canvas: HTMLCanvasElement) =>
            canvas.toDataURL()
          )
      )
      .toBe(reviewed);
    await s.capture("generate-after-grid-review");
  } finally {
    await s.close();
  }
});
