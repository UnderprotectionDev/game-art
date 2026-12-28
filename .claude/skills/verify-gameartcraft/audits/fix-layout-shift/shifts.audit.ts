// Layout-shift audit flows. Same file runs against the BEFORE snapshot and the
// AFTER worktree build; never edit it between the two runs.
import { cpSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";

import { test } from "../../harness";
import { buildFixtures } from "./fixture";
import { fixtures, launch, run } from "./shift";
import type { Shift } from "./shift";

const widths: [number, number][] = [
  [1440, 900],
  [1100, 760],
];
const LONG =
  "Ormancı şövalye — ağaç ruhu, yosunlu zırhlı, kehribar kılıçlı bir orman muhafızı idle pozda; yan görünüş, sınırlı palet ve okunaklı siluet";

test.beforeAll(() => {
  buildFixtures(fixtures);
});

async function enter(x: Shift, folder: string, open: boolean) {
  const { page } = x;
  await x.pickPath(folder);
  if (open) {
    x.stall(1500);
    await page
      .getByRole("button", { name: /^Open project/u })
      .first()
      .click();
  } else {
    await page
      .getByRole("button", { name: "Create project", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Project name" })
      .fill("Ormancı Platformer");
    await page.getByRole("button", { name: "Choose folder" }).click();
    x.stall(1200);
    await page.getByRole("button", { name: "Create Project" }).click();
  }
  await expect(page.getByText("Writable", { exact: true })).toBeVisible({
    timeout: 30_000,
  });
}

const count = (x: Shift) => {
  const f = resolve(x.home, "count");
  return existsSync(f) ? readFileSync(f, "utf-8") : "0";
};

async function jobsOverview(x: Shift) {
  const { page } = x;
  await page.getByRole("tab", { name: "Jobs", exact: true }).click();
  const back = page.getByRole("button", { name: "‹ Jobs", exact: true });
  const overview = page.getByRole("button", {
    name: "Jobs overview",
    exact: true,
  });
  await expect(back.or(overview).filter({ visible: true })).toBeVisible();
  await ((await back.isVisible()) ? back : overview).click();
}

for (const [w, h] of widths) {
  test(`library ${w}`, async () => {
    const x = await launch("library", w, h);
    const { page } = x;
    try {
      const folder = resolve(x.root, "big");
      cpSync(resolve(fixtures, "big"), folder, { recursive: true });
      await run(x, "start-screen", async () => {
        await x.settle(1500);
      });
      await run(x, "open-project-cold", async () => {
        await enter(x, folder, true);
        await x.settle(3000);
      });
      await run(x, "all-assets", async () => {
        x.stall(800);
        await page.getByRole("button", { name: /^All assets/u }).click();
        await x.settle();
      });
      await run(x, "search", async () => {
        const search = page.getByRole("textbox", { name: "Search assets" });
        await search.pressSequentially("knight", { delay: 120 });
        await x.settle(1500);
        await search.fill("zzz-nothing");
        await x.settle(1500);
        await search.fill("");
        await x.settle(1500);
      });
      await run(x, "shelf-filter", async () => {
        await page
          .getByRole("navigation", { name: "Shelves" })
          .getByRole("button", { name: /^characters/u })
          .first()
          .click();
        await x.settle(1500);
        await page.getByRole("button", { name: /^All assets/u }).click();
        await x.settle(1500);
      });
      await run(x, "zoom", async () => {
        const zoom = page.getByRole("group", { name: "Library zoom" });
        await zoom.getByText("2×").click();
        await x.settle(1500);
        await zoom.getByText("Fit").click();
        await x.settle(1500);
      });
      await run(x, "select-tile", async () => {
        x.stall(800);
        await page.locator(".library-tile").first().click();
        await x.settle();
        await page.locator(".library-tile").nth(3).click();
        await x.settle();
      });
      await run(x, "select-hd", async () => {
        const search = page.getByRole("textbox", { name: "Search assets" });
        await search.fill("Title Screen");
        await x.settle(1200);
        x.stall(800);
        await page
          .getByRole("button", { name: /Title Screen Key Art/u })
          .first()
          .click({ timeout: 5000 })
          .catch(() => null);
        await x.settle(3000);
        await search.fill("");
        await x.settle(1200);
      });
      await run(x, "open-detail", async () => {
        x.stall(800);
        await page.locator(".library-tile").first().dblclick();
        await x.settle(3000);
      });
      await run(x, "record-tab", async () => {
        const detail = page.getByRole("region", {
          name: "Asset detail",
          exact: true,
        });
        x.stall(800);
        await detail.getByRole("tab", { name: "Record", exact: true }).click();
        await x.settle(3000);
      });
      await run(x, "candidates-shelf", async () => {
        await page
          .getByRole("navigation", { name: "Breadcrumb" })
          .getByRole("button", { name: "Library", exact: true })
          .click();
        await x.settle(1000);
        await page
          .getByRole("navigation", { name: "Library views" })
          .getByRole("button", { name: /^Candidates/u })
          .click();
        await x.settle(2000);
        await page.locator(".library-tile").first().click();
        await x.settle(2500);
      });
    } finally {
      await x.finish();
    }
  });

  test(`generate-jobs ${w}`, async () => {
    const x = await launch("generate-jobs", w, h, {
      codex: "fake",
      fakeImage: resolve(fixtures, "sprite-1024.png"),
    });
    const { page } = x;
    try {
      await run(x, "create-project", async () => {
        await enter(x, x.projectFolder, false);
        await x.settle(2000);
      });
      for (let n = 1; n <= 4; n += 1) {
        x.plan(n, "pending");
      }
      await run(x, "composer", async () => {
        await page.getByRole("tab", { name: "Generate", exact: true }).click();
        await x.settle(1500);
        await page.getByLabel("Prompt", { exact: true }).fill(LONG);
        await page.getByLabel("Candidate count (1–4)").fill("4");
        await x.settle(1000);
      });
      await run(x, "submit", async () => {
        await page
          .getByRole("button", { name: "Generate 4 candidates" })
          .click();
        await x.settle(3000);
      });
      await run(x, "slot-1-arrives", async () => {
        await expect.poll(() => count(x), { timeout: 20_000 }).toBe("1");
        x.release(1);
        await x.settle(3500);
      });
      await run(x, "jobs-view", async () => {
        await page.getByRole("tab", { name: "Jobs", exact: true }).click();
        await x.settle(1500);
        await page
          .getByRole("navigation", { name: "Generation jobs" })
          .locator(".jobs-rail-row")
          .first()
          .click();
        await x.settle(2000);
      });
      await run(x, "slots-arrive", async () => {
        for (const n of [2, 3]) {
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          await expect
            .poll(() => count(x), { timeout: 20_000 })
            .toBe(String(n));
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          await x.settle(1500);
          x.release(n);
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          await x.settle(3000);
        }
      });
      await run(x, "activity-pill", async () => {
        await page.getByRole("tab", { name: "Library", exact: true }).click();
        await x.settle(1500);
        await expect.poll(() => count(x), { timeout: 20_000 }).toBe("4");
        x.release(4);
        await x.settle(3500);
      });
      await run(x, "review", async () => {
        await jobsOverview(x);
        await x.settle(1200);
        await page
          .getByRole("navigation", { name: "Generation jobs" })
          .locator(".jobs-rail-row")
          .first()
          .click();
        await x.settle(1500);
        await page.getByRole("button", { name: "Slot 2", exact: true }).click();
        await x.settle(1500);
        const review = page.getByRole("button", { name: /^Review C-/u });
        x.stall(700);
        await review.first().click();
        await x.settle(3000);
      });
      await run(x, "many-jobs", async () => {
        const prompts = [
          "Red potion",
          "Blue potion",
          "Mossy treasure chest, side view",
          "Glowshroom cluster",
          "Ember salamander",
          "Elixir bottles",
          "Mimic chest",
          "Fern",
          "Knight alternate pose",
          "Lantern moth keeper",
        ];
        for (const [i, p] of prompts.entries()) {
          x.plan(5 + i, i === prompts.length - 1 ? "pending" : "ok");
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          await page
            .getByRole("tab", { name: "Generate", exact: true })
            .click();
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          await page.getByLabel("Prompt", { exact: true }).fill(p);
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          await page.getByLabel("Candidate count (1–4)").fill("1");
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          await page
            .getByRole("button", { name: "Generate 1 candidate" })
            .click();
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          await x.settle(1200);
        }
        await page.getByRole("tab", { name: "Jobs", exact: true }).click();
        await x.settle(2500);
      });
      await run(x, "jobs-filters", async () => {
        await jobsOverview(x);
        await page
          .getByRole("button", { name: /^Running/u })
          .first()
          .click();
        await x.settle(1500);
        await page.getByRole("button", { name: /^All/u }).first().click();
        await x.settle(1500);
        x.release(14);
        await x.settle(3000);
      });
      await run(x, "cancel-dialog", async () => {
        x.plan(15, "pending");
        await page.getByRole("tab", { name: "Generate", exact: true }).click();
        await page
          .getByLabel("Prompt", { exact: true })
          .fill("Held for cancel dialog");
        await page
          .getByRole("button", { name: "Generate 1 candidate" })
          .click();
        await x.settle(1500);
        await jobsOverview(x);
        await page
          .getByRole("navigation", { name: "Generation jobs" })
          .locator(".jobs-rail-row", { hasText: "Held for cancel" })
          .first()
          .click();
        await x.settle(1500);
        await page.getByRole("button", { name: "Cancel job" }).click();
        await x.settle(1500);
        await page.getByRole("button", { name: "Keep running" }).click();
        await x.settle(1500);
        x.release(15);
        await x.settle(2500);
      });
    } finally {
      await x.finish();
    }
  });

  test(`editor-export ${w}`, async () => {
    const x = await launch("editor-export", w, h);
    const { page } = x;
    try {
      await run(x, "create-project", async () => {
        await enter(x, x.projectFolder, false);
        await x.settle(1500);
      });
      await run(x, "import-preview", async () => {
        await x.pickPath(resolve(fixtures, "hd-4096.png"));
        x.stall(1200);
        await page.getByRole("button", { name: "Import PNG" }).first().click();
        await x.settle(3500);
      });
      await run(x, "import-cancel-1024", async () => {
        await page.getByRole("button", { name: "Cancel" }).first().click();
        await x.settle(1000);
        await x.pickPath(resolve(fixtures, "sprite-1024.png"));
        await page.getByRole("button", { name: "Import PNG" }).first().click();
        await x.settle(2500);
        await page.getByRole("button", { name: "Custom" }).press("Enter");
        await page.getByRole("spinbutton", { name: "Sprite width" }).fill("64");
        await page
          .getByRole("spinbutton", { name: "Sprite height" })
          .fill("64");
        await x.settle(800);
      });
      const editor = page.getByRole("region", { name: "Image editor" });
      const dock = editor.getByRole("toolbar", { name: "Editor tools" });
      await run(x, "open-editor", async () => {
        x.stall(1200);
        await page.getByRole("button", { name: "Import and edit" }).click();
        await expect(editor).toBeVisible({ timeout: 20_000 });
        await x.settle(3500);
      });
      await run(x, "tool-switch", async () => {
        for (const tool of ["Scale", "Palette", "Grid"]) {
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          await dock.getByRole("button", { name: tool, exact: true }).click();
          // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
          await x.settle(1500);
        }
      });
      await run(x, "apply-grid", async () => {
        const panel = editor.locator(
          ".editor-tool-mount:not([hidden]) .editor-inspector"
        );
        x.stall(1500);
        await panel.getByRole("button", { name: "Apply grid" }).click();
        await x.settle(4000);
      });
      await run(x, "approve", async () => {
        x.stall(500);
        await editor.getByRole("button", { name: /^Keep C-/u }).click();
        await x.settle(2000);
        const approval = page.getByRole("dialog", {
          name: "Approve new Asset",
        });
        await approval.getByLabel("Asset name").fill("");
        await approval
          .getByRole("button", { name: "Approve new Asset" })
          .click()
          .catch(() => null);
        await x.settle(1500);
        await approval
          .getByLabel("Asset name")
          .fill("Ormancı Şövalye — Ağaç Ruhu Muhafızı");
        await x.settle(800);
        x.stall(1500);
        await approval
          .getByRole("button", { name: "Approve new Asset" })
          .click();
        await x.settle(4000);
        await approval
          .getByRole("button", { name: "Close", exact: true })
          .last()
          .click();
        await x.settle(1500);
      });
      await run(x, "export", async () => {
        await editor
          .getByRole("navigation", { name: "Editor location" })
          .getByRole("button", { name: "Library" })
          .click();
        await x.settle(1500);
        await page.getByRole("button", { name: /^All assets/u }).click();
        await x.settle(1500);
        await page.locator(".library-tile").first().dblclick();
        await x.settle(2000);
        x.stall(1500);
        await page
          .getByRole("region", { name: "Asset detail", exact: true })
          .getByRole("button", { name: "Review export" })
          .click();
        await x.settle(4000);
        const receipts = page.getByRole("region", { name: "PNG export" });
        await x.saveTo(resolve(x.root, "out.png"));
        x.stall(1500);
        await receipts
          .getByRole("button", { name: "Export PNG", exact: true })
          .click();
        await x.settle(4500);
      });
    } finally {
      await x.finish();
    }
  });

  test(`shell-connection ${w}`, async () => {
    const x = await launch("shell-connection", w, h, { codex: "fake" });
    const { page } = x;
    try {
      await run(x, "create-validation", async () => {
        await page
          .getByRole("button", { name: "Create project", exact: true })
          .click();
        await x.settle(1000);
        await page.getByRole("textbox", { name: "Project name" }).fill("   ");
        await page.getByRole("textbox", { name: "Project name" }).blur();
        await x.settle(1000);
        await page
          .getByRole("button", { name: "Create Project" })
          .click()
          .catch(() => null);
        await x.settle(1500);
        await page
          .getByRole("textbox", { name: "Project name" })
          .fill("Ormancı Platformer");
        await x.pickPath(x.projectFolder);
        x.stall(800);
        await page.getByRole("button", { name: "Choose folder" }).click();
        await x.settle(2000);
        x.stall(1200);
        await page.getByRole("button", { name: "Create Project" }).click();
        await expect(page.getByText("Writable", { exact: true })).toBeVisible({
          timeout: 30_000,
        });
        await x.settle(3000);
      });
      await run(x, "switcher-menu", async () => {
        await page.getByRole("button", { name: "Project switcher" }).click();
        await x.settle(1200);
        await page.keyboard.press("Escape");
        await x.settle(800);
      });
      await run(x, "ai-connection", async () => {
        x.stall(1500);
        await page
          .getByRole("button", { name: "AI Connection", exact: true })
          .first()
          .click();
        await x.settle(4000);
      });
      await run(x, "recheck", async () => {
        const connection = page.getByRole("region", {
          name: "AI Connection",
          exact: true,
        });
        const recheck = connection
          .getByRole("button", { name: /Recheck|Check/u })
          .first();
        x.stall(1500);
        await recheck.click();
        await x.settle(4000);
      });
      await run(x, "back", async () => {
        await page
          .getByRole("button", { name: "Back to Library" })
          .click()
          .catch(() => null);
        await x.settle(1500);
      });
      await run(x, "close-reopen", async () => {
        await page.getByRole("button", { name: "Project switcher" }).click();
        await page.getByRole("menuitem", { name: "Close Project" }).click();
        await x.settle(1500);
        await x.pickPath(x.projectFolder);
        x.stall(1500);
        await page
          .getByRole("button", { name: /^Open project/u })
          .first()
          .click();
        await x.settle(4000);
      });
    } finally {
      await x.finish();
    }
  });
}
