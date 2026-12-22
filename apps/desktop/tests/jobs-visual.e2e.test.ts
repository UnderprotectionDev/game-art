import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { expect, test, _electron as electron } from "@playwright/test";
import type { Page } from "@playwright/test";

import { fakeCodexProvider as provider } from "./fake-codex";
import { showJobHistory, slotFacts } from "./jobs-ui-helpers";

const paper = process.env.GAC_PAPER_EVIDENCE_DIR;
const paperSprites = process.env.GAC_APPROVAL_PAPER_ASSETS;
const fixtures = resolve(
  import.meta.dirname,
  "../../../crates/core/tests/fixtures"
);
const sprites = {
  clean: resolve(fixtures, "real-grid/grid-guide-input.png"),
  a: resolve(fixtures, "real-grid/character-a.png"),
  b: resolve(fixtures, "real-grid/character-b.png"),
  c: resolve(fixtures, "real-grid/character-c.png"),
  uncertain: resolve(fixtures, "real-grid/uncertain-draft.png"),
  gem: resolve(fixtures, "real-grid/unguided-gem.png"),
  guided: resolve(fixtures, "real-grid/clean-guided.png"),
};

const shot = async (page: Page, name: string) => {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  if (!name.startsWith("10.")) {
    await page.waitForTimeout(150);
  }
  // The shell itself never scrolls; columns own their scroll.
  expect(
    await page.evaluate(() => ({
      x: window.scrollX,
      y: window.scrollY,
      root: document.querySelector(".app-root")?.scrollTop ?? 0,
    }))
  ).toEqual({ x: 0, y: 0, root: 0 });
  await page.screenshot({
    path: resolve(paper ?? test.info().outputDir, `${name}.app.png`),
    animations: "disabled",
    caret: "hide",
    scale: "css",
  });
};
const generate = async (page: Page, prompt: string, count: number) => {
  await page.getByRole("tab", { name: "Generate", exact: true }).click();
  await page.getByLabel("Prompt", { exact: true }).fill(prompt);
  await page.getByLabel("Candidate count (1–4)").fill(String(count));
  await page
    .getByRole("button", { name: /^Generate [1-4] candidates?$/u })
    .click();
  await page.getByRole("tab", { name: "Jobs", exact: true }).click();
  await showJobHistory(page);
};
const row = (page: Page, title: string) =>
  page.locator(".jobs-rail-row", { hasText: title });
const status = (page: Page, title: string) =>
  row(page, title).locator(".jobs-rail-status");
const tray = (page: Page, slot: number) =>
  page.getByRole("button", { name: `Slot ${slot}`, exact: true });

test("Jobs & Candidate Review Paper states in a real 1440 × 900 Electron project", async () => {
  test.setTimeout(300_000);

  const desktop = resolve(import.meta.dirname, "..");
  const electronPath: unknown = createRequire(import.meta.url)("electron");
  if (typeof electronPath !== "string") {
    throw new TypeError("Electron unavailable");
  }
  const home = test.info().outputPath("provider");
  const bin = test.info().outputPath("codex-bin");
  const root = test.info().outputPath("project");
  for (const directory of [home, bin, resolve(root, "assets")]) {
    mkdirSync(directory, { recursive: true });
  }
  writeFileSync(
    resolve(root, "gameartcraft.json"),
    JSON.stringify({
      schemaVersion: 1,
      id: randomUUID(),
      name: "Ormancı Platformer",
    })
  );
  writeFileSync(resolve(bin, "codex"), provider(home, sprites.clean), {
    mode: 0o755,
  });
  const env = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) =>
      key !== "ELECTRON_RUN_AS_NODE" && value !== undefined
        ? [[key, value]]
        : []
    )
  );
  env.PATH = `${bin}:${env.PATH ?? "/usr/bin:/bin"}`;
  const userDataArg = `--user-data-dir=${test.info().outputPath("user-data")}`;
  const app = await electron.launch(
    process.env.PACKAGED_SMOKE === "1"
      ? {
          env,
          executablePath: resolve(
            desktop,
            "dist/mac-arm64/GameArtCraft.app/Contents/MacOS/GameArtCraft"
          ),
          args: [userDataArg],
        }
      : { env, executablePath: electronPath, args: [desktop, userDataArg] }
  );
  const plan = (n: number, mode: string, png?: string) => {
    writeFileSync(resolve(home, `plan-${n}`), mode);
    if (png !== undefined) {
      writeFileSync(resolve(home, `png-${n}`), png);
    }
  };
  const release = (n: number) => {
    writeFileSync(resolve(home, `release-${n}`), "");
  };
  try {
    const page = await app.firstWindow();
    await page
      .getByRole("button", { name: "AI Connection", exact: true })
      .click();
    await expect(
      page.getByText(/verified with your first generation/u)
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, root);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Your Library starts here" })
    ).toBeVisible();
    await shot(page, "10.1-empty");
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Your next asset starts here" })
    ).toBeVisible();
    await shot(page, "05.1-empty");

    // J-A · Glowshroom cluster: S1 checked, S2 never returns, job cancelled.
    plan(1, "ok", sprites.gem);
    plan(2, "pending");
    await generate(page, "Glowshroom cluster", 4);
    await row(page, "Glowshroom cluster").click();
    await expect(tray(page, 2)).toContainText("Drawing…");
    await page.getByRole("button", { name: "Cancel job" }).click();
    const cancelDialog = page.getByRole("alertdialog", { name: /^Cancel J-/u });
    await cancelDialog.getByRole("button", { name: /^Cancel J-/u }).click();
    await expect(status(page, "Glowshroom cluster")).toHaveText(/cancelled/u);

    // J-B · Mimic chest: two clean Candidates; one is approved.
    plan(3, "ok", sprites.b);
    plan(4, "ok", sprites.c);
    await generate(page, "Mimic chest", 2);
    await expect(status(page, "Mimic chest")).toHaveText("2/2 done");
    await row(page, "Mimic chest").click();
    await tray(page, 1).click();
    await page.getByRole("button", { name: /^Review C-/u }).click();
    const approve = page.getByRole("button", {
      name: /^Approve C-/u,
    });
    await expect(approve).toBeEnabled({ timeout: 20_000 });
    await approve.press("Enter");
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
    await expect(approval).toBeVisible();
    await approval.getByLabel("Asset name").fill("Asset test");
    await approval.getByRole("button", { name: "Approve new Asset" }).click();
    await expect(approval.getByText("Approved", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");

    // J-C · Ember salamander: S1 done, S2 cut off, S3 and S4 unknown.
    plan(5, "ok", sprites.a);
    plan(6, "cutoff", sprites.c);
    plan(7, "unknown");
    plan(8, "unknown");
    await generate(page, "Ember salamander, side view", 4);
    await expect(status(page, "Ember salamander")).toHaveText("2 unknown", {
      timeout: 30_000,
    });
    await row(page, "Ember salamander").click();
    await tray(page, 1).click();
    await shot(page, "05.4-recovery");
    await tray(page, 2).click();
    await shot(page, "05.2-turn-incomplete");
    await tray(page, 4).click();
    await shot(page, "05.2-unknown");

    // J-D · Lantern-moth keeper: three Candidates, S4 tool failure.
    plan(9, "ok", sprites.clean);
    plan(10, "ok", sprites.guided);
    plan(11, "ok", sprites.uncertain);
    plan(12, "fail");
    await generate(page, "Lantern-moth keeper, idle pose", 4);
    await expect(status(page, "Lantern-moth keeper")).toHaveText("S4 failed", {
      timeout: 30_000,
    });
    await row(page, "Lantern-moth keeper").click();
    const railBounds = await page
      .getByRole("navigation", { name: "Generation jobs" })
      .boundingBox();
    const selectedBounds = await row(page, "Lantern-moth keeper").boundingBox();
    if (railBounds === null || selectedBounds === null) {
      throw new Error("Missing Jobs rail or selected row");
    }
    // Paper's 8 px inset leaves room for selection and keyboard focus.
    expect(selectedBounds.x - railBounds.x).toBeGreaterThanOrEqual(8);
    expect(
      railBounds.x + railBounds.width - selectedBounds.x - selectedBounds.width
    ).toBeGreaterThanOrEqual(8);
    expect(
      await status(page, "Lantern-moth keeper").evaluate(
        (label) => label.scrollWidth <= label.clientWidth
      )
    ).toBe(true);
    await tray(page, 4).click();
    await shot(page, "05.2-three-ready-one-failed");
    await tray(page, 3).click();
    await page.getByRole("button", { name: /^Review C-/u }).click();
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await shot(page, "05.3-missing-slot");
    // S3's grid is uncertain: adjust it in Single review.
    await page.getByRole("button", { name: "Adjust grid" }).click();
    await expect(page.getByText("up to date")).toBeVisible({
      timeout: 20_000,
    });
    await shot(page, "05.3-grid-uncertain");
    const gridWorker = await app.evaluate(
      ({ app: electronApp }) =>
        electronApp
          .getAppMetrics()
          .find((metric) => metric.name === "GameArtCraft Core")?.pid
    );
    if (gridWorker === undefined) {
      throw new Error("Core worker unavailable");
    }
    process.kill(gridWorker, "SIGSTOP");
    try {
      await page.getByLabel("Pitch X").fill("39");
      await expect(
        page.locator(".jobs-grid-prepared-status [data-slot=spinner]")
      ).toBeVisible();
      await expect(page.getByText("Updating prepared preview")).toBeVisible();
      await expect(
        page.getByText(/Previous preview · Local preview/u)
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /^Approve C-.* with this grid$/u })
      ).toBeDisabled();
      await shot(page, "10.2-preview");
    } finally {
      process.kill(gridWorker, "SIGCONT");
    }
    await expect(page.getByText("up to date")).toBeVisible({
      timeout: 20_000,
    });
    const gridOverlay = page.getByRole("button", { name: "Grid · px/cell" });
    await gridOverlay.click();
    await expect(gridOverlay).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", { name: "Open in Editor" }).click();
    const imageEditor = page.getByRole("region", { name: "Image editor" });
    await expect(imageEditor).toBeVisible();
    await imageEditor
      .getByRole("navigation", { name: "Editor location" })
      .getByRole("button", { name: "Jobs" })
      .click();
    await expect(page.getByLabel("Pitch X")).toHaveValue("39");
    await expect(gridOverlay).toHaveAttribute("aria-pressed", "false");
    await gridOverlay.click();
    await page.getByRole("button", { name: "Reset to detected" }).click();

    // Retry S4: Attempt 2 runs, then finishes without a verified PNG.
    await row(page, "Lantern-moth keeper").click();
    await tray(page, 4).click();
    plan(13, "pending");
    await page
      .getByRole("button", { name: "Retry S4 · 1 new AI request" })
      .click();
    await expect(tray(page, 4)).toContainText("Attempt 2");
    await shot(page, "05.2-retry");
    plan(13, "missing");
    release(13);
    await expect(status(page, "Lantern-moth keeper")).toHaveText("PNG error");
    await shot(page, "05.2-png-missing");
    plan(14, "ok", sprites.b);
    await page
      .getByRole("button", { name: "Retry S4 · 1 new AI request" })
      .click();
    await expect(status(page, "Lantern-moth keeper")).toHaveText("4/4 done");
    await tray(page, 1).click();
    await page.getByRole("button", { name: /^Review C-/u }).click();
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await expect(page.locator(".jobs-compare-prepared img")).toHaveCount(4, {
      timeout: 20_000,
    });
    await shot(page, "05.3-compare");
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(1100, 900);
    });
    await expect
      .poll(async () => await page.evaluate(() => window.innerWidth))
      .toBe(1100);
    await shot(page, "05.3-narrow");
    await page.getByRole("button", { name: "‹ Jobs" }).click();
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
    });
    await expect
      .poll(async () => await page.evaluate(() => window.innerWidth))
      .toBe(1440);

    // J-H · HD forest clearing.
    plan(15, "ok", sprites.gem);
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByRole("button", { name: "HD", exact: true }).click();
    await generate(page, "Forest clearing at dusk", 1);
    await expect(status(page, "Forest clearing")).toHaveText("1/1 done");
    await row(page, "Forest clearing").click();
    await page.getByRole("button", { name: /^Review C-/u }).click();
    await shot(page, "05.3-hd");
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    await page.getByRole("button", { name: "Pixel art", exact: true }).click();

    // J-E · Elixir bottles: usage limit after S2, continue, then cancel.
    plan(
      16,
      "ok",
      paperSprites === undefined
        ? sprites.c
        : resolve(paperSprites, "elixir-orange.png")
    );
    plan(
      17,
      "quota",
      paperSprites === undefined
        ? sprites.gem
        : resolve(paperSprites, "elixir-purple.png")
    );
    await generate(page, "Elixir bottles, item set", 4);
    await expect(status(page, "Elixir bottles")).toHaveText("2 waiting", {
      timeout: 30_000,
    });
    await row(page, "Elixir bottles").click();
    await tray(page, 2).click();
    await shot(page, "05.4-limit-known");
    writeFileSync(resolve(home, "quota"), "unknown");
    await page.getByRole("button", { name: "Recheck", exact: true }).click();
    await expect(
      page.getByText(/Reset unknown · new requests and retries paused/u)
    ).toBeVisible();
    await shot(page, "05.4-limit-unknown");
    rmSync(resolve(home, "quota"));
    await page.getByRole("button", { name: "Recheck", exact: true }).click();
    const resume = page.getByRole("button", { name: /^Continue · send 2/u });
    await expect(resume).toBeVisible();
    await shot(page, "05.4-continue");
    plan(18, "hold", sprites.clean);
    plan(19, "pending");
    try {
      await resume.click();
      await expect(tray(page, 3)).toContainText("Ready to review");
      await tray(page, 3).click();
      await expect(slotFacts(page)).toContainText("Still open");
      await shot(page, "05.2-awaiting-turn");
    } finally {
      release(18);
    }
    await expect(tray(page, 4)).toContainText("Drawing…");
    // The slot can show Drawing before turn/start reaches the fake provider.
    await expect
      .poll(() => readFileSync(resolve(home, "count"), "utf-8"))
      .toBe("19");
    writeFileSync(resolve(home, "slow-interrupt"), "");
    const cancel = page.getByRole("button", { name: "Cancel job" });
    await cancel.click();
    await shot(page, "10.3-cancel");
    await cancelDialog
      .getByRole("button", { name: "Keep running" })
      .press("Escape");
    await expect(cancel).toBeFocused();
    await shot(page, "10.5-focus-returned");
    const switcher = page.getByRole("button", { name: "Project switcher" });
    await switcher.press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    const closeDialog = page.getByRole("alertdialog", {
      name: "Close Ormancı Platformer?",
    });
    await expect(
      closeDialog.getByRole("button", { name: "Keep project open" })
    ).toBeFocused();
    await shot(page, "10.3-close-project");
    await page.keyboard.press("Escape");
    await expect(switcher).toBeFocused();
    await cancel.press("Enter");
    await expect(
      cancelDialog.getByRole("button", { name: "Keep running" })
    ).toBeFocused();
    await shot(page, "10.5-dialog-focus");
    await cancelDialog
      .getByRole("button", { name: /^Cancel J-/u })
      .press("Enter");
    await expect(status(page, "Elixir bottles")).toHaveText("Stopping");
    await tray(page, 2).click();
    await shot(page, "05.4-cancelling");

    // Overview across every job.
    await page.getByRole("button", { name: "Jobs overview" }).click();
    await expect(
      page.getByRole("heading", { name: "Overview", exact: true })
    ).toBeVisible();
    await shot(page, "05.1-overview");
    await row(page, "Elixir bottles").click();
    await tray(page, 2).click();
    await expect(
      page.getByRole("img", { name: "Prepared candidate" })
    ).toBeVisible();

    // Crash the worker while the job is still in flight. The renderer keeps
    // the old frame visible until the replacement worker answers.
    await app.evaluate(({ app: electronApp }) => {
      const worker = electronApp
        .getAppMetrics()
        .find((metric) => metric.name === "GameArtCraft Core");
      if (worker === undefined) {
        throw new Error("Core worker unavailable");
      }
      process.kill(worker.pid, "SIGKILL");
    });
    await expect(
      page.getByText("Reconnecting to the local worker")
    ).toBeVisible();
    await shot(page, "10.4-worker-reconnecting");
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await expect(page.getByText("Writable", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(status(page, "Elixir bottles")).toHaveText(/unknown/u, {
      timeout: 30_000,
    });
    await row(page, "Elixir bottles").click();
    await shot(page, "05.4-recovery-restart");
    expect(readFileSync(resolve(home, "count"), "utf-8")).toBe("19");

    rmSync(resolve(home, "slow-interrupt"));
    plan(20, "pending");
    await generate(page, "Close confirmation fixture", 1);
    await row(page, "Close confirmation fixture").click();
    await expect(tray(page, 1)).toContainText("Drawing…");
    await expect
      .poll(() => readFileSync(resolve(home, "count"), "utf-8"))
      .toBe("20");
    await switcher.press("Enter");
    await page.getByRole("menuitem", { name: "Close Project" }).press("Enter");
    await closeDialog
      .getByRole("button", { name: "Stop jobs and close" })
      .press("Enter");
    await expect(
      page.getByRole("button", { name: "Open Project" })
    ).toBeEnabled();
  } finally {
    const child = app.process();
    const deadline = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL");
      }
    }, 10_000);
    try {
      await app.close();
    } finally {
      clearTimeout(deadline);
    }
  }
});
