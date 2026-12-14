import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { expect, test, _electron as electron } from "@playwright/test";
import type { Page } from "@playwright/test";

/*
 * Paper 05 · Jobs & Candidate Review states, produced by a real Electron app
 * against a fake Codex app-server. Each request reads its behaviour from
 * `plan-<n>` and its PNG from `png-<n>` in the provider home, so the test
 * steers slot outcomes without touching product code.
 */
function provider(home: string, png: string) {
  return `#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
const home = ${JSON.stringify(home)};
const fallback = ${JSON.stringify(png)};
if (process.argv[2] === "--version") {
  console.log("codex-cli 0.174.0");
  process.exit(0);
}
const file = name => path.join(home, name);
const read = name => fs.existsSync(file(name)) ? fs.readFileSync(file(name), "utf-8").trim() : undefined;
const send = value => console.log(JSON.stringify(value));
const notify = (method, params) => send({method, params});
const response = (id, result) => send({id, result});
const quota = () => {
  const mode = read("quota");
  if (mode === undefined) return {usedPercent: 0};
  return mode === "unknown" ? {usedPercent: 100} : {usedPercent: 100, resetsAt: Math.floor(Date.now() / 1000) + 4980};
};
let threadId;
let turnId;
let number;
const lines = readline.createInterface({input: process.stdin});
const timers = [];
lines.on("close", () => timers.forEach(clearInterval));
const waitFor = (name, then) => {
  const timer = setInterval(() => {
    if (fs.existsSync(file(name))) {
      clearInterval(timer);
      then();
    }
  }, 25);
  timers.push(timer);
};
lines.on("line", line => {
  const request = JSON.parse(line);
  switch (request.method) {
    case "initialize":
      response(request.id, {codexHome: home, platformFamily: "unix", platformOs: "macos", userAgent: "fixture"});
      break;
    case "account/read":
      response(request.id, {requiresOpenaiAuth: true, account: {type: "chatgpt", email: null, planType: "pro"}});
      break;
    case "modelProvider/capabilities/read":
      notify("account/updated", {authMode: "chatgpt", planType: "pro", reason: "workspaceRoutingReady"});
      response(request.id, {imageGeneration: true, webSearch: true});
      break;
    case "account/rateLimits/read":
      response(request.id, {rateLimits: {limitId: "codex", primary: quota()}});
      break;
    case "thread/start":
      number = (Number(read("count") ?? "0")) + 1;
      threadId = "thread-" + number;
      turnId = "turn-" + number;
      response(request.id, {thread: {id: threadId}});
      break;
    case "turn/start": {
      fs.writeFileSync(file("count"), String(number));
      const n = number;
      const thread = threadId;
      const turn = turnId;
      const terminal = (status, error) => notify("turn/completed", {threadId: thread, turn: {id: turn, status, error}});
      const image = () => {
        const artifact = path.join(home, "generated_images", thread, "image.png");
        fs.mkdirSync(path.dirname(artifact), {recursive: true});
        fs.copyFileSync(read("png-" + n) ?? fallback, artifact);
        const item = {type: "imageGeneration", id: "image", status: "completed", savedPath: artifact, inputImages: []};
        notify("item/started", {threadId: thread, turnId: turn, item: {type: "imageGeneration", id: "image", status: "in_progress"}});
        notify("item/completed", {threadId: thread, turnId: turn, item});
      };
      const finish = mode => {
        switch (mode) {
          case "fail":
            terminal("failed", {message: "Synthetic generation failure", codexErrorInfo: null, additionalDetails: null});
            break;
          case "missing":
            terminal("completed", null);
            break;
          case "cutoff":
            image();
            terminal("interrupted", null);
            break;
          case "hold":
            image();
            waitFor("release-" + n, () => terminal("completed", null));
            break;
          case "pending":
            waitFor("release-" + n, () => finish(read("plan-" + n) ?? "ok"));
            break;
          case "quota":
            image();
            terminal("completed", null);
            fs.writeFileSync(file("quota"), "yes");
            break;
          default:
            image();
            terminal("completed", null);
        }
      };
      const mode = read("plan-" + n) ?? "ok";
      if (mode === "unknown") {
        send({id: request.id, error: {code: -32603, message: "Internal error"}});
        return;
      }
      response(request.id, {turn: {id: turn, status: "inProgress"}});
      if (mode === "pending") {
        fs.writeFileSync(file("plan-" + n), "ok");
      }
      finish(mode);
      break;
    }
    case "turn/interrupt":
      response(request.id, {});
      if (!fs.existsSync(file("slow-interrupt"))) {
        notify("turn/completed", {threadId, turn: {id: turnId, status: "interrupted", error: null}});
      }
      break;
  }
});
`;
}

const paper = process.env.GAC_PAPER_EVIDENCE_DIR;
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
  await page.waitForTimeout(150);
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
  const launch = async () =>
    await electron.launch({
      env,
      executablePath: electronPath,
      args: [desktop, userDataArg],
    });
  let app = await launch();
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
    let page = await app.firstWindow();
    await page.getByRole("button", { name: "AI Connection →" }).click();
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
      name: /^Approve C-.* with this grid$/u,
    });
    await expect(approve).toBeEnabled({ timeout: 20_000 });
    await approve.click();
    const approval = page.getByRole("dialog", { name: "Approve new Asset" });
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
    await page.getByLabel("Pitch X").fill("39");
    await shot(page, "05.3-grid-updating");
    await expect(page.getByText("up to date")).toBeVisible({
      timeout: 20_000,
    });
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
    plan(16, "ok", sprites.c);
    plan(17, "quota", sprites.gem);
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
    await resume.click();
    await expect(tray(page, 3)).toContainText("turn open");
    await tray(page, 3).click();
    await shot(page, "05.2-awaiting-turn");
    release(18);
    await expect(tray(page, 4)).toContainText("Drawing…");
    // The slot can show Drawing before turn/start reaches the fake provider.
    await expect
      .poll(() => readFileSync(resolve(home, "count"), "utf-8"))
      .toBe("19");
    writeFileSync(resolve(home, "slow-interrupt"), "");
    await page.getByRole("button", { name: "Cancel job" }).click();
    await expect(status(page, "Elixir bottles")).toHaveText("Stopping");
    await tray(page, 2).click();
    await shot(page, "05.4-cancelling");

    // Overview across every job.
    await page.getByRole("button", { name: "Jobs overview" }).click();
    await expect(
      page.getByRole("heading", { name: "Overview", exact: true })
    ).toBeVisible();
    await shot(page, "05.1-overview");

    // A restart while Elixir S4 is still in flight leaves its outcome unknown.
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () =>
        await Promise.resolve({ canceled: false, filePaths: [path] });
    }, root);
    await page.getByRole("button", { name: "Open Project" }).press("Enter");
    await expect(page.getByText("Writable", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Jobs", exact: true }).click();
    await expect(status(page, "Elixir bottles")).toHaveText(/unknown/u, {
      timeout: 30_000,
    });
    await row(page, "Elixir bottles").click();
    await shot(page, "05.4-recovery-restart");
  } finally {
    await app.close();
  }
});
